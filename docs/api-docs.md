# API Documentation

Base URL: `http://localhost:8000/api`

## Authentication

### `POST /auth/login`
Authenticate a user and get a JWT token.
*   **Request Body** (Form Data): `username`, `password`
*   **Response**: `{ "access_token": "...", "token_type": "bearer", "user": {...} }`

### `POST /auth/register`
Register a new user.
*   **Request Body** (JSON): `{ "name": "...", "email": "...", "password": "..." }`
*   **Response**: JWT Token + User object

## Traffic Data

### `GET /traffic`
Get recent traffic logs.
*   **Query Params**: `limit` (default: 20), `offset` (default: 0)

### `GET /traffic/stats`
Get aggregated statistics for the dashboard cards.

### `GET /traffic/chart`
Get time-series data for the traffic chart.
*   **Query Params**: `hours` (default: 24)

## Incidents

### `GET /incidents`
Get active incidents.
*   **Query Params**: `status`, `severity`, `limit`

### `POST /incidents`
Create a new incident.
*   **Request Body** (JSON): `{ "type": "...", "severity": "...", "location": "...", "description": "..." }`

## Detection

### `POST /detection/process`
Process an image for vehicle detection.
*   **Request Body** (Multipart Form): `file` (image)
*   **Response**: `{ "vehicle_count": 12, "vehicle_types": {...}, "confidence": 0.89 }`
