"""
Run vehicle detection on a sample image and print total count, class breakdown, and timing.

Usage:
    python scripts/run_detection_sample.py [path/to/image.jpg] [--high-accuracy true|false]
"""
import argparse
import os
import sys

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ML_DIR = os.path.join(ROOT_DIR, "ml-engine")
if ML_DIR not in sys.path:
    sys.path.insert(0, ML_DIR)

from detect import VehicleDetector  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="Run YOLOv8 vehicle detection on a sample image.")
    parser.add_argument(
        "image",
        nargs="?",
        default=os.path.join(ROOT_DIR, "backend", "uploads", "highway.jpeg"),
        help="Path to the image file",
    )
    parser.add_argument(
        "--high-accuracy",
        choices=["auto", "true", "false"],
        default="auto",
        help="Enable/disable tiled inference (default: auto for width > 1000px)",
    )
    args = parser.parse_args()

    if not os.path.exists(args.image):
        print(f"Error: image not found at {args.image}", file=sys.stderr)
        sys.exit(1)

    high_acc = None if args.high_accuracy == "auto" else (args.high_accuracy == "true")

    detector = VehicleDetector()
    result = detector.process_image(args.image, high_accuracy=high_acc)

    print(f"Image:            {args.image}")
    print(f"Model:            {result['model_name']} (imgsz={result['imgsz']})")
    print(f"Total Vehicles:   {result['total_vehicles']}")
    print(f"Class Counts:     {result['class_counts']}")
    print(f"Avg Confidence:   {result['avg_confidence']:.4f}")
    print(f"Inference Time:   {result['inference_time_ms']} ms")


if __name__ == "__main__":
    main()
