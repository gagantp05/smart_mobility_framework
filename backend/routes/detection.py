import asyncio
import base64
import json
import os
import threading
import time
import uuid
from typing import Dict, List, Optional
from urllib.parse import urlparse

import aiofiles
import cv2
import httpx
from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from jose import JWTError, jwt
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.settings import settings
from database.connection import get_db
from middleware.auth import get_current_user
from models.all_models import DetectionLog, User

router = APIRouter()

UPLOAD_DIR = "uploads"
VIDEO_UPLOAD_DIR = os.path.join(UPLOAD_DIR, "videos")
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VIDEO_UPLOAD_DIR, exist_ok=True)

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB (images)
MAX_VIDEO_SIZE_BYTES = 200 * 1024 * 1024  # 200 MB (videos)
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/bmp"}

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm"}
ALLOWED_VIDEO_CONTENT_TYPES = {
    "video/mp4",
    "video/x-msvideo",
    "video/avi",
    "video/quicktime",
    "video/x-matroska",
    "video/webm",
    "application/octet-stream",
}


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


def validate_stream_url(url: str) -> str:
    """Validate that stream URL uses rtsp, http, or https and has a network location."""
    cleaned = (url or "").strip()
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("rtsp", "http", "https") or not parsed.netloc:
        raise ValueError("Stream URL must start with rtsp://, http://, or https://")
    return cleaned


def _authenticate_ws_token(token: Optional[str], db: Session) -> Optional[User]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: Optional[str] = payload.get("sub")
        if not email:
            return None
    except JWTError:
        return None
    return db.query(User).filter(User.email == email).first()


def _resize_max_width(frame, max_width: int = 960):
    h, w = frame.shape[:2]
    if w > max_width:
        scale = max_width / float(w)
        return cv2.resize(frame, (max_width, int(round(h * scale))))
    return frame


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


@router.post("/video")
async def upload_video(
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
):
    """Validate and store a video file (max 200 MB) for streaming via /detection/live."""
    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()
    content_type = (file.content_type or "").lower()

    if ext not in ALLOWED_VIDEO_EXTENSIONS and content_type not in ALLOWED_VIDEO_CONTENT_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported video type '{content_type or ext}'. Upload MP4, AVI, MOV, MKV, or WEBM.",
        )

    video_id = f"{uuid.uuid4().hex}{ext or '.mp4'}"
    dest_path = os.path.join(VIDEO_UPLOAD_DIR, video_id)
    total_bytes = 0

    try:
        async with aiofiles.open(dest_path, "wb") as out_file:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_VIDEO_SIZE_BYTES:
                    raise HTTPException(
                        status_code=422,
                        detail="Video file exceeds maximum allowed size of 200 MB.",
                    )
                await out_file.write(chunk)
    except HTTPException:
        if os.path.exists(dest_path):
            os.remove(dest_path)
        raise

    if total_bytes == 0:
        if os.path.exists(dest_path):
            os.remove(dest_path)
        raise HTTPException(status_code=422, detail="Uploaded video file is empty.")

    return {
        "video_id": video_id,
        "filename": filename,
        "size_bytes": total_bytes,
    }


@router.websocket("/live")
async def live_detection_ws(websocket: WebSocket, db: Session = Depends(get_db)):
    """
    JWT-protected WebSocket for real-time vehicle detection & tracking.
    Supports modes: 'webcam', 'video', and 'stream'.
    """
    token = websocket.query_params.get("token")
    if not token:
        auth_header = websocket.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()

    user = _authenticate_ws_token(token, db)
    if user is None:
        await websocket.close(code=1008, reason="Authentication required")
        return

    await websocket.accept()

    session_id = uuid.uuid4().hex
    stop_event = threading.Event()
    video_path_to_cleanup: Optional[str] = None

    try:
        init_raw = await websocket.receive_text()
        config = json.loads(init_raw)
    except WebSocketDisconnect:
        return
    except Exception as exc:
        await websocket.send_json({"type": "error", "detail": f"Invalid init payload: {exc}"})
        await websocket.close(code=1003, reason="Invalid initialization message")
        return

    mode = (config.get("mode") or "webcam").lower()
    tracker = config.get("tracker", "bytetrack")
    line_position = float(config.get("line_position", 0.6))

    # Validate source before starting ML session
    source_target: Optional[str] = None
    if mode == "video":
        video_id = os.path.basename(config.get("video_id") or "")
        candidate = os.path.join(VIDEO_UPLOAD_DIR, video_id)
        if not video_id or not os.path.exists(candidate):
            await websocket.send_json({"type": "error", "detail": "Uploaded video not found."})
            await websocket.close(code=1003, reason="Video not found")
            return
        source_target = candidate
        video_path_to_cleanup = candidate
    elif mode == "stream":
        try:
            source_target = validate_stream_url(config.get("stream_url", ""))
        except ValueError as exc:
            await websocket.send_json({"type": "error", "detail": str(exc)})
            await websocket.close(code=1003, reason=str(exc))
            return
    elif mode != "webcam":
        await websocket.send_json({"type": "error", "detail": f"Unsupported mode: {mode}"})
        await websocket.close(code=1003, reason="Unsupported mode")
        return

    # Start stateful tracker session in ML Engine
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{settings.ML_ENGINE_URL}/live/session/start",
                json={
                    "session_id": session_id,
                    "tracker": tracker,
                    "line_position": line_position,
                },
                timeout=15.0,
            )
            resp.raise_for_status()
            session_info = resp.json()
    except httpx.RequestError as exc:
        msg = f"ML Engine is unavailable at {settings.ML_ENGINE_URL}: {exc}"
        await websocket.send_json({"type": "error", "detail": msg})
        await websocket.close(code=1011, reason="ML Engine unavailable")
        return
    except Exception as exc:
        await websocket.send_json({"type": "error", "detail": f"Failed to start tracker: {exc}"})
        await websocket.close(code=1011, reason="Tracker initialization failed")
        return

    await websocket.send_json({"type": "started", "session": session_info})

    try:
        async with httpx.AsyncClient() as ml_client:
            if mode == "webcam":
                latest_frame: Dict[str, Optional[bytes]] = {"bytes": None}
                frame_ready = asyncio.Event()

                async def _webcam_receiver():
                    try:
                        while not stop_event.is_set():
                            raw = await websocket.receive_text()
                            msg = json.loads(raw)
                            mtype = msg.get("type")
                            if mtype == "stop":
                                stop_event.set()
                                frame_ready.set()
                                break
                            elif mtype == "reset":
                                await ml_client.post(
                                    f"{settings.ML_ENGINE_URL}/live/session/{session_id}/reset",
                                    timeout=5.0,
                                )
                            elif mtype == "frame" and msg.get("data"):
                                b64_str = msg["data"].split(",")[-1]
                                latest_frame["bytes"] = base64.b64decode(b64_str)
                                frame_ready.set()
                    except WebSocketDisconnect:
                        stop_event.set()
                        frame_ready.set()

                recv_task = asyncio.create_task(_webcam_receiver())
                try:
                    while not stop_event.is_set():
                        await frame_ready.wait()
                        if stop_event.is_set():
                            break
                        frame_bytes = latest_frame["bytes"]
                        latest_frame["bytes"] = None
                        frame_ready.clear()
                        if not frame_bytes:
                            continue

                        resp = await ml_client.post(
                            f"{settings.ML_ENGINE_URL}/live/session/{session_id}/frame",
                            files={"file": ("frame.jpg", frame_bytes, "image/jpeg")},
                            timeout=30.0,
                        )
                        if resp.status_code == 200:
                            payload = resp.json()
                            await websocket.send_json({"type": "frame", **payload})
                        else:
                            err_msg = resp.json().get("error", resp.text) if resp.content else f"ML Engine error {resp.status_code}"
                            await websocket.send_json({"type": "error", "detail": err_msg})
                            stop_event.set()
                            break
                finally:
                    stop_event.set()
                    recv_task.cancel()

            else:
                # Video file or RTSP/HTTP stream mode with 1-slot latest-frame backpressure
                latest_slot: Dict[str, object] = {"frame": None, "progress": 0.0, "ended": False, "error": None}
                slot_lock = threading.Lock()
                cap_holder: Dict[str, Optional[cv2.VideoCapture]] = {"cap": None}

                def _capture_worker():
                    cap = cv2.VideoCapture(source_target)
                    if mode == "stream":
                        cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 10000)
                        cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, 10000)
                    cap_holder["cap"] = cap

                    if not cap.isOpened():
                        with slot_lock:
                            latest_slot["error"] = f"Could not open {mode} source."
                            latest_slot["ended"] = True
                        return

                    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0) if mode == "video" else 0
                    src_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
                    if src_fps <= 0 or src_fps > 120:
                        src_fps = 25.0
                    frame_idx = 0

                    while not stop_event.is_set():
                        ok, frame = cap.read()
                        if not ok or frame is None:
                            with slot_lock:
                                latest_slot["ended"] = True
                            break
                        frame_idx += 1
                        frame = _resize_max_width(frame, 960)
                        ok_enc, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                        if not ok_enc:
                            continue
                        prog = min(100.0, (frame_idx / total_frames) * 100.0) if total_frames > 0 else 0.0
                        with slot_lock:
                            latest_slot["frame"] = buf.tobytes()
                            latest_slot["progress"] = round(prog, 1)

                        # Pace video file reading gently so frames aren't all skipped at once
                        if mode == "video":
                            time.sleep(max(0.01, min(0.05, 1.0 / src_fps)))

                    cap.release()

                cap_thread = threading.Thread(target=_capture_worker, daemon=True)
                cap_thread.start()

                async def _control_listener():
                    try:
                        while not stop_event.is_set():
                            raw = await websocket.receive_text()
                            msg = json.loads(raw)
                            if msg.get("type") == "stop":
                                stop_event.set()
                                break
                            elif msg.get("type") == "reset":
                                await ml_client.post(
                                    f"{settings.ML_ENGINE_URL}/live/session/{session_id}/reset",
                                    timeout=5.0,
                                )
                    except WebSocketDisconnect:
                        stop_event.set()

                ctrl_task = asyncio.create_task(_control_listener())
                start_ts = time.perf_counter()
                last_metrics = None
                fps_samples: List[float] = []

                try:
                    while not stop_event.is_set():
                        with slot_lock:
                            frame_bytes = latest_slot["frame"]
                            latest_slot["frame"] = None
                            progress = latest_slot["progress"]
                            ended = latest_slot["ended"]
                            cap_err = latest_slot["error"]

                        if cap_err:
                            await websocket.send_json({"type": "error", "detail": str(cap_err)})
                            break

                        if frame_bytes is not None:
                            resp = await ml_client.post(
                                f"{settings.ML_ENGINE_URL}/live/session/{session_id}/frame",
                                files={"file": ("frame.jpg", frame_bytes, "image/jpeg")},
                                timeout=30.0,
                            )
                            if resp.status_code == 200:
                                payload = resp.json()
                                last_metrics = payload.get("metrics")
                                if last_metrics and last_metrics.get("fps"):
                                    fps_samples.append(float(last_metrics["fps"]))
                                await websocket.send_json({
                                    "type": "frame",
                                    "progress": progress,
                                    **payload,
                                })
                            else:
                                err_msg = resp.json().get("error", resp.text) if resp.content else f"ML Engine error {resp.status_code}"
                                await websocket.send_json({"type": "error", "detail": err_msg})
                                stop_event.set()
                                break
                        elif ended:
                            break
                        else:
                            await asyncio.sleep(0.015)

                    if mode == "video" and not stop_event.is_set() and last_metrics:
                        duration = round(time.perf_counter() - start_ts, 2)
                        avg_fps = round(sum(fps_samples) / len(fps_samples), 1) if fps_samples else last_metrics.get("fps", 0.0)
                        await websocket.send_json({
                            "type": "summary",
                            "summary": {
                                "unique_total": last_metrics["unique_total"],
                                "class_counts": last_metrics["unique_class_counts"],
                                "line_crossings": last_metrics["line_crossings"],
                                "duration": duration,
                                "avg_fps": avg_fps,
                            },
                        })
                finally:
                    stop_event.set()
                    ctrl_task.cancel()
                    if cap_holder["cap"] is not None:
                        cap_holder["cap"].release()

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        try:
            await websocket.send_json({"type": "error", "detail": str(exc)})
        except Exception:
            pass
    finally:
        stop_event.set()
        if video_path_to_cleanup and os.path.exists(video_path_to_cleanup):
            try:
                os.remove(video_path_to_cleanup)
            except OSError:
                pass
        try:
            async with httpx.AsyncClient() as client:
                await client.post(
                    f"{settings.ML_ENGINE_URL}/live/session/{session_id}/stop",
                    timeout=5.0,
                )
        except Exception:
            pass
