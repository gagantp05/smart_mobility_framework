import os
import sys
import cv2

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "ml-engine"))

from live_tracker import LiveTrackerSession  # noqa: E402

img = cv2.imread(os.path.join(ROOT, "backend", "uploads", "highway.jpeg"))
h, w = img.shape[:2]
os.makedirs(os.path.join(ROOT, "tests", "fixtures"), exist_ok=True)
out_path = os.path.join(ROOT, "tests", "fixtures", "sample_traffic.mp4")

writer = cv2.VideoWriter(out_path, cv2.VideoWriter_fourcc(*"mp4v"), 10.0, (w, h - 40))
for i in range(12):
    crop = img[40 - i * 3 : h - i * 3, :]
    writer.write(crop)
writer.release()

cap = cv2.VideoCapture(out_path)
session = LiveTrackerSession("dbg", imgsz=960, conf=0.25, frame_skip=1)
for i in range(10):
    ok, frame = cap.read()
    if not ok:
        break
    res = session.process_frame(frame)
    m = res["metrics"]
    print(
        f"frame {i+1}: shape={frame.shape}, in_frame={m['current_in_frame']}, "
        f"unique={m['unique_total']}, ms={m['inference_time_ms']}, fps={m['fps']}"
    )
cap.release()
