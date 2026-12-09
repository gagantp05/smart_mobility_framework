"""
Route Service — provides AI-based route planning with Dijkstra and A*.
Simulates Bengaluru's smart city nodes and real-time congestion polling.
"""
import uuid
import random
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional

from middleware.auth import get_current_user
from routes.graph import (
    NODES,
    get_current_graph,
    find_shortest_path_dijkstra,
    find_fastest_path_astar
)

router = APIRouter()

# ── Schemas ────────────────────────────────────────────────────────────────────

class RoutePlanRequest(BaseModel):
    source: str
    destination: str
    algorithm: Optional[str] = "astar"  # "astar" or "dijkstra"

# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.post("/plan")
def plan_route(req: RoutePlanRequest, current_user=Depends(get_current_user)):
    src, dst = req.source.strip(), req.destination.strip()

    if src not in NODES:
        raise HTTPException(status_code=400, detail=f"Unknown source: '{src}'")
    if dst not in NODES:
        raise HTTPException(status_code=400, detail=f"Unknown destination: '{dst}'")
    if src == dst:
        raise HTTPException(status_code=400, detail="Source and destination must be different.")

    graph = get_current_graph()

    # 1. Fastest Route (A* optimizing for time)
    fastest_result = find_fastest_path_astar(src, dst, graph)
    
    # 2. Shortest Route (Dijkstra optimizing for distance)
    shortest_result = find_shortest_path_dijkstra(src, dst, graph, weight_key="distance")
    
    # 3. Eco-Friendly Route (Dijkstra optimizing for pollution)
    eco_result = find_shortest_path_dijkstra(src, dst, graph, weight_key="pollution")

    if not fastest_result or not shortest_result or not eco_result:
        raise HTTPException(status_code=404, detail="No route found between these locations.")

    def format_route(label, algo_result, is_recommended=False):
        # Calculate fuel (liters) and CO2 (grams) based on distance
        fuel = round(algo_result["total_distance_km"] * 0.08, 2)
        co2 = round(fuel * 2310)
        
        # Calculate overall congestion
        heavy = sum(1 for s in algo_result["segments"] if s["congestion"] == "heavy")
        mod = sum(1 for s in algo_result["segments"] if s["congestion"] == "moderate")
        total = len(algo_result["segments"])
        
        congestion_percent = int(((heavy * 1.0 + mod * 0.5) / total) * 100)
        
        # Confidence logic based on algorithm
        confidence = random.randint(88, 98) if req.algorithm == "astar" else random.randint(85, 95)

        return {
            "route_id": str(uuid.uuid4()),
            "label": label,
            "distance_km": algo_result["total_distance_km"],
            "eta_minutes": algo_result["total_time_min"],
            "fuel_litres": fuel,
            "co2_grams": co2,
            "congestion_percent": congestion_percent,
            "confidence": confidence,
            "is_recommended": is_recommended,
            "nodes": algo_result["nodes"],
            "segments": algo_result["segments"],
            "risk_level": "high" if congestion_percent > 70 else ("medium" if congestion_percent > 40 else "low")
        }

    # Format routes
    routes = [
        format_route("Fastest", fastest_result, is_recommended=True),
        format_route("Shortest", shortest_result, is_recommended=False),
        format_route("Eco-Friendly", eco_result, is_recommended=False)
    ]
    
    # Optional logic to swap primary if user specifically selected Dijkstra and it's different
    if req.algorithm == "dijkstra":
        routes[0]["is_recommended"] = False
        routes[1]["is_recommended"] = True

    return routes

@router.get("/{route_id}/congestion")
def get_route_congestion(route_id: str, current_user=Depends(get_current_user)):
    """Simulate live congestion check for an active route to trigger dynamic rerouting."""
    now = datetime.utcnow()
    # 20% chance of a severe congestion spike to trigger a reroute
    if random.random() < 0.2:
        return {
            "route_id": route_id,
            "status": "incident_detected",
            "message": "Heavy traffic detected ahead! Rerouting recommended.",
            "timestamp": now.isoformat() + "Z",
        }
    
    return {
        "route_id": route_id,
        "status": "clear",
        "timestamp": now.isoformat() + "Z",
    }

@router.get("/nodes")
def get_nodes(current_user=Depends(get_current_user)):
    """Returns the list of smart city nodes for the frontend."""
    return [{"id": name, "name": name, "lat": data["lat"], "lng": data["lng"]} for name, data in NODES.items()]

@router.get("/public-transport")
def get_public_transport(source: str, destination: str, current_user=Depends(get_current_user)):
    # Existing mock logic
    if source not in NODES or destination not in NODES:
        raise HTTPException(status_code=400, detail="Invalid source or destination.")

    now = datetime.now()
    options = []
    
    dep1 = now + timedelta(minutes=random.randint(5, 20))
    arr1 = dep1 + timedelta(minutes=random.randint(30, 90))
    options.append({
        "mode": "Bus",
        "line_name": f"BMTC {random.randint(100, 500)}",
        "departure_time": dep1.strftime("%H:%M"),
        "arrival_time": arr1.strftime("%H:%M"),
        "fare_inr": random.choice([20, 30, 40, 50]),
        "stops": [source, destination],
    })

    dep2 = now + timedelta(minutes=random.randint(3, 15))
    arr2 = dep2 + timedelta(minutes=random.randint(20, 60))
    options.append({
        "mode": "Metro",
        "line_name": f"Namma Metro {random.choice(['Green', 'Purple', 'Yellow'])} Line",
        "departure_time": dep2.strftime("%H:%M"),
        "arrival_time": arr2.strftime("%H:%M"),
        "fare_inr": random.choice([25, 35, 45, 60]),
        "stops": [source, destination],
    })

    return options
