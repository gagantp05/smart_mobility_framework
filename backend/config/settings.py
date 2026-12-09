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
    ML_SERVER_HOST: str = os.getenv("ML_SERVER_HOST", "localhost")
    ML_SERVER_PORT: str = os.getenv("ML_SERVER_PORT", "8001")
    ML_ENGINE_URL: str = f"http://{ML_SERVER_HOST}:{ML_SERVER_PORT}"
    
    class Config:
        case_sensitive = True

settings = Settings()
