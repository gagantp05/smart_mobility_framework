from flask import Flask, request, jsonify
import os
from detect import VehicleDetector
import time

app = Flask(__name__)

# Initialize YOLOv8 detector
detector = VehicleDetector()

UPLOAD_FOLDER = 'temp_uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

@app.route('/detect', methods=['POST'])
def detect_vehicles():
    if 'file' not in request.files:
        return jsonify({"error": "No file part"}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
        
    if file:
        filepath = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(filepath)
        
        start_time = time.time()
        
        # Run detection
        try:
            results = detector.process_image(filepath)
            
            # Add processing time
            processing_time = int((time.time() - start_time) * 1000)
            results["processing_time_ms"] = processing_time
            
            # Clean up the file if needed, but since backend needs it, we keep it or backend passes path
            # Here we assume ML engine just processes it.
            # In a real setup with separate containers, we'd return bounding box coordinates.
            # For simplicity, we just return the counts.
            
            # Clean up temp file
            os.remove(filepath)
            
            return jsonify(results)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8001)
