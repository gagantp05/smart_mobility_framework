"""
Prediction Service — AI congestion forecast using scikit-learn & PyTorch LSTM.
"""
from fastapi import APIRouter, Depends, Query
from middleware.auth import get_current_user
from datetime import datetime, timedelta
import random

try:
    from ai_engine.predictor import predictor
except ImportError:
    predictor = None

router = APIRouter()

def _congestion_level(pct: float) -> str:
    if pct < 40:
        return "low"
    if pct < 70:
        return "moderate"
    return "heavy"

@router.get("/congestion-forecast")
def get_congestion_forecast(
    location: str = "all",
    model: str = Query("lstm", description="ML model to use"),
    current_user=Depends(get_current_user),
):
    now = datetime.utcnow()
    forecast = []
    
    # Base simulation inputs for the predictor
    hour = now.hour
    is_weekend = 1 if now.weekday() >= 5 else 0
    weather = 0 # 0=Clear, 1=Rain, 2=Fog (simplified)

    if not predictor:
        # Fallback if ml engine fails to load
        return [{"timestamp": (now + timedelta(minutes=i*10)).isoformat()+"Z", "predicted_congestion_percent": 50, "predicted_congestion_level": "moderate", "confidence_percent": 50, "location_name": "Silk Board"} for i in range(1,4)]

    # We want 10 min, 30 min, 60 min
    intervals = [10, 30, 60]
    
    locations = ["Silk Board", "Hebbal", "MG Road", "Electronic City", "Whitefield", "KR Puram"] if location == "all" else [location]
    
    for loc in locations:
        loc_seed = hash(loc) % 100
        base_volume = 400 + loc_seed * 10
        incident = 0

        for mins in intervals:
            ts = now + timedelta(minutes=mins)
            # Use ML engine to predict
            pct = predictor.forecast_congestion(hour, is_weekend, weather, base_volume, incident, minutes_ahead=mins, model=model)
            
            # Confidence logic based on model and time ahead
            base_conf = 95 if model == "lstm" else 90
            confidence = max(50, base_conf - (mins // 10))
            
            forecast.append({
                "timestamp": ts.isoformat() + "Z",
                "minutes_ahead": mins,
                "location_name": loc,
                "model_used": model,
                "predicted_congestion_percent": int(pct),
                "predicted_congestion_level": _congestion_level(pct),
                "confidence_percent": confidence,
            })

    return forecast

@router.get("/compare-models")
def compare_models(current_user=Depends(get_current_user)):
    """Returns the MSE and Accuracy of all trained models."""
    if not predictor:
        return {"error": "AI Engine not initialized"}
    return predictor.get_model_metrics()

@router.get("/accident-risk")
def get_accident_risk(current_user=Depends(get_current_user)):
    """AI predicted accident risk scores for intersections."""
    # Simplified logic wrapping the predictor
    locations = ["Silk Board", "Hebbal", "MG Road", "Electronic City", "Whitefield", "KR Puram"]
    risks = []
    for loc in locations:
        loc_seed = hash(loc) % 100
        # Use RF model to predict congestion, high congestion -> higher risk
        if predictor:
            cong = predictor.forecast_congestion(datetime.utcnow().hour, 0, 0, 400 + loc_seed*10, 0, 10, "random_forest")
        else:
            cong = 50
            
        risk_score = min(98, cong * 0.8 + random.randint(5, 15))
        severity = "High" if risk_score > 70 else "Medium" if risk_score > 40 else "Low"
        
        risks.append({
            "location": loc,
            "risk_score": int(risk_score),
            "severity": severity,
            "ai_warning": f"High probability of rear-end collisions due to {int(cong)}% congestion" if severity == "High" else "Normal conditions"
        })
    return risks

@router.get("/signal-optimization")
def get_signal_optimization(current_user=Depends(get_current_user)):
    """AI recommended signal timings based on LSTM forecasts."""
    if not predictor:
        return []
        
    locations = ["Silk Board Junction", "Hebbal Flyover Entry", "KR Puram Station"]
    optimizations = []
    
    for loc in locations:
        loc_seed = hash(loc) % 100
        # Get 10 min forecast
        cong = predictor.forecast_congestion(datetime.utcnow().hour, 0, 0, 400 + loc_seed*10, 0, 10, "lstm")
        
        # Calculate optimal green time
        # Base green = 30s. Max = 90s.
        green_time = min(90, max(30, int(30 + (cong / 100.0) * 60)))
        
        optimizations.append({
            "junction": loc,
            "predicted_load": int(cong),
            "recommended_green_sec": green_time,
            "time_saved_est": round(green_time * 0.15, 1) # Estimated wait time saved
        })
    return optimizations

@router.post("/retrain")
def retrain_models(current_user=Depends(get_current_user)):
    """Continuously retrain models using new simulated live traffic data."""
    if not predictor:
        return {"error": "AI Engine not initialized"}
    metrics = predictor.retrain()
    return {"message": "Models retrained successfully", "metrics": metrics}

@router.get("/recommend-route")
def recommend_route(source: str = "MG Road", destination: str = "Silk Board", current_user=Depends(get_current_user)):
    """AI Recommendation Engine for the best route."""
    if not predictor:
        return []
    
    # We evaluate 3 alternate routes
    routes = [
        {"name": f"Via Inner Ring Road", "base_time": 45, "base_dist": 12},
        {"name": f"Via Hosur Road", "base_time": 35, "base_dist": 10},
        {"name": f"Via Outer Ring Road", "base_time": 50, "base_dist": 15}
    ]
    
    recommendations = []
    for r in routes:
        # Forecast congestion on this route
        route_seed = hash(r["name"]) % 100
        cong = predictor.forecast_congestion(datetime.utcnow().hour, 0, 0, 300 + route_seed*5, 0, 30, "lstm")
        
        # Calculate impacts
        time_multiplier = 1 + (cong / 100.0)
        est_time = int(r["base_time"] * time_multiplier)
        fuel_saved = round((100 - cong) * 0.05, 1) # Dummy fuel saved calculation
        
        confidence = 95 - int(cong * 0.1)
        
        recommendations.append({
            "route_name": r["name"],
            "predicted_congestion_percent": int(cong),
            "estimated_time_mins": est_time,
            "fuel_savings_percent": fuel_saved,
            "ai_confidence_percent": confidence,
            "recommendation": "Best alternate route" if cong < 40 else "High-congestion path" if cong > 70 else "Eco-friendly route"
        })
        
    # Sort by lowest estimated time
    recommendations.sort(key=lambda x: x["estimated_time_mins"])
    return recommendations

@router.get("/predictive-heatmap")
def predictive_heatmap(minutes_ahead: int = 30, current_user=Depends(get_current_user)):
    """Future Traffic Heatmap based on ML forecasts."""
    if not predictor:
        return []
        
    # Standard locations to generate heatmap around
    MOCK_LOCATIONS = [
        {"name": "Silk Board", "lat": 12.9172, "lng": 77.6228},
        {"name": "Hebbal", "lat": 13.0358, "lng": 77.5970},
        {"name": "MG Road", "lat": 12.9756, "lng": 77.6097},
        {"name": "Electronic City", "lat": 12.8399, "lng": 77.6770},
        {"name": "Whitefield", "lat": 12.9698, "lng": 77.7499},
        {"name": "KR Puram", "lat": 13.0050, "lng": 77.6960},
    ]
    
    points = []
    now = datetime.utcnow()
    hour = now.hour
    is_weekend = 1 if now.weekday() >= 5 else 0
    weather = 0 # 0=Clear
    
    for loc in MOCK_LOCATIONS:
        loc_seed = hash(loc["name"]) % 100
        base_vol = 400 + loc_seed*10
        # Get AI forecast for this location
        cong = predictor.forecast_congestion(hour, is_weekend, weather, base_vol, 0, minutes_ahead, "random_forest")
        
        # Intensity is higher if congestion is higher
        base_intensity = min(1.0, max(0.1, cong / 100.0))
        
        # Generate cluster of points around the location
        for _ in range(8):
            points.append({
                "latitude": loc["lat"] + random.uniform(-0.02, 0.02),
                "longitude": loc["lng"] + random.uniform(-0.02, 0.02),
                "intensity": round(base_intensity * random.uniform(0.7, 1.3), 2),
                "predicted_congestion": int(cong)
            })
            
    return points
