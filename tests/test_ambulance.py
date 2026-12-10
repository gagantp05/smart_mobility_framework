import os
import sys
import time
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


@pytest.fixture
def client():
    with patch("database.connection.Base.metadata.create_all"):
        from app import app
        from database.connection import get_db
        from middleware.auth import get_current_user
        from routes import ambulance as amb_mod

        with amb_mod._state_lock:
            amb_mod._simulated_jams.clear()
            amb_mod._dispatch_sessions.clear()

        mock_db = MagicMock()
        mock_db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []

        app.dependency_overrides[get_current_user] = lambda: MagicMock(id=1, email="test@test.io")
        app.dependency_overrides[get_db] = lambda: mock_db
        with TestClient(app) as tc:
            yield tc
        app.dependency_overrides.clear()


def test_hospital_search_returns_results(client):
    resp = client.get("/api/ambulance/hospitals", params={"q": "Hospital", "limit": 10})
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) > 0
    assert "name" in data[0] and "lat" in data[0] and "lng" in data[0]


def test_point_snaps_to_road_and_far_point_returns_422(client):
    from services.road_graph import road_graph

    node_id, dist_m = road_graph.snap_to_node(12.9716, 77.5946, max_distance_m=1000.0)
    assert isinstance(node_id, int)
    assert dist_m < 1000.0

    # Point far outside Bengaluru (~ocean / another city) -> 422
    resp = client.post(
        "/api/ambulance/route",
        json={
            "origin": {"lat": 0.0, "lng": 0.0, "name": "Ocean"},
            "destination": {"lat": 12.9716, "lng": 77.5946, "name": "MG Road"},
        },
    )
    assert resp.status_code == 422


def test_dispatch_progresses_en_route_to_arrived_over_time(client):
    from routes import ambulance as amb_mod

    # Silk Board -> MG Road (~7-9 km)
    start = client.post(
        "/api/ambulance/session/start",
        json={
            "origin": {"lat": 12.9172, "lng": 77.6228, "name": "Silk Board"},
            "destination": {"lat": 12.9756, "lng": 77.6097, "name": "MG Road"},
        },
    )
    assert start.status_code == 200
    data = start.json()
    assert data["eta_minutes"] > 0
    assert data["normal_car_eta_minutes"] is not None
    assert data["eta_minutes"] <= data["normal_car_eta_minutes"]
    assert data["status"] == "En route"

    sid = data["session_id"]
    with amb_mod._state_lock:
        session = amb_mod._dispatch_sessions[sid]

    # Single 0.5s tick must NOT arrive immediately
    _, tick1 = amb_mod.advance_session_tick(session, None, tick_sec=0.5)
    assert tick1["status"] == "En route"
    assert tick1["eta_minutes"] > 0

    # Advance until arrival (safety cap 2000 ticks)
    ticks = 1
    status = tick1["status"]
    while status != "Arrived" and ticks < 2000:
        _, tick_n = amb_mod.advance_session_tick(session, None, tick_sec=0.5)
        status = tick_n["status"]
        ticks += 1

    assert status == "Arrived"
    assert ticks > 5


def test_jam_ahead_causes_reroute_and_jam_behind_or_off_route_does_not(client):
    from routes import ambulance as amb_mod

    start = client.post(
        "/api/ambulance/session/start",
        json={
            "origin": {"lat": 12.9172, "lng": 77.6228, "name": "Silk Board"},
            "destination": {"lat": 12.9756, "lng": 77.6097, "name": "MG Road"},
        },
    )
    assert start.status_code == 200
    sid = start.json()["session_id"]

    with amb_mod._state_lock:
        session = amb_mod._dispatch_sessions[sid]
        # Advance a couple segments so segment 0 is behind the ambulance
        session["segment_index"] = min(2, len(session["route"]["segments"]) - 2)
        behind_seg = session["route"]["segments"][0]
        ahead_seg = session["route"]["segments"][session["segment_index"] + 1]
        cur_node = session["route"]["segments"][session["segment_index"]]["from_node"]

    # 1. Jam behind the ambulance -> should NOT reroute
    behind_mid = behind_seg["coords"][len(behind_seg["coords"]) // 2]
    r_behind = client.post(
        "/api/ambulance/jams",
        json={"lat": behind_mid[0], "lng": behind_mid[1], "severity": "blocked", "duration_s": 120},
    )
    assert r_behind.status_code == 200
    assert r_behind.json()["on_active_route"] is False
    assert r_behind.json()["rerouted_sessions"] == []

    # 2. Jam far off-route (Yelahanka) -> should NOT reroute
    r_off = client.post(
        "/api/ambulance/jams",
        json={"lat": 13.1007, "lng": 77.5963, "severity": "blocked", "duration_s": 120},
    )
    assert r_off.status_code == 200
    assert r_off.json()["on_active_route"] is False
    assert r_off.json()["rerouted_sessions"] == []

    # 3. Jam AHEAD on remaining route -> must reroute from current position
    ahead_mid = ahead_seg["coords"][len(ahead_seg["coords"]) // 2]
    r_ahead = client.post(
        "/api/ambulance/jams",
        json={"lat": ahead_mid[0], "lng": ahead_mid[1], "severity": "blocked", "duration_s": 120},
    )
    assert r_ahead.status_code == 200
    assert r_ahead.json()["on_active_route"] is True
    assert len(r_ahead.json()["rerouted_sessions"]) == 1
    ev = r_ahead.json()["rerouted_sessions"][0]["event"]
    assert ev["from_node"] == cur_node


def test_expired_jam_is_removed(client):
    from routes import ambulance as amb_mod

    with amb_mod._state_lock:
        amb_mod._simulated_jams["exp1"] = {
            "id": "exp1",
            "edge_uv": [1, 2],
            "road_name": "Old Road",
            "coords": [[12.97, 77.59]],
            "lat": 12.97,
            "lng": 77.59,
            "severity": "heavy",
            "duration_s": 10,
            "expires_at": time.time() - 5.0,
            "is_simulation": True,
        }

    resp = client.get("/api/ambulance/jams")
    assert resp.status_code == 200
    assert all(j["id"] != "exp1" for j in resp.json())


def test_new_dispatch_resets_old_session(client):
    from routes import ambulance as amb_mod

    s1 = client.post(
        "/api/ambulance/session/start",
        json={
            "origin": {"lat": 12.9172, "lng": 77.6228, "name": "Silk Board"},
            "destination": {"lat": 12.9756, "lng": 77.6097, "name": "MG Road"},
        },
    ).json()

    s2 = client.post(
        "/api/ambulance/session/start",
        json={
            "origin": {"lat": 12.9756, "lng": 77.6097, "name": "MG Road"},
            "destination": {"lat": 13.0358, "lng": 77.5970, "name": "Hebbal"},
        },
    ).json()

    assert s1["session_id"] != s2["session_id"]
    with amb_mod._state_lock:
        assert amb_mod._dispatch_sessions[s1["session_id"]]["status"] == "Stopped"
        assert amb_mod._dispatch_sessions[s2["session_id"]]["status"] == "En route"
