import io
import os
import sys
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ML_DIR = os.path.join(ROOT_DIR, "ml-engine")
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")

if ML_DIR not in sys.path:
    sys.path.insert(0, ML_DIR)
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Allow running unit tests from backend/venv where cv2/ultralytics aren't installed
for _mod in ("cv2", "ultralytics"):
    if _mod not in sys.modules:
        try:
            __import__(_mod)
        except ImportError:
            sys.modules[_mod] = MagicMock()

from detect import COCO_VEHICLE_MAP, build_counts, merge_detections_nms  # noqa: E402
from schemas import DetectionResponse  # noqa: E402


# ── 1. Counting consistency & class filtering ─────────────────────────────────

def test_total_equals_sum_of_class_counts():
    detections = [
        {"class": "car", "confidence": 0.91, "bbox": [10, 10, 50, 50]},
        {"class": "car", "confidence": 0.85, "bbox": [60, 10, 100, 50]},
        {"class": "bike", "confidence": 0.72, "bbox": [110, 10, 140, 50]},
        {"class": "bus", "confidence": 0.88, "bbox": [150, 10, 220, 80]},
        {"class": "truck", "confidence": 0.79, "bbox": [230, 10, 300, 90]},
    ]
    total, counts, avg_conf = build_counts(detections)
    assert total == 5
    assert total == sum(counts.values())
    assert counts == {"car": 2, "bike": 1, "bus": 1, "truck": 1}
    assert 0.0 < avg_conf <= 1.0


def test_detection_response_validator_rejects_mismatch():
    with pytest.raises(ValueError):
        DetectionResponse(
            total_vehicles=6,
            class_counts={"car": 8, "bike": 4, "bus": 1, "truck": 2},
            avg_confidence=0.85,
            inference_time_ms=120,
            model_name="yolov8m.pt",
            imgsz=1280,
            annotated_image="",
            detections=[],
        )


def test_non_vehicle_classes_ignored():
    # COCO 0 = person, 16 = dog, 9 = traffic light; only 1,2,3,5,7 are vehicles
    assert 0 not in COCO_VEHICLE_MAP
    assert 9 not in COCO_VEHICLE_MAP
    assert set(COCO_VEHICLE_MAP.keys()) == {1, 2, 3, 5, 7}
    assert COCO_VEHICLE_MAP[1] == "bike"
    assert COCO_VEHICLE_MAP[3] == "bike"
    assert COCO_VEHICLE_MAP[2] == "car"
    assert COCO_VEHICLE_MAP[5] == "bus"
    assert COCO_VEHICLE_MAP[7] == "truck"


# ── 2. Tile merging / NMS deduplication ───────────────────────────────────────

def test_tile_merging_does_not_double_count():
    # Two overlapping detections of the same car across a tile border
    detections = [
        {"class": "car", "confidence": 0.89, "bbox": [620.0, 100.0, 700.0, 180.0]},
        {"class": "car", "confidence": 0.81, "bbox": [624.0, 102.0, 698.0, 178.0]},
        # Distinct nearby car (no overlap)
        {"class": "car", "confidence": 0.84, "bbox": [720.0, 100.0, 790.0, 180.0]},
    ]
    merged = merge_detections_nms(detections, iou_threshold=0.5, max_det=300)
    assert len(merged) == 2
    assert merged[0]["confidence"] == 0.89


# ── 3. API error paths ────────────────────────────────────────────────────────

@pytest.fixture
def fastapi_client():
    # Mock DB Base.metadata.create_all and get_db so tests run without a live Postgres connection
    with patch("database.connection.Base.metadata.create_all"):
        from app import app
        from database.connection import get_db
        from middleware.auth import get_current_user

        app.dependency_overrides[get_current_user] = lambda: MagicMock(id=1, email="test@test.io")
        app.dependency_overrides[get_db] = lambda: MagicMock()
        with TestClient(app) as client:
            yield client
        app.dependency_overrides.clear()


def test_process_rejects_unsupported_file_type(fastapi_client):
    resp = fastapi_client.post(
        "/api/detection/process",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert resp.status_code == 422


def test_process_rejects_empty_file(fastapi_client):
    resp = fastapi_client.post(
        "/api/detection/process",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert resp.status_code == 422


def test_process_returns_503_when_ml_engine_down(fastapi_client):
    with patch("routes.detection.httpx.AsyncClient") as mock_client_cls:
        mock_client = mock_client_cls.return_value.__aenter__.return_value
        mock_client.post.side_effect = httpx.ConnectError("Connection refused")

        resp = fastapi_client.post(
            "/api/detection/process",
            files={"file": ("road.jpg", io.BytesIO(b"fakejpegdata").read(), "image/jpeg")},
        )
        assert resp.status_code == 503


def test_health_returns_503_when_ml_engine_down(fastapi_client):
    with patch("routes.detection.httpx.AsyncClient") as mock_client_cls:
        mock_client = mock_client_cls.return_value.__aenter__.return_value
        mock_client.get.side_effect = httpx.ConnectError("Connection refused")

        resp = fastapi_client.get("/api/detection/health")
        assert resp.status_code == 503
