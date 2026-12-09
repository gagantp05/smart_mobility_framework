import pandas as pd
import numpy as np
import random
from datetime import datetime, timedelta

def generate_traffic_data(num_samples=5000):
    """
    Generate synthetic historical traffic data for training ML models.
    Features:
      - hour_of_day (0-23)
      - day_of_week (0-6)
      - is_weekend (0 or 1)
      - weather_condition (encoded: 0=Clear, 1=Rain, 2=Fog)
      - base_volume (number of vehicles)
      - incident_active (0 or 1)
    Target:
      - congestion_percent (0-100)
    """
    np.random.seed(42)
    random.seed(42)
    
    data = []
    start_time = datetime(2025, 1, 1)
    
    for i in range(num_samples):
        # Time features
        t = start_time + timedelta(hours=i)
        hour = t.hour
        day = t.weekday()
        is_weekend = 1 if day >= 5 else 0
        
        # Weather
        weather = np.random.choice([0, 1, 2], p=[0.8, 0.15, 0.05])
        
        # Incident
        incident = np.random.choice([0, 1], p=[0.95, 0.05])
        
        # Base volume logic
        is_rush = (8 <= hour <= 10) or (17 <= hour <= 19)
        if is_weekend:
            base_vol = random.randint(200, 600)
        else:
            base_vol = random.randint(800, 1500) if is_rush else random.randint(300, 800)
            
        # Congestion calculation
        # Base
        congestion = (base_vol / 1500.0) * 60.0
        
        # Modifiers
        if weather == 1: # Rain
            congestion += 15
        elif weather == 2: # Fog
            congestion += 10
            
        if incident:
            congestion += 30
            
        # Add noise
        congestion += np.random.normal(0, 5)
        
        # Clip
        congestion = max(5, min(98, congestion))
        
        data.append({
            "hour": hour,
            "day": day,
            "is_weekend": is_weekend,
            "weather": weather,
            "volume": base_vol,
            "incident": incident,
            "congestion": round(congestion, 1)
        })
        
    df = pd.DataFrame(data)
    return df
