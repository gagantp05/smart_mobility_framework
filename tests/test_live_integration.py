import os
import sys
import cv2
import pytest

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ML_DIR = os.path.join(ROOT_DIR, "ml-engine")
SAMPLE_VIDEO = os.path.join(ROOT_DIR, "tests", "fixtures", "sample_traffic.mp4")

if ML_DIR not in sys.path:
    sys.path.insert(0, ML_DIR)


def test_live_pipeline_on_sample_video():
    pytest.importorskip("ultralytics")
    pytest.importorskip("lap")
    assert os.path.exists(SAMPLE_VIDEO), f"Missing sample video at {SAMPLE_VIDEO}"

    from live_tracker import LiveTrackerSession

    model_path = os.path.join(ML_DIR, "yolov8n.pt")
    if not os.path.exists(model_path):
        model_path = "yolov8n.pt"

    session = LiveTrackerSession("pytest-live", model_name=model_path, imgsz=960, conf=0.25, frame_skip=1)
    cap = cv2.VideoCapture(SAMPLE_VIDEO)
    assert cap.isOpened()

    last_metrics = None
    frames_processed = 0
    try:
        while frames_processed < 5:
            ok, frame = cap.read()
            if not ok:
                break
            out = session.process_frame(frame)
            last_metrics = out["metrics"]
            assert out["annotated_frame"]
            assert last_metrics["inference_time_ms"] > 0
            assert last_metrics["current_in_frame"] == sum(last_metrics["current_class_counts"].values())
            assert last_metrics["unique_total"] == sum(last_metrics["unique_class_counts"].values())
            frames_processed += 1
    finally:
        cap.release()

    assert frames_processed > 0
    assert last_metrics is not None
    assert last_metrics["unique_total"] > 0
