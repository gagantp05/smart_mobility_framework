from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import random
import time

from database.connection import get_db
from middleware.auth import get_current_user

try:
    from ai_engine.predictor import predictor
except ImportError:
    predictor = None

router = APIRouter()

# ── Dynamic Simulation Engine for Dashboard ──────────────────────────────────────

def _get_live_simulation_state():
    """Generates a fully deterministic live simulation state based on current time."""
    now = datetime.utcnow()
    # Base seed ticks every 2 seconds for smooth live updates
    live_seed = int(time.time() / 2)
    random.seed(live_seed)
    
    # Time of day simulation
    hour = now.hour
    is_rush = (8 <= hour <= 10) or (17 <= hour <= 19)
    is_night = (0 <= hour <= 5)
    
    # Base metrics
    base_veh = 1800 if is_rush else (400 if is_night else 900)
    total_vehicles = base_veh + random.randint(-50, 150)
    
    base_cong = 80 if is_rush else (15 if is_night else 40)
    avg_congestion = min(98, max(5, base_cong + random.randint(-10, 15)))
    
    avg_speed = max(10, 70 - int(avg_congestion * 0.6) + random.randint(-5, 5))
    
    # Environment & Pollution
    base_aqi = 120 if is_rush else (40 if is_night else 80)
    aqi = base_aqi + random.randint(-15, 20)
    co2 = int((total_vehicles * 0.15) * (1 + (avg_congestion/100))) # Metric tons
    
    # Health & System
    backend_health = random.choice([98, 99, 100])
    ml_health = random.choice([95, 97, 100]) if aqi < 150 else random.choice([80, 85, 90])
    sensor_conn = random.randint(92, 100)
    
    # Signals
    total_signals = 142
    failed_signals = random.randint(0, 3)
    active_incidents = random.randint(1, 5) if is_rush else random.randint(0, 2)
    
    # Weather
    weather = "Clear"
    if random.random() < 0.1:
        weather = "Rain"
        avg_speed = int(avg_speed * 0.7)
        avg_congestion = min(100, avg_congestion + 20)
    elif random.random() < 0.05:
        weather = "Fog"
        avg_speed = int(avg_speed * 0.6)
    
    # Recent Events (Feed)
    event_pool = [
        {"type": "alert", "msg": f"High congestion detected at Silk Board (92%)"},
        {"type": "info", "msg": "Smart signal timing optimized at MG Road."},
        {"type": "warning", "msg": "Ambulance approaching Hebbal. Route cleared."},
        {"type": "critical", "msg": "Accident reported on Outer Ring Road."},
        {"type": "success", "msg": "Traffic flowing smoothly in Electronic City."},
        {"type": "warning", "msg": f"AQI spike detected ({aqi}). Eco-routing active."},
        {"type": "error", "msg": f"Sensor disconnect at KR Puram junction."},
    ]
    # Pick 3 random events based on current minute so it changes slowly
    random.seed(int(time.time() / 20))
    active_events = random.sample(event_pool, 3)
    
    # Analytics
    fuel_efficiency = max(8.0, 18.0 - (avg_congestion / 10.0))
    eco_score = max(10, 100 - int(aqi / 3) - int(avg_congestion / 5))
    
    route_analytics = {
        "fastest_route_pct": random.randint(60, 85),
        "time_saved_hrs": round(total_vehicles * random.uniform(0.1, 0.3), 1),
        "traffic_opt_score": random.randint(75, 95),
        "fuel_efficiency": round(fuel_efficiency, 1),
        "eco_score": eco_score
    }
    
    # Signals
    green_sigs = int(total_signals * random.uniform(0.4, 0.6))
    red_sigs = int(total_signals * random.uniform(0.3, 0.4))
    yellow_sigs = total_signals - green_sigs - red_sigs - failed_signals
    signals = {
        "red": red_sigs,
        "yellow": yellow_sigs,
        "green": green_sigs,
        "junction_health": sensor_conn
    }
    
    # Predictions powered by ML Engine if available
    if predictor:
        hour_code = now.hour
        is_wknd = 1 if now.weekday() >= 5 else 0
        w_code = 1 if weather == "Rain" else 2 if weather == "Fog" else 0
        
        zones = ["Silk Board", "Hebbal", "KR Puram", "Electronic City", "Whitefield", "Marathahalli", "Majestic"]
        z_scores = []
        for z in zones:
            c = predictor.forecast_congestion(hour_code, is_wknd, w_code, 400, active_incidents, 30, "lstm")
            z_scores.append({"z": z, "c": c})
        z_scores.sort(key=lambda x: x["c"], reverse=True)
        high_risk_zones = [x["z"] for x in z_scores[:3]]
        
        future_spikes = [
            f"{(hour_code+1)%24:02d}:00 - {high_risk_zones[0]}", 
            f"{(hour_code+2)%24:02d}:30 - {high_risk_zones[1]}"
        ]
        
        ai_recs = [
            f"Reroute heavy vehicles from {high_risk_zones[0]}",
            f"Extend green light at {high_risk_zones[1]} by 15s"
        ]
        
        delay_mins = int(z_scores[0]["c"] * 0.4)
        
        predictions = {
            "high_risk_zones": high_risk_zones,
            "future_spikes": future_spikes,
            "ai_recommendations": ai_recs,
            "travel_delay_mins": delay_mins
        }
    else:
        predictions = {
            "high_risk_zones": random.sample(["Silk Board", "Hebbal", "KR Puram", "Electronic City", "Whitefield", "Marathahalli", "Majestic"], 3),
            "future_spikes": random.sample([
                "18:00 - MG Road", 
                "19:30 - ORR", 
                "09:00 - Indiranagar",
                "17:45 - Silk Board Junction"
            ], 2),
            "ai_recommendations": random.sample([
                "Reroute heavy vehicles from ORR", 
                "Extend green light at Hebbal by 15s", 
                "Deploy emergency unit to Silk Board",
                "Activate dynamic tolling on Hosur Road"
            ], 2),
            "travel_delay_mins": int(avg_congestion * 0.4)
        }
    
    # Weather Impact
    weather_impact = {
        "rain_impact": 60 if weather == "Rain" else 0,
        "fog_impact": 40 if weather == "Fog" else 0,
        "slowdown_probability": min(95, avg_congestion + (30 if weather != "Clear" else 0))
    }
    
    return {
        "timestamp": now.isoformat() + "Z",
        "metrics": {
            "total_vehicles": total_vehicles,
            "avg_speed": avg_speed,
            "avg_congestion": avg_congestion,
            "active_incidents": active_incidents,
            "aqi": aqi,
            "co2_emissions": co2,
        },
        "system": {
            "backend_health": backend_health,
            "ml_health": ml_health,
            "sensor_connectivity": sensor_conn,
            "failed_signals": failed_signals,
            "total_signals": total_signals,
            "weather": weather,
        },
        "route_analytics": route_analytics,
        "signals": signals,
        "predictions": predictions,
        "weather_impact": weather_impact,
        "events": active_events
    }

@router.get("/dashboard-live")
def get_live_dashboard(current_user = Depends(get_current_user)):
    """Unified endpoint for the new AI Command Center dashboard."""
    return _get_live_simulation_state()


@router.get("/prediction-chart")
def get_prediction_chart(current_user = Depends(get_current_user)):
    """Returns past 3 hours of data and 1 hour of AI predicted data."""
    now = datetime.utcnow()
    points = []
    
    # Past 3 hours (12 points, 15 min intervals)
    for i in range(12, 0, -1):
        t = now - timedelta(minutes=i*15)
        hour = t.hour
        base_cong = 75 if (8 <= hour <= 10 or 17 <= hour <= 19) else 35
        points.append({
            "time": t.strftime("%H:%M"),
            "historical": base_cong + random.randint(-15, 15),
            "predicted": None
        })
        
    # Current point
    points.append({
        "time": now.strftime("%H:%M"),
        "historical": points[-1]["historical"] if points else 50,
        "predicted": points[-1]["historical"] if points else 50
    })
    
    # Future 1 hour (4 points)
    last_val = points[-1]["historical"]
    is_wknd = 1 if now.weekday() >= 5 else 0
    for i in range(1, 5):
        t = now + timedelta(minutes=i*15)
        hour = t.hour
        if predictor:
            pred = predictor.forecast_congestion(now.hour, is_wknd, 0, 400, 0, i*15, "lstm")
            pred = int(pred)
        else:
            # AI prediction curves towards typical average
            target = 75 if (8 <= hour <= 10 or 17 <= hour <= 19) else 35
            pred = int(last_val + (target - last_val) * (i/4)) + random.randint(-5, 5)
            
        points.append({
            "time": t.strftime("%H:%M"),
            "historical": None,
            "predicted": pred
        })
        
    return points


# ── Legacy endpoints kept for compatibility ────────────────────────────────────

@router.get("/")
def get_traffic_data(limit: int = 20, offset: int = 0, db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    from models.all_models import TrafficData
    data = db.query(TrafficData).order_by(TrafficData.timestamp.desc()).offset(offset).limit(limit).all()
    return data

@router.get("/stats")
def get_legacy_stats(db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    sim = _get_live_simulation_state()
    return {
        "total_vehicles": sim["metrics"]["total_vehicles"],
        "active_incidents": sim["metrics"]["active_incidents"],
        "avg_speed": sim["metrics"]["avg_speed"],
        "avg_congestion": sim["metrics"]["avg_congestion"],
        "vehicle_delta": random.randint(-5, 12),
        "incident_delta": random.choice([-1, 0, 1])
    }

@router.get("/chart")
def get_legacy_chart(hours: int = 24, db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    time_points = []
    base_time = datetime.utcnow() - timedelta(hours=hours)
    
    for i in range(hours):
        hour_time = base_time + timedelta(hours=i)
        hour_of_day = hour_time.hour
        is_rush_hour = (8 <= hour_of_day <= 10) or (17 <= hour_of_day <= 19)
        base_veh = 600 if is_rush_hour else (150 if 0 <= hour_of_day <= 5 else 350)
        
        time_points.append({
            "time": hour_time.strftime("%H:00"),
            "vehicles": base_veh + random.randint(-50, 100),
            "speed": max(15, 60 - (base_veh // 20) + random.randint(-5, 5)),
            "congestion": min(95, max(10, (base_veh // 10) + random.randint(-10, 15)))
        })
    return time_points
