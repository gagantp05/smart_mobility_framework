from typing import Dict, List
from pydantic import BaseModel, Field, model_validator


class DetectionItem(BaseModel):
    vehicle_class: str = Field(..., alias="class")
    confidence: float
    bbox: List[float]  # [x1, y1, x2, y2]

    model_config = {"populate_by_name": True}


class ClassCounts(BaseModel):
    car: int = 0
    bike: int = 0
    bus: int = 0
    truck: int = 0


class DetectionResponse(BaseModel):
    total_vehicles: int
    class_counts: ClassCounts
    avg_confidence: float
    inference_time_ms: int
    model_name: str
    imgsz: int
    annotated_image: str
    detections: List[DetectionItem]

    @model_validator(mode="after")
    def verify_total_matches_classes(self) -> "DetectionResponse":
        class_sum = (
            self.class_counts.car
            + self.class_counts.bike
            + self.class_counts.bus
            + self.class_counts.truck
        )
        if self.total_vehicles != class_sum:
            raise ValueError(
                f"total_vehicles ({self.total_vehicles}) != sum(class_counts) ({class_sum})"
            )
        return self
