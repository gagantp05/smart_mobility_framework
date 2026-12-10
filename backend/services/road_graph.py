"""
Bengaluru Real Road Graph Service (OpenStreetMap via OSMnx + NetworkX).
Downloads once, caches to disk as pickle, and provides fast snapping and A* routing.
"""
import heapq
import logging
import math
import os
import pickle
import time
from typing import Any, Dict, List, Optional, Set, Tuple

import networkx as nx
import numpy as np
import osmnx as ox

logger = logging.getLogger(__name__)

# Bounding box covering Bengaluru (including Whitefield, Electronic City, Yelahanka, Kengeri)
# OSMnx 2.x bbox format: (west, south, east, north)
BENGALURU_BBOX = (77.46, 12.82, 77.78, 13.14)

DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
GRAPH_CACHE_PATH = os.path.join(DATA_DIR, "bengaluru_drive.pkl")


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2.0) ** 2
    )
    return r * 2.0 * math.asin(math.sqrt(a))


class RoadGraphService:
    def __init__(self, cache_path: str = GRAPH_CACHE_PATH):
        self.cache_path = cache_path
        self.graph: Optional[nx.MultiDiGraph] = None
        self._node_ids: List[int] = []
        self._node_lats: Optional[np.ndarray] = None
        self._node_lngs: Optional[np.ndarray] = None
        self.load_time_s: float = 0.0

    def ensure_loaded(self) -> nx.MultiDiGraph:
        if self.graph is not None:
            return self.graph

        os.makedirs(os.path.dirname(self.cache_path), exist_ok=True)
        t0 = time.perf_counter()

        if os.path.exists(self.cache_path):
            with open(self.cache_path, "rb") as f:
                self.graph = pickle.load(f)
            source = "cache"
        else:
            logger.info("Downloading Bengaluru drivable road network from OpenStreetMap...")
            g = ox.graph_from_bbox(
                bbox=BENGALURU_BBOX,
                network_type="drive",
                simplify=True,
            )
            # Keep largest strongly connected component so routes don't hit dead islands
            g = ox.truncate.largest_component(g, strongly=True)
            g = ox.routing.add_edge_speeds(g)
            g = ox.routing.add_edge_travel_times(g)
            with open(self.cache_path, "wb") as f:
                pickle.dump(g, f, protocol=pickle.HIGHEST_PROTOCOL)
            self.graph = g
            source = "osm_download"

        self._build_node_index()
        self.load_time_s = round(time.perf_counter() - t0, 3)
        msg = (
            f"[RoadGraph] Loaded from {source} in {self.load_time_s}s "
            f"(nodes={self.graph.number_of_nodes()}, edges={self.graph.number_of_edges()})"
        )
        print(msg, flush=True)
        logger.info(msg)
        return self.graph

    def _build_node_index(self) -> None:
        assert self.graph is not None
        ids = []
        lats = []
        lngs = []
        for nid, data in self.graph.nodes(data=True):
            ids.append(nid)
            lats.append(float(data["y"]))
            lngs.append(float(data["x"]))
        self._node_ids = ids
        self._node_lats = np.array(lats, dtype=np.float64)
        self._node_lngs = np.array(lngs, dtype=np.float64)

    def get_node_coords(self, node_id: int) -> Tuple[float, float]:
        g = self.ensure_loaded()
        d = g.nodes[node_id]
        return float(d["y"]), float(d["x"])

    def snap_to_node(self, lat: float, lng: float, max_distance_m: float = 1000.0) -> Tuple[int, float]:
        """
        Snap (lat, lng) to nearest drivable road node.
        Raises ValueError if farther than max_distance_m from any road node.
        """
        self.ensure_loaded()
        assert self._node_lats is not None and self._node_lngs is not None

        # Fast equirectangular distance approximation for nearest candidate, then exact haversine
        cos_lat = math.cos(math.radians(lat))
        dlat_m = (self._node_lats - lat) * 111320.0
        dlng_m = (self._node_lngs - lng) * 111320.0 * cos_lat
        dist_sq = dlat_m * dlat_m + dlng_m * dlng_m
        idx = int(np.argmin(dist_sq))
        node_id = self._node_ids[idx]
        exact_m = haversine_m(lat, lng, float(self._node_lats[idx]), float(self._node_lngs[idx]))
        if exact_m > max_distance_m:
            raise ValueError(
                f"Location ({lat:.5f}, {lng:.5f}) is {int(exact_m)}m from nearest Bengaluru road "
                f"(max {int(max_distance_m)}m)."
            )
        return node_id, round(exact_m, 1)

    def find_nearest_edge(self, lat: float, lng: float, max_distance_m: float = 1000.0) -> Tuple[Tuple[int, int, int], float, str]:
        """
        Find the nearest edge (u, v, key) to (lat, lng) by checking point-to-segment
        distance across edges incident to the nearest 5 nodes.
        """
        g = self.ensure_loaded()
        assert self._node_lats is not None and self._node_lngs is not None

        cos_lat = math.cos(math.radians(lat))
        dlat_m = (self._node_lats - lat) * 111320.0
        dlng_m = (self._node_lngs - lng) * 111320.0 * cos_lat
        dist_sq = dlat_m * dlat_m + dlng_m * dlng_m

        nearest_indices = np.argpartition(dist_sq, min(5, len(dist_sq) - 1))[:5]
        min_node_dist = min(
            haversine_m(lat, lng, float(self._node_lats[i]), float(self._node_lngs[i]))
            for i in nearest_indices
        )
        if min_node_dist > max_distance_m:
            raise ValueError(
                f"Location ({lat:.5f}, {lng:.5f}) is {int(min_node_dist)}m from nearest Bengaluru road "
                f"(max {int(max_distance_m)}m)."
            )

        best_edge: Optional[Tuple[int, int, int]] = None
        best_dist = float("inf")
        best_name = "Bengaluru Road"

        seen_edges: Set[Tuple[int, int, int]] = set()
        for idx in nearest_indices:
            nid = self._node_ids[int(idx)]
            candidates = list(g.out_edges(nid, keys=True, data=True)) + list(
                g.in_edges(nid, keys=True, data=True)
            )
            for u, v, k, data in candidates:
                if (u, v, k) in seen_edges:
                    continue
                seen_edges.add((u, v, k))
                coords = self._edge_coords(g, u, v, data)
                # Point-to-polyline minimum distance in meters (equirectangular local projection)
                for p_i in range(len(coords) - 1):
                    ay, ax = coords[p_i]
                    by, bx = coords[p_i + 1]
                    px, py = (lng - ax) * 111320.0 * cos_lat, (lat - ay) * 111320.0
                    dx, dy = (bx - ax) * 111320.0 * cos_lat, (by - ay) * 111320.0
                    seg_len_sq = dx * dx + dy * dy
                    t = max(0.0, min(1.0, (px * dx + py * dy) / seg_len_sq)) if seg_len_sq > 0 else 0.0
                    proj_x, proj_y = t * dx, t * dy
                    d = math.hypot(px - proj_x, py - proj_y)
                    if d < best_dist:
                        best_dist = d
                        best_edge = (u, v, k)
                        raw_name = data.get("name")
                        if isinstance(raw_name, list):
                            best_name = ", ".join(str(x) for x in raw_name[:2])
                        elif raw_name:
                            best_name = str(raw_name)

        if best_edge is None:
            raise ValueError("No road edge found near this location.")
        return best_edge, round(best_dist, 1), best_name

    @staticmethod
    def _edge_coords(g: nx.MultiDiGraph, u: int, v: int, data: Dict[str, Any]) -> List[List[float]]:
        """Extract [[lat, lng], ...] polyline for an edge using OSMnx geometry if present."""
        geom = data.get("geometry")
        if geom is not None:
            return [[round(float(y), 6), round(float(x), 6)] for x, y in geom.coords]
        return [
            [round(float(g.nodes[u]["y"]), 6), round(float(g.nodes[u]["x"]), 6)],
            [round(float(g.nodes[v]["y"]), 6), round(float(g.nodes[v]["x"]), 6)],
        ]

    @staticmethod
    def edge_travel_time_s(
        data: Dict[str, Any],
        u: int,
        v: int,
        is_emergency: bool,
        speed_boost: float,
        jam_penalties: Dict[Tuple[int, int], str],
        jam_factors: Dict[str, float],
    ) -> Optional[float]:
        """
        Compute travel time in seconds for an edge under current jam/incident conditions.
        Returns None if edge is impassable/blocked.
        """
        base_time_s = float(data.get("travel_time", 1.0))
        length_m = float(data.get("length", 10.0))
        speed_kph = float(data.get("speed_kph", 30.0))
        if base_time_s <= 0:
            base_time_s = max(0.5, length_m / max(1.0, speed_kph / 3.6))

        sev = jam_penalties.get((u, v)) or jam_penalties.get((v, u))
        if sev:
            sev_low = sev.lower()
            if sev_low in ("blocked", "critical"):
                return None  # Impassable for all vehicles
            if sev_low in ("heavy", "high"):
                if not is_emergency:
                    return base_time_s / max(0.05, jam_factors.get("heavy", 0.2))
                # Emergency vehicle slowed in heavy jam, but gets priority boost
                factor = min(1.0, jam_factors.get("heavy", 0.2) * 2.0)
                return (base_time_s / max(0.1, factor)) / speed_boost
            if sev_low in ("moderate", "medium"):
                factor = jam_factors.get("moderate", 0.5)
                t = base_time_s / max(0.1, factor)
                return (t / speed_boost) if is_emergency else t

        return (base_time_s / speed_boost) if is_emergency else base_time_s

    def find_astar_route(
        self,
        orig_node: int,
        dest_node: int,
        is_emergency: bool = True,
        speed_boost: float = 1.3,
        jam_penalties: Optional[Dict[Tuple[int, int], str]] = None,
        jam_factors: Optional[Dict[str, float]] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        A* shortest-time pathfinding on the real Bengaluru road graph.
        Returns full road geometry, per-edge segments, distance_km, and eta_minutes.
        """
        g = self.ensure_loaded()
        if orig_node not in g or dest_node not in g:
            return None

        penalties = jam_penalties or {}
        factors = jam_factors or {"moderate": 0.5, "heavy": 0.2}

        if orig_node == dest_node:
            lat, lng = self.get_node_coords(orig_node)
            return {
                "nodes": [orig_node],
                "segments": [],
                "geometry": [[lat, lng]],
                "total_distance_km": 0.0,
                "total_time_min": 0.0,
            }

        dest_lat, dest_lng = self.get_node_coords(dest_node)
        # Max theoretical speed for admissible heuristic: ~100 km/h * boost
        max_mps = (100.0 * (speed_boost if is_emergency else 1.0)) / 3.6

        def heuristic(nid: int) -> float:
            n_lat, n_lng = float(g.nodes[nid]["y"]), float(g.nodes[nid]["x"])
            return haversine_m(n_lat, n_lng, dest_lat, dest_lng) / max_mps

        queue: List[Tuple[float, int]] = [(0.0, orig_node)]
        came_from: Dict[int, Tuple[int, int, Dict[str, Any], float]] = {}
        cost_so_far: Dict[int, float] = {orig_node: 0.0}
        visited: Set[int] = set()

        while queue:
            _, current = heapq.heappop(queue)
            if current in visited:
                continue
            visited.add(current)

            if current == dest_node:
                break

            for nxt, key_dict in g[current].items():
                best_k = None
                best_t = None
                best_data = None
                for k, data in key_dict.items():
                    t_s = self.edge_travel_time_s(
                        data, current, nxt, is_emergency, speed_boost, penalties, factors
                    )
                    if t_s is not None and (best_t is None or t_s < best_t):
                        best_t = t_s
                        best_k = k
                        best_data = data

                if best_t is None or best_data is None or best_k is None:
                    continue

                new_cost = cost_so_far[current] + best_t
                if nxt not in cost_so_far or new_cost < cost_so_far[nxt]:
                    cost_so_far[nxt] = new_cost
                    heapq.heappush(queue, (new_cost + heuristic(nxt), nxt))
                    came_from[nxt] = (current, best_k, best_data, best_t)

        if dest_node not in came_from:
            return None

        # Reconstruct path
        rev_edges: List[Tuple[int, int, int, Dict[str, Any], float]] = []
        cur = dest_node
        while cur != orig_node:
            prev, k, data, t_s = came_from[cur]
            rev_edges.append((prev, cur, k, data, t_s))
            cur = prev
        rev_edges.reverse()

        nodes_list = [orig_node] + [e[1] for e in rev_edges]
        segments: List[Dict[str, Any]] = []
        full_geometry: List[List[float]] = []
        total_length_m = 0.0
        total_time_s = 0.0

        for u, v, k, data, t_s in rev_edges:
            length_m = float(data.get("length", 10.0))
            eff_speed_kmh = round((length_m / max(0.1, t_s)) * 3.6, 1)
            coords = self._edge_coords(g, u, v, data)
            if not full_geometry:
                full_geometry.extend(coords)
            else:
                full_geometry.extend(coords[1:] if coords[0] == full_geometry[-1] else coords)

            raw_name = data.get("name")
            road_name = (
                ", ".join(str(x) for x in raw_name[:2])
                if isinstance(raw_name, list)
                else (str(raw_name) if raw_name else "Road")
            )

            total_length_m += length_m
            total_time_s += t_s
            segments.append({
                "from_node": u,
                "to_node": v,
                "key": k,
                "road_name": road_name,
                "length_m": round(length_m, 1),
                "time_s": round(t_s, 2),
                "speed_kmh": eff_speed_kmh,
                "coords": coords,
            })

        return {
            "nodes": nodes_list,
            "segments": segments,
            "geometry": full_geometry,
            "total_distance_km": round(total_length_m / 1000.0, 2),
            "total_time_min": round(total_time_s / 60.0, 2),
        }


road_graph = RoadGraphService()
