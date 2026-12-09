import io
import os
import sys
from unittest.mock import MagicMock, patch

import numpy as np
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ML_DIR = os.path.join(ROOT_DIR, "ml-engine")
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")

if ML_DIR not in sys.path:
    sys.path.insert(0, ML_DIR)
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

for _mod in ("cv2", "ultralytics", "torch"):
    if _mod not in sys.modules:
        try:
            __import__(_mod)
        except ImportError:
            sys.modules[_mod] = MagicMock()

from routes.detection import validate_stream_url  # noqa: E402


def test_validate_stream_url_accepts_rtsp_and_http():
    assert validate_stream_url("rtsp://192.168.1.10:554/stream") == "rtsp://192.168.1.10:554/stream"
    assert validate_stream_url("https://example.com/live.m3u8") == "https://example.com/live.m3u8"


def test_validate_stream_url_rejects_invalid_schemes():
    with pytest.raises(ValueError):
        validate_stream_url("file:///etc/passwd")
    with pytest.raises(ValueError):
        validate_stream_url("not-a-url")


@pytest.fixture
def fastapi_client():
    with patch("database.connection.Base.metadata.create_all"):
        from app import app
        from database.connection import get_db
        from middleware.auth import get_current_user

        app.dependency_overrides[get_current_user] = lambda: MagicMock(id=1, email="test@test.io")
        app.dependency_overrides[get_db] = lambda: MagicMock()
        with TestClient(app) as client:
            yield client
        app.dependency_overrides.clear()


def test_video_upload_rejects_unsupported_extension(fastapi_client):
    resp = fastapi_client.post(
        "/api/detection/video",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert resp.status_code == 422


def test_video_upload_rejects_empty_file(fastapi_client):
    resp = fastapi_client.post(
        "/api/detection/video",
        files={"file": ("clip.mp4", b"", "video/mp4")},
    )
    assert resp.status_code == 422


def test_live_websocket_rejects_unauthenticated(fastapi_client):
    with pytest.raises(Exception):
        with fastapi_client.websocket_connect("/api/detection/live"):
            pass


def test_live_tracker_session_counts_and_line_crossing():
    # Mock YOLO result with two tracked vehicles crossing line_y=60 (100px frame * 0.6)
    class FakeTensor:
        def __init__(self, data):
            self._data = data

        def int(self):
            return self

        def tolist(self):
            return self._data

        def item(self):
            return self._data[0] if isinstance(self._data, list) else self._data

    class FakeBox:
        def __init__(self, cls_id, conf, xyxy):
            self.cls = [FakeTensor([cls_id])]
            self.conf = [FakeTensor([conf])]
            self.xyxy = [FakeTensor(xyxy)]

    class FakeBoxes:
        def __init__(self, items, ids):
            self._items = items
            self.id = FakeTensor(ids)

        def __len__(self):
            return len(self._items)

        def __iter__(self):
            return iter(self._items)

    class FakeResult:
        def __init__(self, boxes):
            self.boxes = boxes

    # Frame 1: track 1 (car) above line (cy=40), track 2 (bike) below line (cy=80)
    res1 = FakeResult(FakeBoxes([FakeBox(2, 0.9, [10, 30, 30, 50]), FakeBox(3, 0.8, [50, 70, 70, 90])], [1, 2]))
    # Frame 2: track 1 moves below line (cy=70 -> "in"), track 2 moves above line (cy=40 -> "out")
    res2 = FakeResult(FakeBoxes([FakeBox(2, 0.9, [10, 60, 30, 80]), FakeBox(3, 0.8, [50, 30, 70, 50])], [1, 2]))

    with patch("live_tracker.YOLO") as mock_yolo_cls, patch("live_tracker.cv2") as mock_cv2:
        mock_model = mock_yolo_cls.return_value
        mock_model.track.side_effect = [[res1], [res2]]
        mock_cv2.getTextSize.return_value = ((60, 12), 4)
        mock_cv2.imencode.return_value = (True, np.frombuffer(b"fakejpg", dtype=np.uint8))

        from live_tracker import LiveTrackerSession

        session = LiveTrackerSession("s1", frame_skip=1, line_position=0.6)
        frame = np.zeros((100, 100, 3), dtype=np.uint8)

        out1 = session.process_frame(frame)
        assert out1["metrics"]["current_in_frame"] == 2
        assert out1["metrics"]["unique_total"] == 2
        assert out1["metrics"]["line_crossings"] == {"in": 0, "out": 0, "total": 0}

        out2 = session.process_frame(frame)
        assert out2["metrics"]["current_in_frame"] == 2
        assert out2["metrics"]["unique_total"] == 2
        assert out2["metrics"]["line_crossings"] == {"in": 1, "out": 1, "total": 2}
        assert sum(out2["metrics"]["current_class_counts"].values()) == out2["metrics"]["current_in_frame"]
        assert sum(out2["metrics"]["unique_class_counts"].values()) == out2["metrics"]["unique_total"]

        session.reset_counters()
        assert all(len(s) == 0 for s in session.seen_ids_by_class.values())
