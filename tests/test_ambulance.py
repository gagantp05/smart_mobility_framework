import os
import sys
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


def test_route_computed_between_valid_nodes_and_eta_positive(client):
    resp = client.post("/api/ambulance/route", json={"origin": "Electronic City", "destination": "Airport Road"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["eta_minutes"] > 0
    assert data["distance_km"] > 0
    assert len(data["route"]["nodes"]) >= 2
    assert data["route"]["nodes"][0] == "Electronic City"
    assert data["route"]["nodes"][-1] == "Airport Road"


def test_emergency_eta_leq_normal_car_eta(client):
    resp = client.post("/api/ambulance/route", json={"origin": "Silk Board", "destination": "Hebbal"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["normal_car_eta_minutes"] is not None
    assert data["eta_minutes"] <= data["normal_car_eta_minutes"]


def test_invalid_origin_or_destination_returns_422(client):
    r1 = client.post("/api/ambulance/route", json={"origin": "Atlantis", "destination": "Hebbal"})
    assert r1.status_code == 422

    r2 = client.post("/api/ambulance/route", json={"origin": "Hebbal", "destination": "Hebbal"})
    assert r2.status_code == 422


def test_blocking_edge_triggers_reroute_from_current_position(client):
    from routes import ambulance as amb_mod

    start_resp = client.post(
        "/api/ambulance/session/start",
        json={"origin": "Electronic City", "destination": "Airport Road"},
    )
    assert start_resp.status_code == 200
    sid = start_resp.json()["session_id"]

    with amb_mod._state_lock:
        session = amb_mod._dispatch_sessions[sid]
        # Advance ambulance to the 2nd node on its initial route (e.g. Silk Board)
        session["segment_index"] = 1
        session["segment_progress"] = 0.0
        current_node = session["route"]["nodes"][1]
        session["current_node"] = current_node
        next_node = session["route"]["nodes"][2]

    # Inject critical jam blocking the upcoming segment
    jam_resp = client.post(
        "/api/ambulance/simulate/jam",
        json={"edge_or_location": f"{current_node} - {next_node}", "severity": "critical", "duration": 120},
    )
    assert jam_resp.status_code == 200

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []

    with amb_mod._state_lock:
        event = amb_mod.check_and_reroute_session(session, mock_db)
        assert event is not None
        # Reroute must start from the ambulance's CURRENT position, not the original origin
        assert event["from_node"] == current_node
        assert session["route"]["nodes"][0] == current_node
        assert session["route"]["nodes"][-1] == "Airport Road"
        assert next_node != session["route"]["nodes"][1]


def test_no_reroute_when_improvement_below_margin(client):
    from config.settings import settings
    from routes import ambulance as amb_mod

    start_resp = client.post(
        "/api/ambulance/session/start",
        json={"origin": "MG Road", "destination": "Airport Road"},
    )
    assert start_resp.status_code == 200
    sid = start_resp.json()["session_id"]

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []

    # Inject a medium jam on Silk Board - KR Puram or an edge that gives tiny/no improvement
    with amb_mod._state_lock:
        session = amb_mod._dispatch_sessions[sid]
        # Artificially set a huge margin so no alternate route beats staying by margin
        orig_margin = settings.AMBULANCE_REROUTE_MARGIN_MIN
        settings.AMBULANCE_REROUTE_MARGIN_MIN = 999.0
        try:
            u, v = session["route"]["nodes"][0], session["route"]["nodes"][1]
            amb_mod._simulated_jams["tiny"] = {
                "id": "tiny",
                "edge_key": [u, v] if u <= v else [v, u],
                "location": f"{u} - {v}",
                "lat": 12.97,
                "lng": 77.61,
                "severity": "medium",
                "expires_at": 9999999999.0,
                "is_simulation": True,
            }
            event = amb_mod.check_and_reroute_session(session, mock_db)
            assert event is None
        finally:
            settings.AMBULANCE_REROUTE_MARGIN_MIN = orig_margin
