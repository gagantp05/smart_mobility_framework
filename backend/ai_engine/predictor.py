from ai_engine.data_generator import generate_traffic_data
from ai_engine.models import ModelManager
from datetime import datetime, timedelta

class AI_Predictor:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(AI_Predictor, cls).__new__(cls)
            cls._instance.initialize()
        return cls._instance
        
    def initialize(self):
        print("Initializing AI Predictive Engine...")
        df = generate_traffic_data(5000)
        self.manager = ModelManager()
        
        X_train, X_test, y_train, y_test = self.manager.prepare_data(df)
        print("Training Scikit-Learn models...")
        self.manager.train_sklearn_models(X_train, y_train, X_test, y_test)
        
        print("Training PyTorch LSTM model...")
        self.manager.train_lstm(X_train, y_train, X_test, y_test, epochs=10)
        print("AI Engine initialized successfully.")
        
    def get_model_metrics(self):
        return self.manager.metrics
        
    def forecast_congestion(self, base_hour, is_weekend, weather, base_volume, incident, minutes_ahead, model="random_forest"):
        # Adjust time and logic based on minutes ahead
        future_hour = (base_hour + minutes_ahead // 60) % 24
        
        # Slightly reduce incident probability into the future unless it's a huge crash
        future_incident = incident if minutes_ahead < 60 else 0
        
        features = {
            "hour": future_hour,
            "day": 0, # simplified
            "is_weekend": is_weekend,
            "weather": weather,
            "volume": base_volume,
            "incident": future_incident
        }
        
        return self.manager.predict(model, features)
        
    def retrain(self):
        print("Retraining AI Predictive Engine with new simulated data...")
        df = generate_traffic_data(1000) # smaller dataset for fast retrain
        X_train, X_test, y_train, y_test = self.manager.prepare_data(df)
        self.manager.train_sklearn_models(X_train, y_train, X_test, y_test)
        self.manager.train_lstm(X_train, y_train, X_test, y_test, epochs=20)
        print("AI Engine retraining completed.")
        return self.get_model_metrics()
        
predictor = AI_Predictor()
