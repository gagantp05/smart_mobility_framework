import os
import sys
from typing import Optional

try:
    from flask import Flask, jsonify, request
    from werkzeug.utils import secure_filename
    from detect import VehicleDetector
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


if __name__ == "__main__":
    host = os.getenv("ML_SERVER_HOST", "0.0.0.0")
    port = int(os.getenv("ML_SERVER_PORT", "8001"))
    print(f"Model loaded: {detector.model_name}, ready on port {port}", flush=True)
    app.run(host=host, port=port)
