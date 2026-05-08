# Smart Mobility Framework

Real-time traffic monitoring with YOLOv8 detection, disruption alerts,
crowd-sourced reporting, and weighted Dijkstra route planning.

---

# Architecture

```text
Traffic Camera → Flask ML Engine (:5000) → Next.js API (:3000) → PostgreSQL
YOLOv8                  Prisma ORM
Disruption Feed          CrowdReports
↓
Dijkstra Router
```

---

# Features

- Real-time vehicle detection using YOLOv8
- Smart congestion monitoring
- Dynamic traffic heatmaps
- Weighted Dijkstra route optimization
- Crowd-sourced road issue reporting
- Live disruption alerts
- Interactive dashboard analytics
- Accessibility-focused UI

---

# Tech Stack

## Frontend
- Next.js
- TypeScript
- Tailwind CSS
- React Leaflet
- SWR

## Backend
- Flask
- Python
- YOLOv8
- OpenCV

## Database
- PostgreSQL
- Prisma ORM

---

# Prerequisites

- Python 3.10+
- Node.js 18+
- PostgreSQL (or Neon.tech / Supabase)

---

# Quick Start

## 1. Clone Project

```bash
git clone <your-repository-url>
cd smart-mobility
```

---

## 2. Setup Frontend

```powershell
cd web
npm install
```

Install additional packages:

```powershell
npm install swr react-leaflet leaflet
npm install @types/leaflet
npm install react-hook-form zod @hookform/resolvers
npm install lucide-react
npm install clsx tailwind-merge
```

---

## 3. Setup Backend

```powershell
cd ../ml-engine
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

---

## 4. Environment Variables

Create:

```text
web/.env.local
```

Add:

```env
DATABASE_URL="postgresql://USER:PASS@HOST/smart_mobility?sslmode=require"
ML_ENGINE_URL="http://localhost:5000"
NEXT_PUBLIC_ML_ENGINE_URL="http://localhost:5000"
```

---

## 5. Prisma Database Setup

```powershell
cd ../web
npx prisma generate
npx prisma db push
```

---

## 6. Leaflet Assets Setup

```powershell
mkdir public\leaflet
Copy-Item node_modules\leaflet\dist\images\* public\leaflet\
```

---

## 7. Run ML Backend

Open Terminal 1:

```powershell
cd ml-engine
venv\Scripts\activate
python app.py
```

Backend runs on:

```text
http://localhost:5000
```

---

## 8. Run Frontend

Open Terminal 2:

```powershell
cd web
npm run dev
```

Frontend runs on:

```text
http://localhost:3000
```

---

# API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET  | `/api/traffic` | Latest traffic readings |
| POST | `/api/traffic` | Upload image → detect + store |
| GET  | `/api/alerts` | Disruption alerts |
| POST | `/api/alerts` | Sync alerts |
| GET  | `/api/crowd-reports` | Crowd reports |
| POST | `/api/crowd-reports` | Submit road issue |
| POST | `/api/route-plan` | Dijkstra route planning |
| GET  | `/health` | Flask health check |
| POST | `/api/detect` | YOLOv8 inference |

---

# Project Structure

```text
smart-mobility/
├── web/                 # Next.js frontend
├── ml-engine/           # Flask + YOLO backend
├── prisma/              # Database schema
├── public/              # Static assets
└── README.md
```

---

# Accessibility Features

- Keyboard navigation support
- Focus-visible outlines
- Accessible form labels
- ARIA attributes on controls
- Proper semantic HTML
- High contrast UI components

---

# Future Improvements

- Live GPS traffic integration
- Predictive congestion analytics
- AI traffic signal optimization
- Emergency vehicle prioritization
- Real-time navigation assistance

---

# Team

Built for Smart Mobility Hackathon 🚀