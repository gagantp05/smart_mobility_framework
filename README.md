<h1 align="center">🚦 Smart Mobility Framework</h1>
<p align="center">
  <strong>AI-Powered Urban Traffic Monitoring using IoT, YOLOv8 & Real-Time Analytics</strong>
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

## 📋 Table of Contents
- [Overview](#overview)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quick Start](#quick-start)
- [API Documentation](#api-documentation)
- [Screenshots](#screenshots)
- [Environment Variables](#environment-variables)
- [Deployment](#deployment)

---

## 🎯 Overview

Smart Mobility Framework is a full-stack web application that leverages AI and real-time analytics to monitor urban traffic, detect vehicles using YOLOv8, predict congestion levels, and visualize data through an interactive dashboard.

**Key Features:**
- 🚗 Real-time vehicle detection using YOLOv8 nano model
- 📊 Live traffic analytics dashboard with charts
- 🗺️ Traffic congestion heat-map visualization
- 🔐 JWT-based authentication system
- 🌙 Dark/Light mode support
- 📱 Fully responsive design
- ⚡ Optimized for 8GB RAM systems

---

## 🏗️ Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   React Frontend │────▶│  FastAPI Backend │────▶│   PostgreSQL DB  │
│  (Vite + TS)    │     │   (Port 8000)   │     │   (Port 5432)   │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                  │
                         ┌────────▼────────┐
                         │   ML Engine     │
                         │ (YOLOv8n Flask) │
                         │   (Port 8001)   │
                         └─────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TypeScript + TailwindCSS |
| Backend | FastAPI (Python 3.11+) |
| Database | PostgreSQL 16 |
| ORM | SQLAlchemy 2.0 |
| ML Engine | YOLOv8n (Ultralytics) + OpenCV |
| Charts | Recharts |
| Auth | JWT (python-jose) |
| Containerization | Docker + Docker Compose |

---

## 📁 Project Structure

```
smart-mobility/
├── web/                    # React Frontend
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Route-level pages
│   │   ├── contexts/      # React Contexts
│   │   ├── services/      # API service layer
│   │   ├── hooks/         # Custom hooks
│   │   └── styles/        # Global CSS
│   └── package.json
├── backend/                # FastAPI Backend
│   ├── app/
│   ├── routes/            # API route handlers
│   ├── models/            # SQLAlchemy ORM models
│   ├── middleware/        # Auth & error middleware
│   ├── config/            # Settings management
│   └── requirements.txt
├── ml-engine/              # YOLOv8 ML Service
│   ├── detect.py          # Vehicle detection
│   ├── predictor.py       # Congestion prediction
│   └── api_server.py      # Flask microservice
├── database/               # SQL files
│   ├── schema.sql
│   └── seed.sql
├── docs/                   # Documentation
├── docker/                 # Docker configs
└── .env.example
```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL 16
- Git

### 1. Clone & Setup
```bash
git clone <your-repo-url>
cd smart-mobility
cp .env.example .env   # Edit with your values
```

### 2. Database Setup
```bash
psql -U postgres -c "CREATE DATABASE smart_mobility;"
psql -U postgres -d smart_mobility -f database/schema.sql
psql -U postgres -d smart_mobility -f database/seed.sql
```

### 3. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```

### 4. ML Engine
```bash
cd ml-engine
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python api_server.py
```

### 5. Frontend
```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173 — **default login: admin@smartmobility.io / admin123**

---

## 📡 API Documentation

Full API docs available at: http://localhost:8000/docs (Swagger UI)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | JWT login |
| POST | `/api/auth/register` | Register user |
| GET | `/api/traffic` | Get traffic data |
| GET | `/api/analytics` | Aggregated analytics |
| GET | `/api/detection/latest` | Latest detection results |
| POST | `/api/detection/process` | Process image |
| GET | `/api/incidents` | List incidents |

---

## 🔧 Environment Variables

See `.env.example` for the full list of required environment variables.

---

## 🐳 Docker Deployment

```bash
cd docker
docker-compose up --build
```

Services:
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000
- ML Engine: http://localhost:8001
- Adminer (DB UI): http://localhost:8080

---

## 📄 License

MIT License — Built for educational and research purposes.
