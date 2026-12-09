import os
import sys
from typing import Optional

try:
    import cv2
    import numpy as np
    from flask import Flask, jsonify, request
    from werkzeug.utils import secure_filename
    from detect import VehicleDetector
    from live_tracker import LiveTrackerManager
    from schemas import DetectionResponse
except ImportError as exc:
    print(
        f"[ML Engine Error] Missing dependency: {exc}. "
        "Install dependencies with: pip install -r ml-engine/requirements.txt",
        file=sys.stderr,
        flush=True,
    )
    sys.exit(1)

app = Flask(__name__)

try:
    detector = VehicleDetector()
    live_manager = LiveTrackerManager()
except Exception as exc:
    model_name = os.getenv("YOLO_MODEL", "yolov8m.pt")
    print(
        f"[ML Engine Error] Failed to load model weights '{model_name}': {exc}",
        file=sys.stderr,
        flush=True,
    )
    sys.exit(1)

UPLOAD_FOLDER = "temp_uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def _parse_bool(val: Optional[str]) -> Optional[bool]:
    if val is None or val == "":
        return None
    low = val.strip().lower()
    if low in ("true", "1", "yes"):
        return True
    if low in ("false", "0", "no"):
        return False
    return None


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "model_name": detector.model_name,
        "imgsz": detector.imgsz,
        "conf": detector.conf,
        "iou": detector.iou,
        "max_det": detector.max_det,
        "live_model": live_manager.default_model,
        "live_device": live_manager.device,
    })


@app.route("/detect", methods=["POST"])
def detect_vehicles():
    if "file" not in request.files:
        return jsonify({"error": "No file part"}), 400

    file = request.files["file"]
    if not file or file.filename == "":
        return jsonify({"error": "No selected file"}), 400

    filename = secure_filename(file.filename) or "upload.jpg"
    filepath = os.path.join(UPLOAD_FOLDER, filename)
    file.save(filepath)

    high_acc_raw = request.form.get("high_accuracy") or request.args.get("high_accuracy")
    high_accuracy = _parse_bool(high_acc_raw)

    try:
        raw_result = detector.process_image(filepath, high_accuracy=high_accuracy)
        validated = DetectionResponse.model_validate(raw_result)
        return jsonify(validated.model_dump(by_alias=True))
    except ValueError as e:
        return jsonify({"error": str(e)}), 422
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if os.path.exists(filepath):
            os.remove(filepath)


@app.route("/live/session/start", methods=["POST"])
def live_session_start():
    data = request.get_json(silent=True) or {}
    session_id = data.get("session_id")
    if not session_id:
        return jsonify({"error": "session_id is required"}), 400
    tracker = data.get("tracker")
    line_position = float(data.get("line_position", 0.6))
    try:
        session = live_manager.start_session(
            session_id=session_id,
            tracker=tracker,
            line_position=line_position,
        )
        return jsonify({
            "session_id": session.session_id,
            "model_name": session.model_name,
            "device": session.device,
            "tracker": session.tracker,
            "frame_skip": session.frame_skip,
        })
    except Exception as exc:
        return jsonify({"error": f"Failed to start live tracker: {exc}"}), 500


@app.route("/live/session/<session_id>/frame", methods=["POST"])
def live_session_frame(session_id: str):
    session = live_manager.get_session(session_id)
    if session is None:
        return jsonify({"error": f"Unknown session: {session_id}"}), 404

    if "file" in request.files:
        raw = request.files["file"].read()
    else:
        raw = request.get_data()

    if not raw:
        return jsonify({"error": "Empty frame payload"}), 422

    arr = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        return jsonify({"error": "Could not decode JPEG frame"}), 422

    try:
        result = session.process_frame(frame)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/live/session/<session_id>/reset", methods=["POST"])
def live_session_reset(session_id: str):
    session = live_manager.get_session(session_id)
    if session is None:
        return jsonify({"error": f"Unknown session: {session_id}"}), 404
    session.reset_counters()
    return jsonify({"status": "reset", "session_id": session_id})


@app.route("/live/session/<session_id>/stop", methods=["POST"])
def live_session_stop(session_id: str):
    stopped = live_manager.stop_session(session_id)
    return jsonify({"status": "stopped" if stopped else "not_found", "session_id": session_id})


if __name__ == "__main__":
    host = os.getenv("ML_SERVER_HOST", "0.0.0.0")
    port = int(os.getenv("ML_SERVER_PORT", "8001"))
    print(f"Model loaded: {detector.model_name}, ready on port {port}", flush=True)
    print(
        f"Live tracker ready: model={live_manager.default_model}, device={live_manager.device}",
        flush=True,
    )
    app.run(host=host, port=port, threaded=True)
