"""
Bengaluru Hospitals Dataset Service.
Loads cached Overpass API hospitals JSON and supports name search + nearest-ETA lookup.
"""
import json
import os
from typing import Any, Dict, List, Optional

from config.settings import settings
from services.road_graph import haversine_m, road_graph

HOSPITALS_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data", "bengaluru_hospitals.json")
)


class HospitalService:
    def __init__(self, data_path: str = HOSPITALS_PATH):
        self.data_path = data_path
        self._hospitals: Optional[List[Dict[str, Any]]] = None

    def load(self) -> List[Dict[str, Any]]:
        if self._hospitals is not None:
            return self._hospitals
        if not os.path.exists(self.data_path):
            raise FileNotFoundError(
                f"Hospitals dataset not found at {self.data_path}. Run scripts/fetch_hospitals.py."
            )
        with open(self.data_path, "r", encoding="utf-8") as f:
            self._hospitals = json.load(f)
        return self._hospitals

    def search(self, q: str = "", limit: int = 50) -> List[Dict[str, Any]]:
        hospitals = self.load()
        query = (q or "").strip().lower()
        if not query:
            return hospitals[:limit]
        matches = [
            h for h in hospitals
            if query in h["name"].lower() or query in (h.get("address") or "").lower()
        ]
        return matches[:limit]

    def nearest(
        self,
        lat: float,
        lng: float,
        n: int = 5,
        jam_penalties: Optional[Dict[Any, str]] = None,
    ) -> List[Dict[str, Any]]:
        hospitals = self.load()
        orig_node, _ = road_graph.snap_to_node(lat, lng, max_distance_m=1000.0)

        # Rank top candidates by straight-line distance first, then compute real road A* ETA
        ranked = sorted(
            hospitals,
            key=lambda h: haversine_m(lat, lng, h["lat"], h["lng"]),
        )[: max(n * 3, 15)]

        results = []
        jam_factors = {
            "moderate": settings.JAM_MODERATE_FACTOR,
            "heavy": settings.JAM_HEAVY_FACTOR,
        }
        for h in ranked:
            try:
                dest_node, _ = road_graph.snap_to_node(h["lat"], h["lng"], max_distance_m=1000.0)
            except ValueError:
                continue
            route = road_graph.find_astar_route(
                orig_node,
                dest_node,
                is_emergency=True,
                speed_boost=settings.AMBULANCE_SPEED_BOOST,
                jam_penalties=jam_penalties,
                jam_factors=jam_factors,
            )
            if route is None:
                continue
            results.append({
                **h,
                "distance_km": route["total_distance_km"],
                "eta_minutes": route["total_time_min"],
            })
            if len(results) >= n:
                break

        results.sort(key=lambda r: r["eta_minutes"])
        return results


hospital_service = HospitalService()
