"""
Map Service — provides traffic markers, incidents, heatmap, vehicles,
congestion trend, and WebSocket live updates for the Live Map module.
All data is mock/simulated for Bengaluru's six key locations.
"""
import random
import math
from datetime import datetime, timedelta
from typing import List
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from middleware.auth import get_current_user

router = APIRouter()

# ── Mock data seed ─────────────────────────────────────────────────────────────

MOCK_LOCATIONS = [
    {"id": "silk_board",      "name": "Silk Board",      "lat": 12.9172, "lng": 77.6228},
    {"id": "hebbal",          "name": "Hebbal",           "lat": 13.0358, "lng": 77.5970},
    {"id": "mg_road",         "name": "MG Road",          "lat": 12.9756, "lng": 77.6097},
    {"id": "electronic_city", "name": "Electronic City",  "lat": 12.8399, "lng": 77.6770},
    {"id": "whitefield",      "name": "Whitefield",       "lat": 12.9698, "lng": 77.7499},
    {"id": "kr_puram",        "name": "KR Puram",         "lat": 13.0050, "lng": 77.6960},
]

INCIDENT_TYPES = ["Accident", "Signal Failure", "Road Work"]
SEVERITIES     = ["low", "medium", "high"]
VEHICLE_TYPES  = ["car", "bus", "truck"]
WEATHER_CONDS  = ["clear", "rain", "fog"]


def _congestion_level(pct: int) -> str:
    if pct < 40:
        return "low"
    if pct < 70:
        return "moderate"
    return "heavy"


def _make_traffic_markers():
    now = datetime.utcnow()
    now_str = now.isoformat() + "Z"
    # Use time-based seed for realistic variation
    seed = int(now.timestamp() / 5)  # Changes every 5 seconds
    random.seed(seed)
    
    markers = []
    for i, loc in enumerate(MOCK_LOCATIONS):
        # Base congestion varies by location and time of day
        hour = now.hour
        base_pct = 30 + (i * 10) + (20 if 8 <= hour <= 10 or 17 <= hour <= 19 else 0)
        pct = min(95, max(10, base_pct + random.randint(-15, 15)))
        speed = max(5, int(80 - pct * 0.7 + random.randint(-5, 5)))
        markers.append({
            "id":               loc["id"],
            "location_name":    loc["name"],
            "latitude":         loc["lat"] + random.uniform(-0.002, 0.002),
            "longitude":        loc["lng"] + random.uniform(-0.002, 0.002),
            "congestion_level": _congestion_level(pct),
            "vehicle_count":    random.randint(50, 500),
            "speed_kmh":        speed,
            "congestion_percent": pct,
            "timestamp":        now_str,
        })
    random.seed()  # Reset seed
    return markers


def _make_incidents():
    now = datetime.utcnow()
    # Use time-based seed for realistic variation
    seed = int(now.timestamp() / 60)  # Changes every minute
    random.seed(seed)
    
    incidents = []
    for i, loc in enumerate(MOCK_LOCATIONS[:4]):
        incidents.append({
            "id":            f"inc_{i+1}",
            "type":          INCIDENT_TYPES[i % len(INCIDENT_TYPES)],
            "severity":      SEVERITIES[i % len(SEVERITIES)],
            "latitude":      loc["lat"] + random.uniform(-0.003, 0.003),
            "longitude":     loc["lng"] + random.uniform(-0.003, 0.003),
            "location_name": loc["name"],
            "description":   f"Reported {INCIDENT_TYPES[i % len(INCIDENT_TYPES)].lower()} near {loc['name']}. Roadblocks active.",
            "timestamp":     (now - timedelta(minutes=random.randint(5, 60))).isoformat() + "Z",
            "status":        "open",
        })
    random.seed()  # Reset seed
    return incidents


def _make_parking():
    now = datetime.utcnow().isoformat() + "Z"
    parking = []
    for i, loc in enumerate(MOCK_LOCATIONS):
        # Deterministic simulation of parking capacity
        capacity = 100 + i * 50
        time_sec = time.time()
        # Varies slowly over time
        occ_ratio = 0.5 + 0.4 * math.sin(time_sec / 300 + i)
        occupied = int(capacity * occ_ratio)
        status = "full" if occ_ratio > 0.85 else "available"
        
        parking.append({
            "id": f"park_{i+1}",
            "location_name": f"{loc['name']} Smart Hub",
            "latitude": loc["lat"] + 0.002,
            "longitude": loc["lng"] - 0.002,
            "capacity": capacity,
            "occupied": occupied,
            "status": status,
            "timestamp": now
        })
    return parking


def _make_heatmap():
    points = []
    for loc in MOCK_LOCATIONS:
        # cluster of points around each location
        for _ in range(8):
            points.append({
                "latitude":  loc["lat"] + random.uniform(-0.02, 0.02),
                "longitude": loc["lng"] + random.uniform(-0.02, 0.02),
                "intensity": round(random.uniform(0.1, 1.0), 2),
            })
    return points


def _make_vehicles():
    now = datetime.utcnow()
    time_sec = now.timestamp()
    
    vehicles = []
    for i in range(50):
        base = MOCK_LOCATIONS[i % len(MOCK_LOCATIONS)]
        # Deterministic orbital movement around base location
        speed = 15 + (i % 10) * 5
        radius = 0.005 + (i % 5) * 0.002
        # Angle changes over time to simulate movement
        angle = (time_sec * (speed / 1000.0)) + i
        
        vehicles.append({
            "id":              f"veh_{i+1}",
            "latitude":        base["lat"] + math.sin(angle) * radius,
            "longitude":       base["lng"] + math.cos(angle) * radius,
            "heading_degrees": (math.degrees(angle) + 90) % 360,
            "speed_kmh":       speed,
            "type":            VEHICLE_TYPES[i % len(VEHICLE_TYPES)],
        })
    return vehicles


def _make_congestion_trend():
    now = datetime.utcnow()
    # Use time-based seed for realistic variation
    seed = int(now.timestamp() / 30)  # Changes every 30 seconds
    random.seed(seed)
    
    points = []
    for i in range(36):  # 30 minutes, every 50 seconds ≈ 36 points
        t = now - timedelta(minutes=30 - i * (30 / 36))
        # Simulate realistic trend with some continuity
        base_congestion = 50 + int(20 * math.sin(i / 6))
        points.append({
            "time":       t.strftime("%H:%M"),
            "congestion": max(20, min(90, base_congestion + random.randint(-10, 10))),
            "speed":      random.randint(15, 70),
        })
    random.seed()  # Reset seed
    return points


def _make_weather():
    now = datetime.utcnow().isoformat() + "Z"
    return [
        {
            "location_name": loc["name"],
            "latitude":      loc["lat"],
            "longitude":     loc["lng"],
            "condition":     random.choice(WEATHER_CONDS),
            "temperature_c": random.randint(22, 35),
            "timestamp":     now,
        }
        for loc in MOCK_LOCATIONS
    ]


def _make_emergency_vehicles():
    now = datetime.utcnow()
    time_sec = now.timestamp()
    types = ["Ambulance", "Fire Truck", "Police", "Ambulance"]
    vehicles = []
    for i, t in enumerate(types):
        base = MOCK_LOCATIONS[i % len(MOCK_LOCATIONS)]
        # Faster orbital movement
        speed = 60 + i * 10
        radius = 0.01 + i * 0.002
        angle = (time_sec * (speed / 1000.0)) + (i * 2)
        
        vehicles.append({
            "id":              f"emv_{i+1}",
            "type":            t,
            "latitude":        base["lat"] + math.sin(angle) * radius,
            "longitude":       base["lng"] + math.cos(angle) * radius,
            "heading_degrees": (math.degrees(angle) + 90) % 360,
            "status":          "active",
            "timestamp":       now.isoformat() + "Z",
        })
    return vehicles


# ── REST endpoints ─────────────────────────────────────────────────────────────

@router.get("/traffic-markers")
def get_traffic_markers(current_user=Depends(get_current_user)):
    return _make_traffic_markers()


@router.get("/incidents")
def get_map_incidents(current_user=Depends(get_current_user)):
    return _make_incidents()


@router.get("/heatmap")
def get_heatmap(current_user=Depends(get_current_user)):
    return _make_heatmap()


@router.get("/vehicles")
def get_vehicles(current_user=Depends(get_current_user)):
    return _make_vehicles()


@router.get("/congestion-trend")
def get_congestion_trend(current_user=Depends(get_current_user)):
    return _make_congestion_trend()


@router.get("/weather")
def get_weather(current_user=Depends(get_current_user)):
    return _make_weather()


@router.get("/emergency-vehicles")
def get_emergency_vehicles(current_user=Depends(get_current_user)):
    return _make_emergency_vehicles()


@router.get("/parking")
def get_parking(current_user=Depends(get_current_user)):
    return _make_parking()


# ── WebSocket ──────────────────────────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict):
        import json
        for ws in list(self.active):
            try:
                await ws.send_text(json.dumps(data))
            except Exception:
                self.disconnect(ws)


manager = ConnectionManager()


@router.websocket("/ws")
async def websocket_map(websocket: WebSocket):
    """
    WebSocket endpoint at /api/v1/map/ws
    Broadcasts traffic_update and incident_created events every ~5 seconds.
    """
    import asyncio
    await manager.connect(websocket)
    try:
        while True:
            # Simulate a random traffic update
            marker = random.choice(_make_traffic_markers())
            await manager.broadcast({"type": "traffic_update", "data": marker})
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
