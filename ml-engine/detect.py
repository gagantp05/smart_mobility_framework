from ultralytics import YOLO
import cv2

class VehicleDetector:
    def __init__(self, model_path='yolov8n.pt'):
        # Automatically downloads yolov8n.pt if not found
        self.model = YOLO(model_path)
        # COCO dataset class IDs for vehicles
        self.vehicle_classes = [2, 3, 5, 7] # 2: car, 3: motorcycle, 5: bus, 7: truck
        
        # Mapping class ID to string name
        self.class_names = {
            2: "car",
            3: "motorcycle",
            5: "bus",
            7: "truck"
        }

    def process_image(self, image_path):
        """
        Process an image and return vehicle counts and average confidence.
        """
        # Run inference
        results = self.model(image_path, classes=self.vehicle_classes, conf=0.45)
        
        vehicle_count = 0
        vehicle_types = {"car": 0, "motorcycle": 0, "bus": 0, "truck": 0}
        total_confidence = 0.0
        
        for r in results:
            boxes = r.boxes
            for box in boxes:
                vehicle_count += 1
                cls_id = int(box.cls[0].item())
                conf = box.conf[0].item()
                
                class_name = self.class_names.get(cls_id, "unknown")
                if class_name in vehicle_types:
                    vehicle_types[class_name] += 1
                    
                total_confidence += conf
                
        avg_confidence = total_confidence / vehicle_count if vehicle_count > 0 else 0.0
        
        return {
            "vehicle_count": vehicle_count,
            "vehicle_types": vehicle_types,
            "confidence": avg_confidence
        }

# For standalone testing
if __name__ == "__main__":
    detector = VehicleDetector()
    print("Model loaded successfully.")
