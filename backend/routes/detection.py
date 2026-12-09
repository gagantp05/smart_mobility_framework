from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
import httpx
from database.connection import get_db
from models.all_models import DetectionLog
from middleware.auth import get_current_user
from config.settings import settings
import aiofiles
import os

router = APIRouter()

# Ensure uploads directory exists
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.get("/latest")
def get_latest_detections(limit: int = 10, db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    logs = db.query(DetectionLog).order_by(DetectionLog.timestamp.desc()).limit(limit).all()
    return logs

@router.post("/process")
async def process_image(file: UploadFile = File(...), db: Session = Depends(get_db), current_user = Depends(get_current_user)):
    # 1. Save uploaded file temporarily
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    async with aiofiles.open(file_path, 'wb') as out_file:
        content = await file.read()
        await out_file.write(content)

    # 2. Forward to ML Engine
    try:
        async with httpx.AsyncClient() as client:
            files = {'file': (file.filename, open(file_path, 'rb'), file.content_type)}
            response = await client.post(f"{settings.ML_ENGINE_URL}/detect", files=files, timeout=30.0)
            response.raise_for_status()
            ml_result = response.json()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"ML Engine Error: {str(e)}")

    # 3. Save to database
    log = DetectionLog(
        image_path=f"/{file_path}",
        vehicle_count=ml_result.get("vehicle_count", 0),
        vehicle_types=ml_result.get("vehicle_types", {}),
        confidence=ml_result.get("confidence", 0.0),
        processing_time_ms=ml_result.get("processing_time_ms", 0)
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    
    return log
