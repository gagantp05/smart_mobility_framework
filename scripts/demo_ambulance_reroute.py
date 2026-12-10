"""
Demo script:
1. Picks two real Bengaluru hospitals from bengaluru_hospitals.json
2. Dispatches an ambulance via POST /api/ambulance/session/start
3. Injects a blocked jam on a road segment ahead
4. Prints the automatic reroute log with ETA before and after
"""
import os
import sys
from unittest.mock import MagicMock, patch

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def main():
    with patch("database.connection.Base.metadata.create_all"):
        from fastapi.testclient import TestClient
        from app import app
        from database.connection import get_db
        from middleware.auth import get_current_user
        from routes import ambulance as amb_mod

        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []
        app.dependency_overrides[get_current_user] = lambda: MagicMock(id=1, email="demo@smartmobility.io")
        app.dependency_overrides[get_db] = lambda: mock_db

        with TestClient(app) as client:
            h1_list = client.get("/api/ambulance/hospitals", params={"q": "Manipal", "limit": 5}).json()
            h2_list = client.get("/api/ambulance/hospitals", params={"q": "Apollo", "limit": 5}).json()
            orig = h1_list[0]
            dest = h2_list[0]

            start = client.post(
                "/api/ambulance/session/start",
                json={
                    "origin": {"lat": orig["lat"], "lng": orig["lng"], "name": orig["name"]},
                    "destination": {"lat": dest["lat"], "lng": dest["lng"], "name": dest["name"]},
                },
            ).json()

            sid = start["session_id"]
            segs = start["route"]["segments"]
            print(f"[DISPATCH] {orig['name']} -> {dest['name']} (session={sid})")
            print(f"           Segments: {len(segs)} | Distance: {start['route']['total_distance_km']} km")
            print(f"           Ambulance ETA: {start['eta_minutes']} min | Normal Car ETA: {start['normal_car_eta_minutes']} min")

            # Target a segment ahead (~25% along the route)
            target_seg = segs[max(1, len(segs) // 4)]
            mid_coord = target_seg["coords"][len(target_seg["coords"]) // 2]

            jam_resp = client.post(
                "/api/ambulance/jams",
                json={
                    "lat": mid_coord[0],
                    "lng": mid_coord[1],
                    "severity": "blocked",
                    "duration_s": 300,
                },
            ).json()
            print(f"[JAM]      Placed blocked jam on {jam_resp['jam']['road_name']} -> {jam_resp['message']}")

            for item in jam_resp.get("rerouted_sessions", []):
                ev = item["event"]
                print(
                    f"[REROUTE]  Reason: {ev['reason']} | "
                    f"ETA: {ev['old_eta_min']} min -> {ev['new_eta_min']} min "
                    f"(saved {ev['time_saved_min']} min)"
                )

            client.post(f"/api/ambulance/session/{sid}/stop")
            client.delete("/api/ambulance/jams")

        app.dependency_overrides.clear()


if __name__ == "__main__":
    main()
