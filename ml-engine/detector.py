# detector.py — YOLOv8 Vehicle Detection & Congestion Scoring Engine

import cv2
import numpy as np
from ultralytics import YOLO
from PIL import Image
import io
import base64
from pathlib import Path

# COCO class IDs that correspond to vehicles
VEHICLE_CLASSES = {
    2: "car",
    3: "motorcycle",
    5: "bus",
    7: "truck",
}

# Thresholds for congestion scoring (tune based on camera FOV)
CONGESTION_THRESHOLDS = {
    "low":      (0, 5),
    "moderate": (6, 15),
    "high":     (16, 30),
    "critical": (31, float("inf")),
}

CONGESTION_SCORE_MAP = {
    "low":      1,
    "moderate": 2,
    "high":     3,
    "critical": 4,
}

# Model loads once at import time — singleton pattern for performance
MODEL_PATH = Path(__file__).parent / "models" / "yolov8n.pt"
MODEL_PATH.parent.mkdir(exist_ok=True)

print("⚙️  Loading YOLOv8n model (downloads on first run ~6MB)...")
model = YOLO(str(MODEL_PATH))   # ultralytics auto-downloads if missing
print("✅  Model ready.")


def _classify_congestion(vehicle_count: int) -> tuple[str, int]:
    """Map raw vehicle count → congestion label + numeric score (1–4)."""
    for label, (low, high) in CONGESTION_THRESHOLDS.items():
        if low <= vehicle_count <= high:
            return label, CONGESTION_SCORE_MAP[label]
    return "critical", 4


def analyze_frame(image_bytes: bytes) -> dict:
    """
    Run YOLOv8 inference on raw image bytes.

    Returns:
        {
            "vehicle_count": int,
            "congestion_label": str,   # "low" | "moderate" | "high" | "critical"
            "congestion_score": int,   # 1 – 4
            "detections": [...],       # individual bounding boxes
            "annotated_image": str,    # base64 PNG with drawn boxes
        }
    """
    # Decode bytes → numpy array (BGR for OpenCV)
    np_arr = np.frombuffer(image_bytes, np.uint8)
    frame  = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)

    if frame is None:
        raise ValueError("Could not decode image. Ensure the payload is a valid JPEG/PNG.")

    # Run inference (conf=0.4 balances precision/recall on traffic scenes)
    results = model(frame, conf=0.4, verbose=False)[0]

    detections   = []
    vehicle_count = 0

    for box in results.boxes:
        cls_id = int(box.cls[0])
        if cls_id not in VEHICLE_CLASSES:
            continue  # skip pedestrians, bicycles, etc.

        vehicle_count += 1
        x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
        conf = round(float(box.conf[0]), 3)

        detections.append({
            "class":      VEHICLE_CLASSES[cls_id],
            "confidence": conf,
            "bbox":       [x1, y1, x2, y2],
        })

        # Draw bounding box + label on frame
        color = (0, 255, 0)  # green; swap to red for high congestion later
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        cv2.putText(
            frame, f"{VEHICLE_CLASSES[cls_id]} {conf}",
            (x1, y1 - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1
        )

    congestion_label, congestion_score = _classify_congestion(vehicle_count)

    # Overlay congestion badge
    badge_color = {1: (0,200,0), 2: (0,165,255), 3: (0,100,255), 4: (0,0,220)}[congestion_score]
    cv2.putText(
        frame,
        f"Congestion: {congestion_label.upper()} ({vehicle_count} vehicles)",
        (12, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.9, badge_color, 2
    )

    # Encode annotated frame back to base64 PNG
    _, buffer       = cv2.imencode(".png", frame)
    annotated_b64   = base64.b64encode(buffer).decode("utf-8")

    return {
        "vehicle_count":    vehicle_count,
        "congestion_label": congestion_label,
        "congestion_score": congestion_score
    }