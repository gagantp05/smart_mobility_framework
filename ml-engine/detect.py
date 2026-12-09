import base64
import os
import time
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from ultralytics import YOLO

# COCO vehicle class IDs -> UI label mapping
# Ignore all other classes (including 0: person)
COCO_VEHICLE_MAP: Dict[int, str] = {
    1: "bike",   # bicycle
    2: "car",    # car
    3: "bike",   # motorcycle
    5: "bus",    # bus
    7: "truck",  # truck
}
VEHICLE_CLASS_IDS: List[int] = list(COCO_VEHICLE_MAP.keys())

# BGR colors for OpenCV annotation per UI label
CLASS_COLORS: Dict[str, Tuple[int, int, int]] = {
    "car":   (212, 182, 6),    # cyan-ish
    "bike":  (129, 185, 16),   # green
    "bus":   (11, 158, 245),   # amber
    "truck": (68, 68, 239),    # red
}


def compute_iou(box_a: List[float], box_b: List[float]) -> float:
    """Compute IoU between two [x1, y1, x2, y2] boxes."""
    x1 = max(box_a[0], box_b[0])
    y1 = max(box_a[1], box_b[1])
    x2 = min(box_a[2], box_b[2])
    y2 = min(box_a[3], box_b[3])

    inter_w = max(0.0, x2 - x1)
    inter_h = max(0.0, y2 - y1)
    inter_area = inter_w * inter_h
    if inter_area <= 0:
        return 0.0

    area_a = max(0.0, box_a[2] - box_a[0]) * max(0.0, box_a[3] - box_a[1])
    area_b = max(0.0, box_b[2] - box_b[0]) * max(0.0, box_b[3] - box_b[1])
    union = area_a + area_b - inter_area
    return inter_area / union if union > 0 else 0.0


def merge_detections_nms(
    detections: List[Dict[str, Any]],
    iou_threshold: float = 0.5,
    max_det: int = 300,
) -> List[Dict[str, Any]]:
    """
    Merge overlapping detections (e.g., from tiled + full-image passes) using
    class-aware Non-Maximum Suppression so border vehicles are not double counted.
    """
    if not detections:
        return []

    sorted_dets = sorted(detections, key=lambda d: d["confidence"], reverse=True)
    kept: List[Dict[str, Any]] = []

    for cand in sorted_dets:
        is_duplicate = False
        for prev in kept:
            if cand["class"] == prev["class"]:
                if compute_iou(cand["bbox"], prev["bbox"]) > iou_threshold:
                    is_duplicate = True
                    break
        if not is_duplicate:
            kept.append(cand)
            if len(kept) >= max_det:
                break

    return kept


def build_counts(final_detections: List[Dict[str, Any]]) -> Tuple[int, Dict[str, int], float]:
    """
    Single source of truth for vehicle counts and average confidence.
    total_vehicles is always len(final_detections) == sum(class_counts.values()).
    """
    class_counts: Dict[str, int] = {"car": 0, "bike": 0, "bus": 0, "truck": 0}
    conf_sum = 0.0

    for det in final_detections:
        cls_label = det["class"]
        if cls_label not in class_counts:
            raise ValueError(f"Unexpected vehicle class: {cls_label}")
        class_counts[cls_label] += 1
        conf_sum += float(det["confidence"])

    total_vehicles = len(final_detections)
    avg_confidence = round(conf_sum / total_vehicles, 4) if total_vehicles > 0 else 0.0
    assert total_vehicles == sum(class_counts.values())
    return total_vehicles, class_counts, avg_confidence


def generate_tile_coords(
    img_w: int,
    img_h: int,
    tile_size: int = 640,
    overlap_ratio: float = 0.2,
) -> List[Tuple[int, int, int, int]]:
    """Generate overlapping (x1, y1, x2, y2) tile windows covering the image."""
    if img_w <= tile_size and img_h <= tile_size:
        return [(0, 0, img_w, img_h)]

    stride = max(1, int(tile_size * (1.0 - overlap_ratio)))
    xs = list(range(0, max(1, img_w - tile_size + 1), stride))
    if not xs or xs[-1] + tile_size < img_w:
        xs.append(max(0, img_w - tile_size))

    ys = list(range(0, max(1, img_h - tile_size + 1), stride))
    if not ys or ys[-1] + tile_size < img_h:
        ys.append(max(0, img_h - tile_size))

    tiles: List[Tuple[int, int, int, int]] = []
    for y1 in ys:
        for x1 in xs:
            x2 = min(img_w, x1 + tile_size)
            y2 = min(img_h, y1 + tile_size)
            tiles.append((x1, y1, x2, y2))
    return tiles


def annotate_image(image: np.ndarray, detections: List[Dict[str, Any]]) -> str:
    """Draw bounding boxes and labels on image, return base64-encoded JPEG string."""
    canvas = image.copy()
    for det in detections:
        x1, y1, x2, y2 = [int(round(v)) for v in det["bbox"]]
        label = det["class"]
        conf = det["confidence"]
        color = CLASS_COLORS.get(label, (255, 255, 255))

        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2)
        text = f"{label.capitalize()} {conf:.2f}"
        (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        ty1 = max(0, y1 - th - 6)
        cv2.rectangle(canvas, (x1, ty1), (x1 + tw + 6, ty1 + th + 6), color, -1)
        cv2.putText(
            canvas,
            text,
            (x1 + 3, ty1 + th + 3),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (15, 23, 42),
            1,
            cv2.LINE_AA,
        )

    ok, buf = cv2.imencode(".jpg", canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    if not ok:
        raise RuntimeError("Failed to encode annotated image as JPEG")
    return base64.b64encode(buf.tobytes()).decode("utf-8")


class VehicleDetector:
    def __init__(
        self,
        model_path: Optional[str] = None,
        imgsz: Optional[int] = None,
        conf: Optional[float] = None,
        iou: Optional[float] = None,
        max_det: Optional[int] = None,
        agnostic_nms: Optional[bool] = None,
    ):
        self.model_name = model_path or os.getenv("YOLO_MODEL", "yolov8m.pt")
        self.imgsz = imgsz if imgsz is not None else int(os.getenv("YOLO_IMGSZ", "1280"))
        self.conf = conf if conf is not None else float(os.getenv("YOLO_CONF", "0.25"))
        self.iou = iou if iou is not None else float(os.getenv("YOLO_IOU", "0.5"))
        self.max_det = max_det if max_det is not None else int(os.getenv("YOLO_MAX_DET", "300"))
        self.agnostic_nms = (
            agnostic_nms
            if agnostic_nms is not None
            else os.getenv("YOLO_AGNOSTIC_NMS", "false").lower() == "true"
        )

        # Downloads weights on first run and caches them locally
        self.model = YOLO(self.model_name)

    def _run_yolo(self, img: np.ndarray, imgsz: int) -> List[Dict[str, Any]]:
        results = self.model.predict(
            source=img,
            classes=VEHICLE_CLASS_IDS,
            conf=self.conf,
            iou=self.iou,
            imgsz=imgsz,
            max_det=self.max_det,
            agnostic_nms=self.agnostic_nms,
            verbose=False,
        )
        dets: List[Dict[str, Any]] = []
        for r in results:
            if r.boxes is None:
                continue
            for box in r.boxes:
                cls_id = int(box.cls[0].item())
                if cls_id not in COCO_VEHICLE_MAP:
                    continue
                x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                dets.append({
                    "class": COCO_VEHICLE_MAP[cls_id],
                    "confidence": round(float(box.conf[0].item()), 4),
                    "bbox": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                })
        return dets

    def process_image(
        self,
        image_path: str,
        high_accuracy: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """
        Run vehicle detection on image_path.
        If high_accuracy is None, tiled inference is enabled automatically when width > 1000px.
        """
        image = cv2.imread(image_path)
        if image is None:
            raise ValueError(f"Could not decode image: {image_path}")

        img_h, img_w = image.shape[:2]
        use_tiling = high_accuracy if high_accuracy is not None else (img_w > 1000)

        t0 = time.perf_counter()

        # Full-frame pass at configured imgsz
        all_detections = self._run_yolo(image, imgsz=self.imgsz)

        # Optional overlapping 640x640 (20% overlap) tiled pass for small/distant vehicles
        if use_tiling:
            for x1, y1, x2, y2 in generate_tile_coords(img_w, img_h, tile_size=640, overlap_ratio=0.2):
                tile = image[y1:y2, x1:x2]
                tile_dets = self._run_yolo(tile, imgsz=640)
                for d in tile_dets:
                    bx1, by1, bx2, by2 = d["bbox"]
                    all_detections.append({
                        "class": d["class"],
                        "confidence": d["confidence"],
                        "bbox": [
                            round(bx1 + x1, 1),
                            round(by1 + y1, 1),
                            round(bx2 + x1, 1),
                            round(by2 + y1, 1),
                        ],
                    })

        final_detections = merge_detections_nms(
            all_detections,
            iou_threshold=self.iou,
            max_det=self.max_det,
        )

        total_vehicles, class_counts, avg_confidence = build_counts(final_detections)
        annotated_b64 = annotate_image(image, final_detections)
        inference_time_ms = int(round((time.perf_counter() - t0) * 1000))

        return {
            "total_vehicles": total_vehicles,
            "class_counts": class_counts,
            "avg_confidence": avg_confidence,
            "inference_time_ms": inference_time_ms,
            "model_name": self.model_name,
            "imgsz": self.imgsz,
            "annotated_image": annotated_b64,
            "detections": final_detections,
        }


if __name__ == "__main__":
    detector = VehicleDetector()
    print(f"Model {detector.model_name} loaded (imgsz={detector.imgsz}, conf={detector.conf}).")
