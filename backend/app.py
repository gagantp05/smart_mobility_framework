from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from config.settings import settings
from database.connection import engine, Base
from routes import auth, traffic, detection, incidents
from routes import map as map_routes
from routes import routes as route_routes
from routes import prediction as prediction_routes

# Initialize AI Engine on startup
try:
    from ai_engine.predictor import predictor
except ImportError:
    pass

# Create tables if they don't exist
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Backend API for Smart Mobility Framework"
)

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all for local dev, configure for prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount uploads directory to serve images
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Include routers
app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["auth"])
app.include_router(traffic.router, prefix=f"{settings.API_V1_STR}/traffic", tags=["traffic"])
app.include_router(detection.router, prefix=f"{settings.API_V1_STR}/detection", tags=["detection"])
app.include_router(incidents.router, prefix=f"{settings.API_V1_STR}/incidents", tags=["incidents"])
app.include_router(map_routes.router, prefix=f"{settings.API_V1_STR}/map", tags=["map"])
app.include_router(route_routes.router, prefix=f"{settings.API_V1_STR}/routes", tags=["routes"])
app.include_router(prediction_routes.router, prefix=f"{settings.API_V1_STR}/prediction", tags=["prediction"])

@app.get("/")
def root():
    return {"message": "Smart Mobility Framework API is running. Visit /docs for Swagger UI."}
