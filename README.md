<h1 align="center">🚦 Smart Mobility Framework</h1>
<p align="center">
  <strong>Traffic Management for Indian Cities (Bengaluru) — Route Planning, Ambulance Rerouting &amp; Vehicle Counting</strong>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react" />
  <img src="https://img.shields.io/badge/FastAPI-0.110-009688?logo=fastapi" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql" />
  <img src="https://img.shields.io/badge/YOLOv8-Nano-EF5350?logo=python" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript" />
  <img src="https://img.shields.io/badge/TailwindCSS-3-06B6D4?logo=tailwindcss" />
</p>

---

## 🎯 Overview

Smart Mobility Framework is a focused traffic management system for Indian cities like Bengaluru, solving three core problems:

1. **Trip Planning:** Compute the **shortest** (Dijkstra) and **fastest** (A*) routes across Bengaluru junctions.
2. **Ambulance Routing:** Automatically reroute ambulances around traffic jams using live graph &amp; incident data *(module scaffold ready)*.
3. **Vehicle Detection:** Count the exact number of vehicles in an uploaded road image using **YOLOv8n**.

**Core Features:**
- 🗺️ Bengaluru incident map (Leaflet + OpenStreetMap) with severity-colored markers &amp; incident reporting
- 🧭 Journey Planner with Dijkstra (shortest) and A* (fastest) routing
- 🚑 Ambulance Routing workspace ready for emergency jam-avoidance integration
- 🚗 YOLOv8n vehicle detection &amp; exact count from uploaded images
- 🔐 JWT-based authentication (`admin@smartmobility.io` / `admin123`)

---

## 🏗️ Architecture

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  React Frontend  │────▶│ FastAPI Backend  │────▶│  PostgreSQL DB   │
│ (Vite + TS + OSM)│     │   (Port 8080)    │     │   (Port 5432)    │
└──────────────────┘     └────────┬─────────┘     └──────────────────┘
                                  │
                         ┌────────▼─────────┐
                         │ YOLOv8 ML Engine │
                         │ (Flask, Port 8001)│
                         └──────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TypeScript + TailwindCSS + Leaflet (OSM) |
| Backend | FastAPI (Python 3.11+) |
| Database | PostgreSQL 16 + SQLAlchemy 2.0 |
| ML Engine | YOLOv8n (Ultralytics) + OpenCV + Flask |
| Auth | JWT (`python-jose`) |

---

## 📁 Project Structure

```
new_smart_mobility/
├── web/                    # React Frontend (Dashboard, Journey Planner, Ambulance Routing, Vehicle Detection)
├── backend/                # FastAPI Backend (auth, incidents, routes, graph, map, detection)
├── ml-engine/              # YOLOv8n Flask Vehicle Detection Service
├── database/               # PostgreSQL schema.sql & seed.sql
├── docker/                 # Docker & Docker Compose configs
├── start.bat               # Windows one-click launcher
├── start.ps1               # PowerShell startup script
└── .env.example
```

---

## 🚀 Running locally

### Single Dev Script (All Services Together)
Double-click [`start.bat`](start.bat) (Windows) or run in PowerShell:
```powershell
.\start.ps1
```
This starts the FastAPI backend (`8080`), YOLOv8 ML service (`8001`), and React frontend (`5173`) together.

### Manual Start (3 Terminals)

**1. Backend (FastAPI):**
```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --reload --host 0.0.0.0 --port 8080
```

**2. ML Engine (YOLOv8):**
```powershell
cd ml-engine
pip install -r requirements.txt
python api_server.py
```
Dependencies (`ml-engine/requirements.txt`): `flask`, `werkzeug`, `ultralytics`, `opencv-python-headless`, `numpy`, `pydantic`.
On startup it logs: `Model loaded: <name>, ready on port 8001`.

**3. Frontend (React + Vite):**
```powershell
cd web
npm install
npm run dev
```

Open http://localhost:5173 — **default login:** `admin@smartmobility.io` / `admin123`

---

## 📡 API Endpoints

Full interactive docs at: http://localhost:8080/docs

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | JWT login |
| POST | `/api/auth/register` | Register user |
| GET / POST | `/api/incidents` | List or report incidents |
| GET | `/api/routes/nodes` | List Bengaluru graph nodes |
| POST | `/api/routes/plan` | Compute Dijkstra / A* routes |
| GET | `/api/routes/{route_id}/congestion` | Check active route congestion |
| GET | `/api/detection/latest` | Latest vehicle detection logs |
| GET | `/api/detection/health` | Check ML Engine health &amp; loaded model |
| POST | `/api/detection/process` | Count vehicles in uploaded image (`?high_accuracy=true\|false`) |
| GET | `/api/ambulance/nodes` | List Bengaluru junctions for ambulance dispatch |
| POST | `/api/ambulance/route` | Compute fastest emergency A* route &amp; normal car ETA |
| POST | `/api/ambulance/session/start` | Start simulated ambulance dispatch session |
| GET | `/api/ambulance/session/{id}` | Get live session position, ETA, and reroute history |
| POST | `/api/ambulance/session/{id}/stop` | Stop active dispatch session |
| POST | `/api/ambulance/simulate/jam` | Inject simulated traffic jam for demo |
| WS | `/api/ambulance/live/{id}` | Stream simulated movement &amp; automatic reroutes |
| GET / WS | `/api/map/*` | Map markers &amp; live WebSocket updates |

---

## 🚑 Ambulance Routing &amp; Dynamic Rerouting

Uses **A\*** over the real OpenStreetMap drivable road network of Bengaluru (`backend/services/road_graph.py`, built with `osmnx` + `networkx` + `shapely` and cached to `backend/data/bengaluru_drive.pkl`) and 1,099 Bengaluru hospitals imported from Overpass API (`backend/data/bengaluru_hospitals.json`).

**Rebuild / Refresh Data:**
```powershell
python scripts/fetch_hospitals.py
```

| Setting | Default | Description |
|---------|---------|-------------|
| `AMBULANCE_SPEED_BOOST` | `1.3` | Priority speed multiplier on non-blocked edges |
| `AMBULANCE_REROUTE_MARGIN` | `0.10` | Minimum 10% ETA improvement required to switch routes (unless blocked) |
| `AMBULANCE_SIM_SPEED_MULTIPLIER` | `12.0` | Demo movement speed multiplier |
| `JAM_MODERATE_FACTOR` | `0.5` | Speed multiplier for moderate jams |
| `JAM_HEAVY_FACTOR` | `0.2` | Speed multiplier for heavy jams |
| `JAM_DEFAULT_DURATION_S` | `300` | Default simulated jam expiry (seconds) |

**Demo Steps:**
1. Open **Ambulance Routing**, pick Origin (`My GPS`, a hospital, or `Set origin` on map) and Destination (hospital, `Nearest`, or `Set destination` on map).
2. Click **Dispatch Ambulance** and watch the ambulance follow real Bengaluru roads.
3. Click **Mark jam** on the map toolbar and click a road ahead on the active route to trigger an automatic reroute.
4. Or run the CLI demo: `python scripts/demo_ambulance_reroute.py` and tests: `pytest tests/test_ambulance.py -v`.

---

## ⚙️ Vehicle Detection ML Configuration

Environment variables for `ml-engine/` and `backend/`:

| Variable | Default | Description |
|----------|---------|-------------|
| `YOLO_MODEL` | `yolov8m.pt` | YOLOv8 weights (`yolov8m.pt`, `yolov8l.pt`, `yolov8x.pt`) |
| `YOLO_IMGSZ` | `1280` | Inference image size |
| `YOLO_CONF` | `0.25` | Confidence threshold |
| `YOLO_IOU` | `0.5` | NMS IoU threshold |
| `YOLO_MAX_DET` | `300` | Maximum detections per image |
| `YOLO_AGNOSTIC_NMS` | `false` | Class-agnostic NMS toggle |
| `ML_ENGINE_URL` | `http://127.0.0.1:8001` | FastAPI -&gt; ML Engine URL |
| `ML_REQUEST_TIMEOUT` | `120.0` | Backend timeout (seconds) for ML requests |

Run standalone detection on a sample image:
```bash
python scripts/run_detection_sample.py backend/uploads/highway.jpeg
```

Run unit tests:
```bash
pytest tests/test_detection.py -v
```

---

## 📄 License

MIT License — Built for educational and research purposes.
