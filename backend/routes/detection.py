import os
import uuid
from typing import Dict, List, Optional

import aiofiles
import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.settings import settings
from database.connection import get_db
from middleware.auth import get_current_user
from models.all_models import DetectionLog

router = APIRouter()

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/bmp"}


class DetectionItemSchema(BaseModel):
    vehicle_class: str = Field(..., alias="class")
    confidence: float
    bbox: List[float]

    model_config = {"populate_by_name": True}


class DetectionProcessResponse(BaseModel):
    id: int
    image_path: str
    timestamp: str
    total_vehicles: int
    class_counts: Dict[str, int]
    avg_confidence: float
    inference_time_ms: int
    model_name: str
    imgsz: int
    annotated_image: str
    detections: List[DetectionItemSchema]


@router.get("/health")
async def detection_health(current_user=Depends(get_current_user)):
    """Check connectivity to the YOLOv8 ML Engine and return loaded model info."""
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(f"{settings.ML_ENGINE_URL}/health", timeout=5.0)
            resp.raise_for_status()
            return {"status": "ok", "ml_engine": resp.json()}
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"ML Engine is unreachable at {settings.ML_ENGINE_URL}: {exc}",
        )
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"ML Engine health check failed ({exc.response.status_code})",
        )


@router.get("/latest")
def get_latest_detections(
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return (
        db.query(DetectionLog)
        .order_by(DetectionLog.timestamp.desc())
        .limit(limit)
        .all()
    )


@router.post("/process", response_model=DetectionProcessResponse)
async def process_image(
    file: UploadFile = File(...),
    high_accuracy: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()
    content_type = (file.content_type or "").lower()

    if ext not in ALLOWED_EXTENSIONS and content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{content_type or ext}'. Upload JPG, PNG, WEBP, or BMP.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=422, detail="Uploaded image file is empty.")

    if len(content) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=422,
            detail=f"File too large ({len(content)} bytes). Maximum allowed size is 10 MB.",
        )

    safe_name = f"{uuid.uuid4().hex}{ext or '.jpg'}"
    file_path = os.path.join(UPLOAD_DIR, safe_name)
    async with aiofiles.open(file_path, "wb") as out_file:
        await out_file.write(content)

    # Forward to ML Engine
    try:
        form_data = {}
        if high_accuracy is not None:
            form_data["high_accuracy"] = "true" if high_accuracy else "false"

        async with httpx.AsyncClient() as client:
            files = {"file": (safe_name, content, file.content_type or "image/jpeg")}
            response = await client.post(
                f"{settings.ML_ENGINE_URL}/detect",
                files=files,
                data=form_data,
                timeout=settings.ML_REQUEST_TIMEOUT,
            )
            response.raise_for_status()
            ml_result = response.json()
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=503,
            detail="ML Engine timed out while processing the image. Please try again.",
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"ML Engine is unavailable at {settings.ML_ENGINE_URL}: {exc}",
        )
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        try:
            err_detail = exc.response.json().get("error", exc.response.text)
        except Exception:
            err_detail = exc.response.text
        if status in (400, 422):
            raise HTTPException(status_code=422, detail=f"Invalid image: {err_detail}")
        raise HTTPException(status_code=500, detail=f"ML Engine error: {err_detail}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Unexpected detection error: {exc}")

    # Single source of truth from ML Engine
    total_vehicles = int(ml_result["total_vehicles"])
    class_counts = ml_result["class_counts"]
    avg_confidence = float(ml_result["avg_confidence"])
    inference_time_ms = int(ml_result["inference_time_ms"])

    log = DetectionLog(
        image_path=f"/uploads/{safe_name}",
        vehicle_count=total_vehicles,
        vehicle_types=class_counts,
        confidence=avg_confidence,
        processing_time_ms=inference_time_ms,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "id": log.id,
        "image_path": log.image_path,
        "timestamp": log.timestamp.isoformat() if log.timestamp else "",
        "total_vehicles": total_vehicles,
        "class_counts": class_counts,
        "avg_confidence": avg_confidence,
        "inference_time_ms": inference_time_ms,
        "model_name": ml_result["model_name"],
        "imgsz": ml_result["imgsz"],
        "annotated_image": ml_result["annotated_image"],
        "detections": ml_result["detections"],
    }
