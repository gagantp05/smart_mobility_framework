"""
Ambulance Routing Service — Dynamic emergency vehicle routing & automatic rerouting
built on top of the shared Bengaluru city graph (routes/graph.py) and live incidents.
"""
import asyncio
import heapq
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from jose import JWTError, jwt
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.settings import settings
from database.connection import get_db
from middleware.auth import get_current_user
from models.all_models import Incident, User
from routes.graph import EDGES, NODES, haversine

router = APIRouter()

# ── Schemas ────────────────────────────────────────────────────────────────────

class AmbulanceRouteRequest(BaseModel):
    origin: str
    destination: str


class SimulateJamRequest(BaseModel):
    edge_or_location: str
    severity: str = Field(default="high", pattern="^(low|medium|high|critical)$")
    duration: int = Field(default=120, ge=10, le=3600)
    also_report_incident: bool = False
    session_id: Optional[str] = None


# ── Active simulated jams & dispatch sessions (in-memory) ─────────────────────

_state_lock = threading.RLock()
# Each jam: {id, edge_key: (u, v), location, severity, expires_at, is_simulation: True}
_simulated_jams: Dict[str, Dict[str, Any]] = {}
_dispatch_sessions: Dict[str, Dict[str, Any]] = {}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _edge_key(u: str, v: str) -> Tuple[str, str]:
    return (u, v) if u <= v else (v, u)


def _prune_expired_jams() -> None:
    now = time.time()
    expired = [jid for jid, j in _simulated_jams.items() if j["expires_at"] <= now]
    for jid in expired:
        _simulated_jams.pop(jid, None)


def _resolve_location_to_node(location: str) -> Optional[str]:
    """Map an incident/jam location string to the nearest or matching graph node."""
    cleaned = (location or "").strip().lower()
    if not cleaned:
        return None
    for node_name in NODES:
        if node_name.lower() == cleaned or node_name.lower() in cleaned or cleaned in node_name.lower():
            return node_name
    return None


def _resolve_edge_or_location(target: str) -> Tuple[Optional[Tuple[str, str]], str]:
    """
    Resolve either 'NodeA -> NodeB' / 'NodeA-NodeB' or a single node/location name
    into an undirected edge key (u, v) and display label.
    """
    raw = (target or "").strip()
    if not raw:
        return None, ""

    for sep in ("->", "—", "-", "|"):
        if sep in raw:
            parts = [p.strip() for p in raw.split(sep, 1)]
            n1 = _resolve_location_to_node(parts[0])
            n2 = _resolve_location_to_node(parts[1])
            if n1 and n2 and n1 != n2:
                for u, v, _ in EDGES:
                    if _edge_key(u, v) == _edge_key(n1, n2):
                        return _edge_key(u, v), f"{n1} - {n2}"

    node = _resolve_location_to_node(raw)
    if node:
        # Pick the first connected edge to this node
        for u, v, _ in EDGES:
            if u == node or v == node:
                return _edge_key(u, v), f"{u} - {v}"
    return None, raw


def _severity_speed_factor(severity: str, is_emergency: bool) -> float:
    """
    Return effective speed multiplier for an edge affected by an incident/jam.
    0.0 means the edge is blocked.
    """
    sev = (severity or "medium").lower()
    if sev == "critical":
        return 0.0  # Blocked for all vehicles
    if sev == "high":
        # Normal cars avoid/crawl; ambulances can pass slowly unless blocked
        return 0.25 if is_emergency else 0.0
    if sev == "medium":
        return 0.55 if is_emergency else 0.40
    return 0.80 if is_emergency else 0.70


def build_routing_graph(
    db: Optional[Session],
    is_emergency: bool = True,
    extra_blocked_edges: Optional[set] = None,
) -> Tuple[Dict[str, Dict[str, Dict[str, Any]]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build deterministic weighted graph from routes/graph.py NODES + EDGES,
    applying active DB incidents and active simulated jams.
    Returns (graph, active_incidents_list, active_jams_list).
    """
    if not NODES or not EDGES:
        raise HTTPException(status_code=503, detail="City road graph is unavailable.")

    active_incidents: List[Dict[str, Any]] = []
    node_incident_severity: Dict[str, Tuple[str, int]] = {}
    sev_rank = {"low": 1, "medium": 2, "high": 3, "critical": 4}

    if db is not None:
        rows = (
            db.query(Incident)
            .filter(Incident.status != "resolved")
            .order_by(Incident.timestamp.desc())
            .all()
        )
        for inc in rows:
            matched_node = _resolve_location_to_node(inc.location)
            active_incidents.append({
                "id": inc.id,
                "type": inc.type,
                "severity": inc.severity,
                "location": inc.location,
                "node": matched_node,
                "status": inc.status,
                "is_simulation": False,
            })
            if matched_node:
                cur = node_incident_severity.get(matched_node)
                if cur is None or sev_rank.get(inc.severity, 0) > sev_rank.get(cur[0], 0):
                    node_incident_severity[matched_node] = (inc.severity, inc.id)

    with _state_lock:
        _prune_expired_jams()
        active_jams = [dict(j) for j in _simulated_jams.values()]

    jam_by_edge: Dict[Tuple[str, str], Dict[str, Any]] = {}
    for j in active_jams:
        ek = tuple(j["edge_key"])
        cur = jam_by_edge.get(ek)
        if cur is None or sev_rank.get(j["severity"], 0) > sev_rank.get(cur["severity"], 0):
            jam_by_edge[ek] = j

    boost = settings.AMBULANCE_SPEED_BOOST if is_emergency else 1.0
    extra_blocked = extra_blocked_edges or set()
    graph: Dict[str, Dict[str, Dict[str, Any]]] = {n: {} for n in NODES}

    for u, v, data in EDGES:
        ek = _edge_key(u, v)
        base_speed = float(data["base_speed"])
        distance = float(data["distance"])

        # Base travel time in normal conditions
        effective_speed = base_speed * boost
        reason = None
        blocked = ek in extra_blocked
        congestion_label = "low"

        # Apply incident penalty if either endpoint has an active incident
        for endpoint in (u, v):
            if endpoint in node_incident_severity:
                sev, inc_id = node_incident_severity[endpoint]
                factor = _severity_speed_factor(sev, is_emergency)
                if factor <= 0.0:
                    blocked = True
                else:
                    effective_speed = min(effective_speed, base_speed * factor * boost)
                congestion_label = "heavy" if sev in ("high", "critical") else "moderate"
                reason = f"Incident #{inc_id} ({sev}) at {endpoint}"

        # Apply simulated jam penalty if edge is jammed
        if ek in jam_by_edge:
            jam = jam_by_edge[ek]
            factor = _severity_speed_factor(jam["severity"], is_emergency)
            if factor <= 0.0:
                blocked = True
            else:
                effective_speed = min(effective_speed, base_speed * factor * boost)
            congestion_label = "heavy" if jam["severity"] in ("high", "critical") else "moderate"
            reason = f"Simulated jam ({jam['severity']}) on {jam['location']}"

        if blocked or effective_speed <= 0.0:
            # Edge is blocked — omit from traversable adjacency or mark blocked
            continue

        time_min = (distance / effective_speed) * 60.0
        edge_info = {
            "distance": distance,
            "speed": round(effective_speed, 1),
            "time": time_min,
            "congestion": congestion_label,
            "reason": reason,
        }
        graph[u][v] = edge_info
        graph[v][u] = edge_info

    return graph, active_incidents, active_jams


def find_fastest_route_astar(start: str, goal: str, graph: Dict[str, Dict[str, Dict[str, Any]]], max_speed: float = 120.0) -> Optional[Dict[str, Any]]:
    """Compute fastest route using A* over the weighted graph."""
    if start not in NODES or goal not in NODES:
        return None
    if start == goal:
        return {
            "nodes": [start],
            "segments": [],
            "total_distance_km": 0.0,
            "total_time_min": 0.0,
            "geojson": {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": [[NODES[start]["lng"], NODES[start]["lat"]]]},
                "properties": {},
            },
        }

    def heuristic(a: str, b: str) -> float:
        dist = haversine(NODES[a]["lat"], NODES[a]["lng"], NODES[b]["lat"], NODES[b]["lng"])
        return (dist / max_speed) * 60.0

    queue: List[Tuple[float, str]] = [(0.0, start)]
    came_from: Dict[str, str] = {}
    cost_so_far: Dict[str, float] = {start: 0.0}

    while queue:
        _, current = heapq.heappop(queue)
        if current == goal:
            break
        for nxt, edge_data in graph.get(current, {}).items():
            new_cost = cost_so_far[current] + edge_data["time"]
            if nxt not in cost_so_far or new_cost < cost_so_far[nxt]:
                cost_so_far[nxt] = new_cost
                heapq.heappush(queue, (new_cost + heuristic(nxt, goal), nxt))
                came_from[nxt] = current

    if goal not in came_from:
        return None

    path_nodes = [goal]
    cur = goal
    while cur in came_from:
        cur = came_from[cur]
        path_nodes.insert(0, cur)

    total_dist = 0.0
    total_time = 0.0
    segments = []
    coords_geojson = []

    for idx, node in enumerate(path_nodes):
        coords_geojson.append([NODES[node]["lng"], NODES[node]["lat"]])
        if idx < len(path_nodes) - 1:
            u, v = node, path_nodes[idx + 1]
            edge = graph[u][v]
            total_dist += edge["distance"]
            total_time += edge["time"]
            segments.append({
                "from": u,
                "to": v,
                "from_coord": [NODES[u]["lat"], NODES[u]["lng"]],
                "to_coord": [NODES[v]["lat"], NODES[v]["lng"]],
                "distance": edge["distance"],
                "time": round(edge["time"], 2),
                "speed": edge["speed"],
                "congestion": edge["congestion"],
                "reason": edge.get("reason"),
            })

    return {
        "nodes": path_nodes,
        "segments": segments,
        "total_distance_km": round(total_dist, 2),
        "total_time_min": round(total_time, 2),
        "geojson": {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": coords_geojson},
            "properties": {"distance_km": round(total_dist, 2), "eta_minutes": round(total_time, 2)},
        },
    }


def _evaluate_remaining_route_time(
    remaining_nodes: List[str],
    graph: Dict[str, Dict[str, Dict[str, Any]]],
    baseline_segment_times: Dict[Tuple[str, str], float],
) -> Tuple[Optional[float], Optional[str], bool]:
    """
    Check remaining segments against the current graph.
    Returns (current_remaining_eta_min, trigger_reason, should_check_reroute).
    """
    if len(remaining_nodes) < 2:
        return 0.0, None, False

    total_time = 0.0
    trigger_reason: Optional[str] = None
    needs_reroute = False

    for i in range(len(remaining_nodes) - 1):
        u, v = remaining_nodes[i], remaining_nodes[i + 1]
        edge = graph.get(u, {}).get(v)
        if edge is None:
            return None, f"Road blocked between {u} and {v}", True

        total_time += edge["time"]
        base_t = baseline_segment_times.get(_edge_key(u, v), edge["time"])
        if base_t > 0 and (edge["time"] - base_t) / base_t >= settings.AMBULANCE_REROUTE_THRESHOLD:
            needs_reroute = True
            trigger_reason = edge.get("reason") or f"Congestion spike on {u} -> {v} (+{int(((edge['time'] - base_t) / base_t) * 100)}%)"

    return round(total_time, 2), trigger_reason, needs_reroute


def _validate_origin_destination(origin: str, destination: str) -> Tuple[str, str]:
    src = (origin or "").strip()
    dst = (destination or "").strip()
    if src not in NODES:
        raise HTTPException(status_code=422, detail=f"Unknown origin node: '{src}'")
    if dst not in NODES:
        raise HTTPException(status_code=422, detail=f"Unknown destination node: '{dst}'")
    if src == dst:
        raise HTTPException(status_code=422, detail="Origin and destination must be different.")
    return src, dst


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@router.get("/nodes")
def get_ambulance_nodes(current_user=Depends(get_current_user)):
    if not NODES:
        raise HTTPException(status_code=503, detail="City road graph nodes unavailable.")
    return [{"id": name, "name": name, "lat": data["lat"], "lng": data["lng"]} for name, data in NODES.items()]


@router.post("/route")
def compute_ambulance_route(
    req: AmbulanceRouteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    src, dst = _validate_origin_destination(req.origin, req.destination)

    emg_graph, active_incidents, active_jams = build_routing_graph(db, is_emergency=True)
    car_graph, _, _ = build_routing_graph(db, is_emergency=False)

    emg_route = find_fastest_route_astar(src, dst, emg_graph, max_speed=120.0)
    if not emg_route:
        raise HTTPException(status_code=404, detail="No passable emergency route found (all paths blocked).")

    car_route = find_fastest_route_astar(src, dst, car_graph, max_speed=100.0)

    return {
        "origin": src,
        "destination": dst,
        "algorithm": "A* (Emergency Priority)",
        "speed_boost": settings.AMBULANCE_SPEED_BOOST,
        "eta_minutes": emg_route["total_time_min"],
        "distance_km": emg_route["total_distance_km"],
        "normal_car_eta_minutes": car_route["total_time_min"] if car_route else None,
        "route": emg_route,
        "active_incidents": active_incidents,
        "active_simulated_jams": active_jams,
        "is_simulation": False,
    }


@router.post("/session/start")
def start_dispatch_session(
    req: AmbulanceRouteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    src, dst = _validate_origin_destination(req.origin, req.destination)

    emg_graph, active_incidents, active_jams = build_routing_graph(db, is_emergency=True)
    car_graph, _, _ = build_routing_graph(db, is_emergency=False)

    emg_route = find_fastest_route_astar(src, dst, emg_graph, max_speed=120.0)
    if not emg_route:
        raise HTTPException(status_code=404, detail="No passable emergency route found.")

    car_route = find_fastest_route_astar(src, dst, car_graph, max_speed=100.0)

    session_id = uuid.uuid4().hex
    baseline_times = {
        _edge_key(seg["from"], seg["to"]): seg["time"]
        for seg in emg_route["segments"]
    }

    session = {
        "session_id": session_id,
        "origin": src,
        "destination": dst,
        "status": "En route",
        "current_position": [NODES[src]["lat"], NODES[src]["lng"]],
        "current_node": src,
        "segment_index": 0,
        "segment_progress": 0.0,
        "route": emg_route,
        "previous_routes": [],
        "baseline_segment_times": baseline_times,
        "eta_minutes": emg_route["total_time_min"],
        "remaining_distance_km": emg_route["total_distance_km"],
        "current_speed_kmh": emg_route["segments"][0]["speed"] if emg_route["segments"] else 0.0,
        "normal_car_eta_minutes": car_route["total_time_min"] if car_route else None,
        "reroute_history": [],
        "active_incidents": active_incidents,
        "active_simulated_jams": active_jams,
        "is_simulation": True,
        "speed_multiplier": settings.AMBULANCE_SIM_SPEED_MULTIPLIER,
        "created_at": _now_iso(),
    }

    with _state_lock:
        _dispatch_sessions[session_id] = session

    return {
        "session_id": session_id,
        "route": emg_route,
        "eta_minutes": session["eta_minutes"],
        "normal_car_eta_minutes": session["normal_car_eta_minutes"],
        "status": session["status"],
        "is_simulation": True,
    }


@router.get("/session/{session_id}")
def get_dispatch_session(session_id: str, current_user=Depends(get_current_user)):
    with _state_lock:
        session = _dispatch_sessions.get(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Dispatch session not found.")
        return {
            "session_id": session["session_id"],
            "origin": session["origin"],
            "destination": session["destination"],
            "status": session["status"],
            "current_position": session["current_position"],
            "current_node": session["current_node"],
            "remaining_route": session["route"],
            "previous_routes": session["previous_routes"],
            "eta_minutes": session["eta_minutes"],
            "remaining_distance_km": session["remaining_distance_km"],
            "current_speed_kmh": session["current_speed_kmh"],
            "normal_car_eta_minutes": session["normal_car_eta_minutes"],
            "reroute_history": session["reroute_history"],
            "is_simulation": True,
        }


@router.post("/session/{session_id}/stop")
def stop_dispatch_session(session_id: str, current_user=Depends(get_current_user)):
    with _state_lock:
        session = _dispatch_sessions.get(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Dispatch session not found.")
        session["status"] = "Stopped"
    return {"status": "Stopped", "session_id": session_id}


@router.post("/simulate/jam")
def simulate_jam(
    req: SimulateJamRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Demo/Simulation endpoint: injects a temporary traffic jam on an edge/location.
    Never writes to the real incidents table unless also_report_incident=True.
    """
    edge_key, label = _resolve_edge_or_location(req.edge_or_location)
    if edge_key is None:
        raise HTTPException(
            status_code=422,
            detail=f"Could not map '{req.edge_or_location}' to a road segment in Bengaluru graph.",
        )

    jam_id = f"sim_jam_{uuid.uuid4().hex[:8]}"
    u, v = edge_key
    mid_lat = (NODES[u]["lat"] + NODES[v]["lat"]) / 2.0
    mid_lng = (NODES[u]["lng"] + NODES[v]["lng"]) / 2.0

    jam_record = {
        "id": jam_id,
        "edge_key": [u, v],
        "location": label,
        "lat": mid_lat,
        "lng": mid_lng,
        "severity": req.severity,
        "expires_at": time.time() + req.duration,
        "is_simulation": True,
        "created_at": _now_iso(),
    }

    with _state_lock:
        _simulated_jams[jam_id] = jam_record

    reported_incident = None
    if req.also_report_incident:
        inc = Incident(
            type="Heavy Traffic",
            severity=req.severity,
            location=u,
            description=f"Reported jam on {label} (via Ambulance Simulation)",
            status="open",
        )
        db.add(inc)
        db.commit()
        db.refresh(inc)
        reported_incident = {"id": inc.id, "location": inc.location, "severity": inc.severity}

    return {
        "status": "simulated_jam_active",
        "is_simulation": True,
        "jam": jam_record,
        "reported_incident": reported_incident,
    }


def check_and_reroute_session(session: Dict[str, Any], db: Optional[Session]) -> Optional[Dict[str, Any]]:
    """
    Evaluate whether the remaining route in `session` is blocked or slowed above
    AMBULANCE_REROUTE_THRESHOLD (+30% by default). Recomputes from the ambulance's
    CURRENT node (next node if mid-segment, or current_node) to destination.
    Only switches if new ETA beats staying on current route by AMBULANCE_REROUTE_MARGIN_MIN.
    """
    route = session["route"]
    nodes = route["nodes"]
    seg_idx = session["segment_index"]

    if session["status"] in ("Arrived", "Stopped") or seg_idx >= len(nodes) - 1:
        return None

    # Recompute from the current/next node on the active path
    current_start_node = nodes[seg_idx + 1] if session["segment_progress"] > 0.5 and seg_idx + 1 < len(nodes) else nodes[seg_idx]
    remaining_nodes = nodes[nodes.index(current_start_node):]

    emg_graph, active_incidents, active_jams = build_routing_graph(db, is_emergency=True)
    session["active_incidents"] = active_incidents
    session["active_simulated_jams"] = active_jams

    cur_rem_eta, trigger_reason, needs_reroute = _evaluate_remaining_route_time(
        remaining_nodes, emg_graph, session["baseline_segment_times"]
    )
    if not needs_reroute:
        return None

    new_route = find_fastest_route_astar(current_start_node, session["destination"], emg_graph, max_speed=120.0)
    if new_route is None:
        return None

    new_eta = new_route["total_time_min"]
    margin = settings.AMBULANCE_REROUTE_MARGIN_MIN

    # Switch if current path is blocked OR new ETA beats staying by >= margin
    if cur_rem_eta is None or (cur_rem_eta - new_eta) >= margin:
        # Only count as a reroute if the path actually changed or current path was blocked
        if cur_rem_eta is not None and new_route["nodes"] == remaining_nodes:
            return None

        old_eta = cur_rem_eta if cur_rem_eta is not None else session["eta_minutes"]
        time_saved = round(max(0.0, old_eta - new_eta), 2)

        reroute_event = {
            "time": _now_iso(),
            "reason": trigger_reason or "Traffic congestion detected ahead",
            "from_node": current_start_node,
            "old_eta_min": old_eta,
            "new_eta_min": new_eta,
            "time_saved_min": time_saved,
            "old_nodes": remaining_nodes,
            "new_nodes": new_route["nodes"],
        }

        session["previous_routes"].append(route)
        session["route"] = new_route
        session["segment_index"] = 0
        session["segment_progress"] = 0.0
        session["current_node"] = current_start_node
        session["current_position"] = [NODES[current_start_node]["lat"], NODES[current_start_node]["lng"]]
        session["eta_minutes"] = new_eta
        session["remaining_distance_km"] = new_route["total_distance_km"]
        session["baseline_segment_times"].update({
            _edge_key(seg["from"], seg["to"]): seg["time"]
            for seg in new_route["segments"]
        })
        session["reroute_history"].append(reroute_event)
        return reroute_event

    return None


def _authenticate_ws_token(token: Optional[str], db: Session) -> Optional[User]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: Optional[str] = payload.get("sub")
        if not email:
            return None
    except JWTError:
        return None
    return db.query(User).filter(User.email == email).first()


@router.websocket("/live/{session_id}")
async def ambulance_live_ws(websocket: WebSocket, session_id: str, db: Session = Depends(get_db)):
    """
    JWT-protected WebSocket streaming simulated ambulance movement,
    live incident/jam state, and automatic reroute events.
    """
    token = websocket.query_params.get("token")
    if not token:
        auth_header = websocket.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()

    user = _authenticate_ws_token(token, db)
    if user is None:
        await websocket.close(code=1008, reason="Authentication required")
        return

    with _state_lock:
        session = _dispatch_sessions.get(session_id)

    if session is None:
        await websocket.close(code=1003, reason="Dispatch session not found")
        return

    await websocket.accept()
    tick_sec = 0.5

    try:
        while True:
            with _state_lock:
                if session["status"] in ("Stopped", "Arrived"):
                    await websocket.send_json({
                        "type": "status",
                        "status": session["status"],
                        "session_id": session_id,
                        "is_simulation": True,
                    })
                    break

                reroute_event = check_and_reroute_session(session, db)
                if reroute_event:
                    await websocket.send_json({
                        "type": "reroute",
                        "event": reroute_event,
                        "route": session["route"],
                        "previous_routes": session["previous_routes"],
                        "is_simulation": True,
                    })

                segments = session["route"]["segments"]
                seg_idx = session["segment_index"]

                if seg_idx >= len(segments):
                    session["status"] = "Arrived"
                    session["eta_minutes"] = 0.0
                    session["remaining_distance_km"] = 0.0
                    session["current_speed_kmh"] = 0.0
                else:
                    seg = segments[seg_idx]
                    seg_duration_sec = max(1.0, (seg["time"] * 60.0) / settings.AMBULANCE_SIM_SPEED_MULTIPLIER)
                    step = tick_sec / seg_duration_sec
                    session["segment_progress"] += step

                    if session["segment_progress"] >= 1.0:
                        session["segment_index"] += 1
                        session["segment_progress"] = 0.0
                        session["current_node"] = seg["to"]
                        session["current_position"] = seg["to_coord"]
                    else:
                        p = session["segment_progress"]
                        lat = seg["from_coord"][0] + (seg["to_coord"][0] - seg["from_coord"][0]) * p
                        lng = seg["from_coord"][1] + (seg["to_coord"][1] - seg["from_coord"][1]) * p
                        session["current_position"] = [round(lat, 6), round(lng, 6)]

                    # Compute remaining distance & ETA
                    rem_dist = 0.0
                    rem_eta = 0.0
                    cur_idx = session["segment_index"]
                    cur_prog = session["segment_progress"]
                    for idx in range(cur_idx, len(segments)):
                        s = segments[idx]
                        frac = (1.0 - cur_prog) if idx == cur_idx else 1.0
                        rem_dist += s["distance"] * frac
                        rem_eta += s["time"] * frac

                    session["remaining_distance_km"] = round(rem_dist, 2)
                    session["eta_minutes"] = round(rem_eta, 2)
                    session["current_speed_kmh"] = seg["speed"] if cur_idx < len(segments) else 0.0

                    if cur_idx >= len(segments):
                        session["status"] = "Arrived"

                payload = {
                    "type": "tick",
                    "session_id": session_id,
                    "status": session["status"],
                    "current_position": session["current_position"],
                    "current_node": session["current_node"],
                    "eta_minutes": session["eta_minutes"],
                    "remaining_distance_km": session["remaining_distance_km"],
                    "current_speed_kmh": session["current_speed_kmh"],
                    "normal_car_eta_minutes": session["normal_car_eta_minutes"],
                    "route": session["route"],
                    "previous_routes": session["previous_routes"],
                    "reroute_history": session["reroute_history"],
                    "active_incidents": session["active_incidents"],
                    "active_simulated_jams": session["active_simulated_jams"],
                    "is_simulation": True,
                }

            await websocket.send_json(payload)
            if payload["status"] == "Arrived":
                break
            await asyncio.sleep(tick_sec)
    except WebSocketDisconnect:
        pass
    finally:
        with _state_lock:
            if session["status"] == "En route":
                session["status"] = "Stopped"
