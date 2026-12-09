from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Optional
from database.connection import get_db
from models.all_models import Incident
from middleware.auth import get_current_user
from pydantic import BaseModel

router = APIRouter()

class IncidentCreate(BaseModel):
    type: str
    severity: str
    location: str
    description: str

@router.get("/")
def get_incidents(status: Optional[str] = None, severity: Optional[str] = None, limit: int = 50, db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    query = db.query(Incident)
    if status:
        query = query.filter(Incident.status == status)
    if severity:
        query = query.filter(Incident.severity == severity)
    
    return query.order_by(Incident.timestamp.desc()).limit(limit).all()

@router.post("/")
def create_incident(incident_in: IncidentCreate, db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    incident = Incident(**incident_in.dict())
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident
