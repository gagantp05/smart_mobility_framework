"""
Ambulance Routing Service — Real Bengaluru OSM Road Network (OSMnx + NetworkX),
Hospitals Search/Nearest, Dynamic Jam Injection, and Automatic Rerouting.
"""
import asyncio
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from jose import JWTError, jwt
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.settings import settings
from database.connection import get_db
from middleware.auth import get_current_user
from models.all_models import Incident, User
from services.hospitals import hospital_service
from services.road_graph import haversine_m, road_graph

router = APIRouter()

# ── Schemas ────────────────────────────────────────────────────────────────────

class GeoPoint(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    name: Optional[str] = None


class AmbulanceRouteRequest(BaseModel):
    origin: GeoPoint
    destination: GeoPoint


class CreateJamRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    severity: str = Field(default="heavy", pattern="^(moderate|heavy|blocked)$")
    duration_s: int = Field(default=settings.JAM_DEFAULT_DURATION_S, ge=10, le=3600)
    report_as_incident: bool = False


# ── In-memory state (thread-safe) ──────────────────────────────────────────────

_state_lock = threading.RLock()
_simulated_jams: Dict[str, Dict[str, Any]] = {}
_dispatch_sessions: Dict[str, Dict[str, Any]] = {}

KNOWN_JUNCTION_COORDS: Dict[str, Tuple[float, float]] = {
    "silk board":      (12.9172, 77.6228),
    "hebbal":          (13.0358, 77.5970),
    "mg road":         (12.9756, 77.6097),
    "electronic city": (12.8399, 77.6770),
    "whitefield":      (12.9698, 77.7499),
    "kr puram":        (13.0050, 77.6960),
    "marathahalli":    (12.9591, 77.6974),
    "koramangala":     (12.9352, 77.6245),
    "indiranagar":     (12.9784, 77.6408),
    "jayanagar":       (12.9250, 77.5938),
    "yelahanka":       (13.1007, 77.5963),
    "kengeri":         (12.9077, 77.4820),
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _jam_factors() -> Dict[str, float]:
    return {
        "moderate": settings.JAM_MODERATE_FACTOR,
        "heavy": settings.JAM_HEAVY_FACTOR,
    }


def _prune_expired_jams() -> None:
    now = time.time()
    expired = [jid for jid, j in _simulated_jams.items() if j["expires_at"] <= now]
    for jid in expired:
        _simulated_jams.pop(jid, None)


def _collect_jam_penalties(db: Optional[Session]) -> Tuple[Dict[Tuple[int, int], str], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build edge penalty map {(u, v): severity} from active simulated jams
    and active DB incidents (mapped to nearest road edge).
    """
    sev_rank = {"low": 1, "moderate": 2, "medium": 2, "high": 3, "heavy": 3, "critical": 4, "blocked": 4}
    penalties: Dict[Tuple[int, int], str] = {}

    def _apply(u: int, v: int, sev: str) -> None:
        for pair in ((u, v), (v, u)):
            cur = penalties.get(pair)
            if cur is None or sev_rank.get(sev.lower(), 0) > sev_rank.get(cur.lower(), 0):
                penalties[pair] = sev.lower()

    with _state_lock:
        _prune_expired_jams()
        active_jams = [dict(j) for j in _simulated_jams.values()]

    for j in active_jams:
        u, v = j["edge_uv"]
        _apply(u, v, j["severity"])

    active_incidents: List[Dict[str, Any]] = []
    if db is not None:
        rows = (
            db.query(Incident)
            .filter(Incident.status != "resolved")
            .order_by(Incident.timestamp.desc())
            .all()
        )
        for inc in rows:
            loc_low = (inc.location or "").strip().lower()
            matched_coords: Optional[Tuple[float, float]] = None
            for k, coords in KNOWN_JUNCTION_COORDS.items():
                if k in loc_low or loc_low in k:
                    matched_coords = coords
                    break
            if matched_coords is not None:
                try:
                    (u, v, _), _, _ = road_graph.find_nearest_edge(matched_coords[0], matched_coords[1], max_distance_m=1000.0)
                    # Map DB incident severity onto jam scale (critical -> blocked, high -> heavy, medium -> moderate)
                    mapped_sev = (
                        "blocked" if inc.severity == "critical"
                        else "heavy" if inc.severity == "high"
                        else "moderate" if inc.severity == "medium"
                        else "moderate"
                    )
                    _apply(u, v, mapped_sev)
                    active_incidents.append({
                        "id": inc.id,
                        "type": inc.type,
                        "severity": inc.severity,
                        "location": inc.location,
                        "lat": matched_coords[0],
                        "lng": matched_coords[1],
                        "is_simulation": False,
                    })
                except ValueError:
                    pass

    return penalties, active_incidents, active_jams


def _evaluate_remaining_eta(
    remaining_segments: List[Dict[str, Any]],
    is_emergency: bool,
    penalties: Dict[Tuple[int, int], str],
) -> Tuple[Optional[float], Optional[str]]:
    """
    Re-evaluate remaining segments under current penalties.
    Returns (remaining_eta_min, reason_if_affected). remaining_eta_min is None if blocked.
    """
    if not remaining_segments:
        return 0.0, None

    g = road_graph.ensure_loaded()
    factors = _jam_factors()
    total_s = 0.0
    reason: Optional[str] = None

    for seg in remaining_segments:
        u, v, k = seg["from_node"], seg["to_node"], seg["key"]
        data = g[u][v][k]
        t_s = road_graph.edge_travel_time_s(
            data, u, v, is_emergency, settings.AMBULANCE_SPEED_BOOST, penalties, factors
        )
        if t_s is None:
            return None, f"Road blocked on {seg['road_name']}"
        if t_s > seg["time_s"] * 1.15 and reason is None:
            reason = f"Jam on {seg['road_name']}"
        total_s += t_s

    return round(total_s / 60.0, 2), reason


def check_and_reroute_session(
    session: Dict[str, Any],
    db: Optional[Session],
    trigger_reason_hint: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Check if any edge AHEAD on the remaining route is affected by a jam/incident.
    If so, recompute from the ambulance's CURRENT node to destination and switch
    if the old route is blocked OR new ETA improves by >= AMBULANCE_REROUTE_MARGIN (10%).
    """
    if session["status"] in ("Arrived", "Stopped"):
        return None

    segments = session["route"]["segments"]
    seg_idx = session["segment_index"]
    if seg_idx >= len(segments):
        return None

    remaining_segments = segments[seg_idx:]
    penalties, active_incidents, active_jams = _collect_jam_penalties(db)
    session["active_incidents"] = active_incidents
    session["active_jams"] = active_jams

    # Check if any edge AHEAD on remaining_segments is affected by a penalty
    affected_ahead = False
    for seg in remaining_segments:
        u, v = seg["from_node"], seg["to_node"]
        if (u, v) in penalties or (v, u) in penalties:
            affected_ahead = True
            break

    if not affected_ahead:
        return None

    cur_rem_eta, eval_reason = _evaluate_remaining_eta(remaining_segments, True, penalties)

    # Recompute from ambulance's current node (next node if >50% through current segment, else from_node)
    cur_seg = segments[seg_idx]
    current_node = cur_seg["to_node"] if session["segment_progress"] > 0.5 else cur_seg["from_node"]
    dest_node = session["dest_node"]

    new_route = road_graph.find_astar_route(
        current_node,
        dest_node,
        is_emergency=True,
        speed_boost=settings.AMBULANCE_SPEED_BOOST,
        jam_penalties=penalties,
        jam_factors=_jam_factors(),
    )
    if new_route is None:
        # No alternative route exists; keep best available
        return None

    new_eta = new_route["total_time_min"]
    margin_ratio = settings.AMBULANCE_REROUTE_MARGIN

    should_switch = False
    if cur_rem_eta is None:
        should_switch = True
    elif cur_rem_eta > 0 and (cur_rem_eta - new_eta) / cur_rem_eta >= margin_ratio:
        should_switch = True

    if not should_switch:
        return None

    # Ensure path actually changed if old path wasn't blocked
    old_nodes = [s["from_node"] for s in remaining_segments] + [remaining_segments[-1]["to_node"]]
    if cur_rem_eta is not None and new_route["nodes"] == old_nodes:
        return None

    old_eta = cur_rem_eta if cur_rem_eta is not None else session["eta_minutes"]
    time_saved = round(max(0.0, old_eta - new_eta), 2)

    reroute_event = {
        "time": _now_iso(),
        "reason": trigger_reason_hint or eval_reason or "Traffic jam ahead on active route",
        "from_node": current_node,
        "old_eta_min": old_eta,
        "new_eta_min": new_eta,
        "time_saved_min": time_saved,
    }

    session["previous_routes"].append(session["route"])
    session["route"] = new_route
    session["segment_index"] = 0
    session["coord_index"] = 0
    session["segment_progress"] = 0.0
    lat, lng = road_graph.get_node_coords(current_node)
    session["current_position"] = [lat, lng]
    session["current_node"] = current_node
    session["eta_minutes"] = new_eta
    session["remaining_distance_km"] = new_route["total_distance_km"]
    session["reroute_history"].append(reroute_event)
    return reroute_event


def _snap_or_422(pt: GeoPoint, label: str) -> int:
    try:
        node_id, _ = road_graph.snap_to_node(pt.lat, pt.lng, max_distance_m=1000.0)
        return node_id
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"{label}: {exc}")


# ── Hospital Endpoints ─────────────────────────────────────────────────────────

@router.get("/hospitals")
def search_hospitals(
    q: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    current_user=Depends(get_current_user),
):
    try:
        return hospital_service.search(q=q, limit=limit)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.get("/hospitals/nearest")
def nearest_hospitals(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    n: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        penalties, _, _ = _collect_jam_penalties(db)
        return hospital_service.nearest(lat=lat, lng=lng, n=n, jam_penalties=penalties)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


# ── Routing & Dispatch Endpoints ───────────────────────────────────────────────

@router.post("/route")
def compute_ambulance_route(
    req: AmbulanceRouteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    orig_node = _snap_or_422(req.origin, "Origin")
    dest_node = _snap_or_422(req.destination, "Destination")
    if orig_node == dest_node:
        raise HTTPException(status_code=422, detail="Origin and destination snap to the same road intersection.")

    penalties, active_incidents, active_jams = _collect_jam_penalties(db)
    factors = _jam_factors()

    emg_route = road_graph.find_astar_route(
        orig_node,
        dest_node,
        is_emergency=True,
        speed_boost=settings.AMBULANCE_SPEED_BOOST,
        jam_penalties=penalties,
        jam_factors=factors,
    )
    if emg_route is None:
        raise HTTPException(status_code=404, detail="No drivable emergency route found between these points.")

    car_route = road_graph.find_astar_route(
        orig_node,
        dest_node,
        is_emergency=False,
        speed_boost=1.0,
        jam_penalties=penalties,
        jam_factors=factors,
    )

    return {
        "origin": req.origin.model_dump(),
        "destination": req.destination.model_dump(),
        "eta_minutes": emg_route["total_time_min"],
        "distance_km": emg_route["total_distance_km"],
        "normal_car_eta_minutes": car_route["total_time_min"] if car_route else None,
        "route": emg_route,
        "active_incidents": active_incidents,
        "active_jams": active_jams,
        "is_simulation": False,
    }


@router.post("/session/start")
def start_dispatch_session(
    req: AmbulanceRouteRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    orig_node = _snap_or_422(req.origin, "Origin")
    dest_node = _snap_or_422(req.destination, "Destination")
    if orig_node == dest_node:
        raise HTTPException(status_code=422, detail="Origin and destination must be different.")

    # Reset any previous active sessions cleanly so starting a new dispatch starts fresh
    with _state_lock:
        for old in _dispatch_sessions.values():
            if old["status"] in ("En route", "Rerouting"):
                old["status"] = "Stopped"

    penalties, active_incidents, active_jams = _collect_jam_penalties(db)
    factors = _jam_factors()

    emg_route = road_graph.find_astar_route(
        orig_node,
        dest_node,
        is_emergency=True,
        speed_boost=settings.AMBULANCE_SPEED_BOOST,
        jam_penalties=penalties,
        jam_factors=factors,
    )
    if emg_route is None or not emg_route["segments"]:
        raise HTTPException(status_code=404, detail="No drivable emergency route found.")

    car_route = road_graph.find_astar_route(
        orig_node,
        dest_node,
        is_emergency=False,
        speed_boost=1.0,
        jam_penalties=penalties,
        jam_factors=factors,
    )

    session_id = uuid.uuid4().hex
    start_lat, start_lng = road_graph.get_node_coords(orig_node)

    session = {
        "session_id": session_id,
        "origin": req.origin.model_dump(),
        "destination": req.destination.model_dump(),
        "orig_node": orig_node,
        "dest_node": dest_node,
        "status": "En route",
        "current_position": [start_lat, start_lng],
        "current_node": orig_node,
        "segment_index": 0,
        "segment_progress": 0.0,
        "route": emg_route,
        "previous_routes": [],
        "eta_minutes": emg_route["total_time_min"],
        "remaining_distance_km": emg_route["total_distance_km"],
        "current_speed_kmh": emg_route["segments"][0]["speed_kmh"],
        "normal_car_eta_minutes": car_route["total_time_min"] if car_route else None,
        "reroute_history": [],
        "active_incidents": active_incidents,
        "active_jams": active_jams,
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
        s = _dispatch_sessions.get(session_id)
        if not s:
            raise HTTPException(status_code=404, detail="Dispatch session not found.")
        return {
            "session_id": s["session_id"],
            "origin": s["origin"],
            "destination": s["destination"],
            "status": s["status"],
            "current_position": s["current_position"],
            "remaining_route": s["route"],
            "previous_routes": s["previous_routes"],
            "eta_minutes": s["eta_minutes"],
            "remaining_distance_km": s["remaining_distance_km"],
            "current_speed_kmh": s["current_speed_kmh"],
            "normal_car_eta_minutes": s["normal_car_eta_minutes"],
            "reroute_history": s["reroute_history"],
            "is_simulation": True,
        }


@router.post("/session/{session_id}/stop")
def stop_dispatch_session(session_id: str, current_user=Depends(get_current_user)):
    with _state_lock:
        s = _dispatch_sessions.get(session_id)
        if not s:
            raise HTTPException(status_code=404, detail="Dispatch session not found.")
        s["status"] = "Stopped"
    return {"status": "Stopped", "session_id": session_id}


# ── Jam Management Endpoints ───────────────────────────────────────────────────

@router.post("/jams")
def create_jam(
    req: CreateJamRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    try:
        (u, v, k), dist_m, road_name = road_graph.find_nearest_edge(
            req.lat, req.lng, max_distance_m=1000.0
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    g = road_graph.ensure_loaded()
    coords = road_graph._edge_coords(g, u, v, g[u][v][k])
    mid_pt = coords[len(coords) // 2]

    jam_id = f"jam_{uuid.uuid4().hex[:8]}"
    jam = {
        "id": jam_id,
        "edge_uv": [u, v],
        "road_name": road_name,
        "coords": coords,
        "lat": mid_pt[0],
        "lng": mid_pt[1],
        "snap_distance_m": dist_m,
        "severity": req.severity,
        "duration_s": req.duration_s,
        "expires_at": time.time() + req.duration_s,
        "is_simulation": True,
        "created_at": _now_iso(),
    }

    with _state_lock:
        _simulated_jams[jam_id] = jam
        rerouted_sessions = []
        on_active_route = False

        for sid, s in _dispatch_sessions.items():
            if s["status"] not in ("En route", "Rerouting"):
                continue
            rem_segs = s["route"]["segments"][s["segment_index"]:]
            for seg in rem_segs:
                if (seg["from_node"], seg["to_node"]) in ((u, v), (v, u)):
                    on_active_route = True
                    break
            ev = check_and_reroute_session(
                s, db, trigger_reason_hint=f"{req.severity.capitalize()} jam on {road_name}"
            )
            if ev:
                rerouted_sessions.append({"session_id": sid, "event": ev})

    reported_incident = None
    if req.report_as_incident:
        inc = Incident(
            type="Heavy Traffic",
            severity="critical" if req.severity == "blocked" else ("high" if req.severity == "heavy" else "medium"),
            location=road_name,
            description=f"Reported {req.severity} jam on {road_name}",
            status="open",
        )
        db.add(inc)
        db.commit()
        db.refresh(inc)
        reported_incident = {"id": inc.id, "location": inc.location, "severity": inc.severity}

    msg = (
        f"Jam placed on {road_name}; reroute evaluated."
        if on_active_route
        else "Jam is not on the active route"
    )
    return {
        "jam": jam,
        "on_active_route": on_active_route,
        "rerouted_sessions": rerouted_sessions,
        "message": msg,
        "reported_incident": reported_incident,
        "is_simulation": True,
    }


@router.get("/jams")
def list_jams(current_user=Depends(get_current_user)):
    with _state_lock:
        _prune_expired_jams()
        return list(_simulated_jams.values())


@router.delete("/jams/{jam_id}")
def delete_jam(jam_id: str, current_user=Depends(get_current_user)):
    with _state_lock:
        removed = _simulated_jams.pop(jam_id, None)
        if removed is None:
            raise HTTPException(status_code=404, detail="Jam not found.")
    return {"status": "deleted", "id": jam_id}


@router.delete("/jams")
def clear_all_jams(current_user=Depends(get_current_user)):
    with _state_lock:
        count = len(_simulated_jams)
        _simulated_jams.clear()
    return {"status": "cleared", "count": count}


# ── WebSocket Live Movement ────────────────────────────────────────────────────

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


def _interpolate_along_polyline(coords: List[List[float]], progress: float) -> List[float]:
    if not coords:
        return [12.9716, 77.5946]
    if len(coords) == 1 or progress <= 0.0:
        return coords[0]
    if progress >= 1.0:
        return coords[-1]

    # Compute cumulative lengths
    cum = [0.0]
    for i in range(len(coords) - 1):
        d = haversine_m(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1])
        cum.append(cum[-1] + d)
    total = cum[-1]
    if total <= 0.0:
        return coords[0]

    target = total * progress
    for i in range(len(cum) - 1):
        if cum[i] <= target <= cum[i + 1]:
            span = cum[i + 1] - cum[i]
            t = (target - cum[i]) / span if span > 0 else 0.0
            lat = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t
            lng = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t
            return [round(lat, 6), round(lng, 6)]
    return coords[-1]


def advance_session_tick(session: Dict[str, Any], db: Optional[Session], tick_sec: float = 0.5) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """
    Advance a dispatch session by `tick_sec` simulated seconds.
    Returns (reroute_event_if_any, tick_payload).
    """
    with _state_lock:
        if session["status"] in ("Stopped", "Arrived"):
            return None, {
                "type": "status",
                "status": session["status"],
                "session_id": session["session_id"],
                "is_simulation": True,
            }

        reroute_event = check_and_reroute_session(session, db)

        segments = session["route"]["segments"]
        seg_idx = session["segment_index"]

        if seg_idx >= len(segments):
            session["status"] = "Arrived"
            session["eta_minutes"] = 0.0
            session["remaining_distance_km"] = 0.0
            session["current_speed_kmh"] = 0.0
        else:
            # Advance distance = simulated_speed (m/s) * tick_sec
            sim_dist_remaining_m = 0.0
            cur_seg = segments[seg_idx]
            real_speed_mps = max(2.0, (cur_seg["speed_kmh"] / 3.6))
            sim_advance_m = real_speed_mps * settings.AMBULANCE_SIM_SPEED_MULTIPLIER * tick_sec

            while sim_advance_m > 0 and session["segment_index"] < len(segments):
                seg = segments[session["segment_index"]]
                seg_len = max(1.0, seg["length_m"])
                rem_in_seg = seg_len * (1.0 - session["segment_progress"])
                if sim_advance_m >= rem_in_seg:
                    sim_advance_m -= rem_in_seg
                    session["segment_index"] += 1
                    session["segment_progress"] = 0.0
                    session["current_node"] = seg["to_node"]
                    session["current_position"] = seg["coords"][-1]
                else:
                    session["segment_progress"] += sim_advance_m / seg_len
                    sim_advance_m = 0.0
                    session["current_position"] = _interpolate_along_polyline(
                        seg["coords"], session["segment_progress"]
                    )

            cur_idx = session["segment_index"]
            cur_prog = session["segment_progress"]
            rem_dist_m = 0.0
            rem_time_s = 0.0
            for idx in range(cur_idx, len(segments)):
                s = segments[idx]
                frac = (1.0 - cur_prog) if idx == cur_idx else 1.0
                rem_dist_m += s["length_m"] * frac
                rem_time_s += s["time_s"] * frac

            session["remaining_distance_km"] = round(rem_dist_m / 1000.0, 2)
            session["eta_minutes"] = round(rem_time_s / 60.0, 2)
            session["current_speed_kmh"] = segments[cur_idx]["speed_kmh"] if cur_idx < len(segments) else 0.0

            if cur_idx >= len(segments):
                session["status"] = "Arrived"
                session["eta_minutes"] = 0.0
                session["remaining_distance_km"] = 0.0
                session["current_speed_kmh"] = 0.0

        tick_payload = {
            "type": "tick",
            "session_id": session["session_id"],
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
            "active_jams": session["active_jams"],
            "is_simulation": True,
        }
        return reroute_event, tick_payload


@router.websocket("/live/{session_id}")
async def ambulance_live_ws(websocket: WebSocket, session_id: str, db: Session = Depends(get_db)):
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
            reroute_event, payload = advance_session_tick(session, db, tick_sec=tick_sec)
            if reroute_event:
                await websocket.send_json({
                    "type": "reroute",
                    "event": reroute_event,
                    "route": payload.get("route"),
                    "previous_routes": payload.get("previous_routes"),
                    "is_simulation": True,
                })
            await websocket.send_json(payload)
            if payload.get("status") in ("Arrived", "Stopped"):
                break
            await asyncio.sleep(tick_sec)
    except WebSocketDisconnect:
        pass
    finally:
        with _state_lock:
            if session["status"] in ("En route", "Rerouting"):
                session["status"] = "Stopped"
