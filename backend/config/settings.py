from pydantic_settings import BaseSettings
import os
from dotenv import load_dotenv

load_dotenv()

class Settings(BaseSettings):
    PROJECT_NAME: str = "Smart Mobility Framework"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    
    # DB
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://postgres:password@localhost:5432/smart_mobility")
    
    # Auth
    SECRET_KEY: str = os.getenv("SECRET_KEY", "your-super-secret-jwt-key-change-this-in-production")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
    
    # ML Engine
    ML_SERVER_HOST: str = os.getenv("ML_SERVER_HOST", "127.0.0.1")
    ML_SERVER_PORT: str = os.getenv("ML_SERVER_PORT", "8001")
    ML_CONNECT_HOST: str = "127.0.0.1" if ML_SERVER_HOST in ("0.0.0.0", "") else ML_SERVER_HOST
    ML_ENGINE_URL: str = os.getenv("ML_ENGINE_URL", f"http://{ML_CONNECT_HOST}:{ML_SERVER_PORT}")
    ML_REQUEST_TIMEOUT: float = float(os.getenv("ML_REQUEST_TIMEOUT", "120.0"))

    # Ambulance Routing
    AMBULANCE_SPEED_BOOST: float = float(os.getenv("AMBULANCE_SPEED_BOOST", "1.3"))
    AMBULANCE_REROUTE_MARGIN: float = float(os.getenv("AMBULANCE_REROUTE_MARGIN", "0.10"))
    AMBULANCE_SIM_SPEED_MULTIPLIER: float = float(os.getenv("AMBULANCE_SIM_SPEED_MULTIPLIER", "12.0"))
    JAM_MODERATE_FACTOR: float = float(os.getenv("JAM_MODERATE_FACTOR", "0.5"))
    JAM_HEAVY_FACTOR: float = float(os.getenv("JAM_HEAVY_FACTOR", "0.2"))
    JAM_DEFAULT_DURATION_S: int = int(os.getenv("JAM_DEFAULT_DURATION_S", "300"))
    
    class Config:
        case_sensitive = True

settings = Settings()
