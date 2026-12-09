from sqlalchemy import Column, Integer, String, Float, DateTime, JSON
from sqlalchemy.sql import func
from database.connection import Base

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    email = Column(String, unique=True, index=True)
    password_hash = Column(String)
    role = Column(String, default="viewer")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class DetectionLog(Base):
    __tablename__ = "detection_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    image_path = Column(String)
    vehicle_count = Column(Integer)
    vehicle_types = Column(JSON)
    confidence = Column(Float)
    processing_time_ms = Column(Integer)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())

class Incident(Base):
    __tablename__ = "incidents"
    
    id = Column(Integer, primary_key=True, index=True)
    type = Column(String)
    severity = Column(String)
    location = Column(String)
    description = Column(String)
    status = Column(String, default="open")
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
