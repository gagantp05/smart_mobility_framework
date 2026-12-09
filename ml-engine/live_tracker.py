import base64
import os
import threading
import time
from typing import Any, Dict, List, Optional, Set, Tuple

import cv2
import numpy as np
import torch
from ultralytics import YOLO

from detect import CLASS_COLORS, COCO_VEHICLE_MAP, VEHICLE_CLASS_IDS


def detect_device() -> str:
    """Auto-detect CUDA GPU if available, otherwise CPU."""
    return "cuda" if torch.cuda.is_available() else "cpu"


def _normalize_tracker(tracker: Optional[str]) -> str:
    val = (tracker or os.getenv("LIVE_TRACKER", "bytetrack.yaml")).strip().lower()
    if val in ("bytetrack", "bytetrack.yaml"):
        return "bytetrack.yaml"
    if val in ("botsort", "botsort.yaml"):
        return "botsort.yaml"
    return "bytetrack.yaml"


class LiveTrackerSession:
    """
    Per-stream stateful YOLOv8 + ByteTrack/BoTSORT tracking session.
    Each session owns its own YOLO model instance so tracker state (`persist=True`)
    never leaks across concurrent streams.
    """

    def __init__(
        self,
        session_id: str,
        model_name: Optional[str] = None,
        imgsz: Optional[int] = None,
        conf: Optional[float] = None,
        iou: Optional[float] = None,
        tracker: Optional[str] = None,
        frame_skip: Optional[int] = None,
        line_position: float = 0.6,
    ):
        self.session_id = session_id
        self.device = detect_device()
        self.model_name = model_name or os.getenv("LIVE_YOLO_MODEL", "yolov8n.pt")
        self.imgsz = imgsz if imgsz is not None else int(os.getenv("LIVE_IMGSZ", "960"))
        self.conf = conf if conf is not None else float(os.getenv("LIVE_CONF", "0.25"))
        self.iou = iou if iou is not None else float(os.getenv("LIVE_IOU", "0.5"))
        self.tracker = _normalize_tracker(tracker)

        default_skip = 1 if self.device == "cuda" else 2
        self.frame_skip = (
            frame_skip
            if frame_skip is not None
            else int(os.getenv("LIVE_FRAME_SKIP", str(default_skip)))
        )
        self.frame_skip = max(1, self.frame_skip)
        self.line_position = max(0.05, min(0.95, float(line_position)))

        self.model = YOLO(self.model_name)
        self._lock = threading.Lock()

        # Session counters & state
        self.frame_index = 0
        self.seen_ids_by_class: Dict[str, Set[int]] = {
            "car": set(),
            "bike": set(),
            "bus": set(),
            "truck": set(),
        }
        self.track_last_center_y: Dict[int, float] = {}
        self.crossed_in_ids: Set[int] = set()
        self.crossed_out_ids: Set[int] = set()
        self.last_detections: List[Dict[str, Any]] = []
        self.last_inference_ms: int = 0
        self.fps_ema: float = 0.0
        self.last_frame_ts: Optional[float] = None

    def reset_counters(self) -> None:
        with self._lock:
            for s in self.seen_ids_by_class.values():
                s.clear()
            self.track_last_center_y.clear()
            self.crossed_in_ids.clear()
            self.crossed_out_ids.clear()

    def process_frame(self, frame: np.ndarray) -> Dict[str, Any]:
        with self._lock:
            t0 = time.perf_counter()
            self.frame_index += 1
            img_h, img_w = frame.shape[:2]
            line_y = int(round(img_h * self.line_position))

            should_infer = (self.frame_index == 1) or ((self.frame_index - 1) % self.frame_skip == 0)

            if should_infer:
                results = self.model.track(
                    source=frame,
                    classes=VEHICLE_CLASS_IDS,
                    conf=self.conf,
                    iou=self.iou,
                    imgsz=self.imgsz,
                    device=self.device,
                    persist=True,
                    tracker=self.tracker,
                    verbose=False,
                )
                detections: List[Dict[str, Any]] = []
                raw_count = 0
                filtered_count = 0
                tracked_count = 0
                for r in results:
                    if r.boxes is None:
                        continue
                    raw_count += len(r.boxes)
                    ids = (
                        r.boxes.id.int().tolist()
                        if r.boxes.id is not None
                        else [None] * len(r.boxes)
                    )
                    for box, track_id in zip(r.boxes, ids):
                        cls_id = int(box.cls[0].item())
                        if cls_id not in COCO_VEHICLE_MAP:
                            continue
                        filtered_count += 1
                        if track_id is not None:
                            tracked_count += 1
                        label = COCO_VEHICLE_MAP[cls_id]
                        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                        conf = round(float(box.conf[0].item()), 4)
                        detections.append({
                            "track_id": track_id,
                            "class": label,
                            "confidence": conf,
                            "bbox": [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                        })

                        if track_id is not None:
                            self.seen_ids_by_class[label].add(track_id)
                            cy = (y1 + y2) / 2.0
                            prev_cy = self.track_last_center_y.get(track_id)
                            if prev_cy is not None:
                                # Crossing top -> bottom = "in", bottom -> top = "out"
                                if prev_cy < line_y <= cy and track_id not in self.crossed_in_ids:
                                    self.crossed_in_ids.add(track_id)
                                elif prev_cy > line_y >= cy and track_id not in self.crossed_out_ids:
                                    self.crossed_out_ids.add(track_id)
                            self.track_last_center_y[track_id] = cy

                self.last_detections = detections
                self.last_inference_ms = max(1, int(round((time.perf_counter() - t0) * 1000)))
                print(
                    f"[LIVE frame={self.frame_index}] shape={frame.shape} "
                    f"raw={raw_count} class_filtered={filtered_count} "
                    f"with_track_id={tracked_count} inference_ms={self.last_inference_ms}",
                    flush=True,
                )
            else:
                detections = self.last_detections

            # Compute FPS from wall-clock interval between frames
            now = time.perf_counter()
            if self.last_frame_ts is not None:
                dt = max(1e-4, now - self.last_frame_ts)
                inst_fps = 1.0 / dt
                self.fps_ema = inst_fps if self.fps_ema == 0.0 else (0.7 * self.fps_ema + 0.3 * inst_fps)
            self.last_frame_ts = now

            # Build single-source-of-truth per-frame counts
            current_class_counts: Dict[str, int] = {"car": 0, "bike": 0, "bus": 0, "truck": 0}
            for det in detections:
                current_class_counts[det["class"]] += 1
            current_total = len(detections)
            assert current_total == sum(current_class_counts.values())

            unique_class_counts: Dict[str, int] = {
                k: len(v) for k, v in self.seen_ids_by_class.items()
            }
            unique_total = sum(unique_class_counts.values())

            annotated_b64 = self._annotate_live_frame(frame, detections, line_y)

            return {
                "annotated_frame": annotated_b64,
                "metrics": {
                    "current_in_frame": current_total,
                    "current_class_counts": current_class_counts,
                    "unique_total": unique_total,
                    "unique_class_counts": unique_class_counts,
                    "line_crossings": {
                        "in": len(self.crossed_in_ids),
                        "out": len(self.crossed_out_ids),
                        "total": len(self.crossed_in_ids) + len(self.crossed_out_ids),
                    },
                    "fps": round(self.fps_ema, 1),
                    "inference_time_ms": self.last_inference_ms,
                    "device": self.device,
                    "model_name": self.model_name,
                    "tracker": self.tracker,
                },
            }

    @staticmethod
    def _annotate_live_frame(
        frame: np.ndarray,
        detections: List[Dict[str, Any]],
        line_y: int,
    ) -> str:
        canvas = frame.copy()
        _, img_w = canvas.shape[:2]

        # Draw virtual counting line
        cv2.line(canvas, (0, line_y), (img_w, line_y), (6, 182, 212), 2)
        cv2.putText(
            canvas,
            "COUNT LINE",
            (10, max(20, line_y - 8)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (6, 182, 212),
            1,
            cv2.LINE_AA,
        )

        for det in detections:
            x1, y1, x2, y2 = [int(round(v)) for v in det["bbox"]]
            label = det["class"]
            tid = det.get("track_id")
            color = CLASS_COLORS.get(label, (255, 255, 255))

            cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2)
            text = f"#{tid} {label.capitalize()}" if tid is not None else label.capitalize()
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

        ok, buf = cv2.imencode(".jpg", canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
        if not ok:
            raise RuntimeError("Failed to encode live annotated frame")
        return base64.b64encode(buf.tobytes()).decode("utf-8")


class LiveTrackerManager:
    """Thread-safe registry of active tracking sessions."""

    def __init__(self):
        self._sessions: Dict[str, LiveTrackerSession] = {}
        self._lock = threading.Lock()
        self.device = detect_device()
        self.default_model = os.getenv("LIVE_YOLO_MODEL", "yolov8n.pt")

    def start_session(
        self,
        session_id: str,
        tracker: Optional[str] = None,
        line_position: float = 0.6,
    ) -> LiveTrackerSession:
        with self._lock:
            session = LiveTrackerSession(
                session_id=session_id,
                tracker=tracker,
                line_position=line_position,
            )
            self._sessions[session_id] = session
            return session

    def get_session(self, session_id: str) -> Optional[LiveTrackerSession]:
        with self._lock:
            return self._sessions.get(session_id)

    def stop_session(self, session_id: str) -> bool:
        with self._lock:
            session = self._sessions.pop(session_id, None)
            if session is not None:
                del session
                return True
            return False
