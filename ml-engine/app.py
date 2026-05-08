# app.py — Flask entry point for the Smart Mobility ML Engine

from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
import traceback

from detector      import analyze_frame
from disruption_feed import get_disruptions

load_dotenv()

app = Flask(__name__)

@app.get("/")
def home():
    return {
        "message": "Smart Mobility ML Backend Running"
    }
# Allow the Next.js dev server (port 3000) and any preview URLs
CORS(app, origins=[
    "http://localhost:3000",
    os.getenv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),
])


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "smart-mobility-ml"})


# ── Traffic Detection ─────────────────────────────────────────────────────────
@app.post("/api/detect")
def detect_traffic():
    """
    Accepts a multipart/form-data POST with an 'image' field.
    Returns vehicle count, congestion score, and annotated image.

    curl -X POST http://localhost:5000/api/detect \
         -F "image=@/path/to/traffic.jpg"
    """
    if "image" not in request.files:
        return jsonify({"error": "No 'image' field in request"}), 400

    image_file  = request.files["image"]
    image_bytes = image_file.read()

    if len(image_bytes) == 0:
        return jsonify({"error": "Empty image file"}), 400

    try:
        result = analyze_frame(image_bytes)
        return jsonify({
            "success": True,
            "data":    result,
        })
    except ValueError as e:
        return jsonify({"error": str(e)}), 422
    except Exception:
        traceback.print_exc()
        return jsonify({"error": "Internal inference error"}), 500


# ── Disruption Feed ───────────────────────────────────────────────────────────
@app.get("/api/disruptions")
def disruptions():
    """
    Query params:
        lat         float  (required)
        lon         float  (required)
        radius_km   float  (default 5.0)
        max_results int    (default 10, max 20)
        keywords    str    comma-separated, e.g. "accident,delay"

    curl "http://localhost:5000/api/disruptions?lat=12.9716&lon=77.5946"
    """
    try:
        lat = float(request.args.get("lat", ""))
        lon = float(request.args.get("lon", ""))
    except (TypeError, ValueError):
        return jsonify({"error": "'lat' and 'lon' query params are required (float)"}), 400

    radius_km   = float(request.args.get("radius_km",   5.0))
    max_results = int(request.args.get("max_results",   10))
    kw_param    = request.args.get("keywords", "")
    keywords    = [k.strip() for k in kw_param.split(",") if k.strip()] or None

    result = get_disruptions(lat, lon, radius_km, max_results, keywords)
    return jsonify({"success": True, "data": result})


# ── Combined snapshot (used by Next.js poller) ───────────────────────────────
@app.get("/api/snapshot")
def snapshot():
    """
    Lightweight combined endpoint — returns the latest disruption summary
    without needing an image upload. Designed for dashboard polling.
    """
    try:
        lat = float(request.args.get("lat", 12.9716))
        lon = float(request.args.get("lon", 77.5946))
    except ValueError:
        return jsonify({"error": "Invalid lat/lon"}), 400

    disruption_data = get_disruptions(lat, lon, max_results=5)

    return jsonify({
        "success": True,
        "data": {
            "location":    {"lat": lat, "lon": lon},
            "disruptions": disruption_data,
        }
    })


if __name__ == "__main__":
    port  = int(os.getenv("ML_PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "true").lower() == "true"
    print(f"🚀  ML Engine running on http://localhost:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug)