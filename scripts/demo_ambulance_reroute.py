"""
Demo walkthrough script:
1. Dispatches an ambulance from Electronic City -> Airport Road
2. Advances to Silk Board
3. Injects a simulated critical jam on the next segment
4. Triggers automatic rerouting and prints the reroute log (ETA before -> after)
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
            start = client.post(
                "/api/ambulance/session/start",
                json={"origin": "Electronic City", "destination": "Airport Road"},
            ).json()

            sid = start["session_id"]
            init_nodes = start["route"]["nodes"]
            print(f"[DISPATCH] Session={sid}")
            print(f"           Initial route: {' -> '.join(init_nodes)}")
            print(f"           Ambulance ETA: {start['eta_minutes']} min | Normal Car ETA: {start['normal_car_eta_minutes']} min")

            with amb_mod._state_lock:
                session = amb_mod._dispatch_sessions[sid]
                session["segment_index"] = 1
                session["segment_progress"] = 0.0
                cur_node = init_nodes[1]
                nxt_node = init_nodes[2]
                session["current_node"] = cur_node

            jam = client.post(
                "/api/ambulance/simulate/jam",
                json={"edge_or_location": f"{cur_node} - {nxt_node}", "severity": "critical", "duration": 120},
            ).json()
            print(f"[SIM JAM]  Injected critical jam on {jam['jam']['location']}")

            with amb_mod._state_lock:
                ev = amb_mod.check_and_reroute_session(session, mock_db)
                if ev:
                    print("[REROUTE]  Triggered automatic reroute!")
                    print(f"           Reason:   {ev['reason']}")
                    print(f"           From:     {ev['from_node']}")
                    print(f"           New path: {' -> '.join(ev['new_nodes'])}")
                    print(f"           ETA:      {ev['old_eta_min']} min -> {ev['new_eta_min']} min (saved {ev['time_saved_min']} min)")
                else:
                    print("[REROUTE]  No reroute triggered.")

            client.post(f"/api/ambulance/session/{sid}/stop")
            print("[STOPPED]  Dispatch session stopped cleanly.")

        app.dependency_overrides.clear()


if __name__ == "__main__":
    main()
