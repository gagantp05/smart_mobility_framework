# Setup Guide

## Requirements
*   Python 3.11+
*   Node.js 18+
*   PostgreSQL 16
*   Git

## 1. Database Setup
Ensure PostgreSQL is installed and running. Create the database and run the schema and seed scripts:

```bash
# Connect to postgres
psql -U postgres

# Create DB
CREATE DATABASE smart_mobility;
\q

# Run schema and seed
psql -U postgres -d smart_mobility -f database/schema.sql
psql -U postgres -d smart_mobility -f database/seed.sql
```

## 2. Environment Variables
Copy `.env.example` to `.env` in the root folder and update the `DATABASE_URL` if your Postgres password differs from `password`.

## 3. Running Services Independently

**Backend:**
```bash
cd backend
python -m venv venv
# Activate venv: .\venv\Scripts\activate (Windows) or source venv/bin/activate (Mac/Linux)
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```

**ML Engine:**
```bash
cd ml-engine
python -m venv venv
# Activate venv
pip install -r requirements.txt
python api_server.py
```

**Frontend:**
```bash
cd web
npm install
npm run dev
```

## 4. One-Click Start (Windows)
If you are on Windows, you can simply run the provided PowerShell script from the root directory:
```powershell
.\start.ps1
```
This will open three new terminal windows and start all services automatically.
