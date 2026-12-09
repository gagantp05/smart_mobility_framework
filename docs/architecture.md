# Architecture Overview

## High-Level System Design

The Smart Mobility Framework follows a modern microservices-oriented architecture with three main tiers:

1.  **Frontend Presentation Layer (React + Vite)**
    *   Provides an interactive dashboard for city administrators.
    *   Communicates with the backend via RESTful APIs.
    *   Uses Context API for state management.

2.  **Backend Application Layer (FastAPI)**
    *   Serves as the central data broker.
    *   Handles authentication, data persistence, and business logic.
    *   Provides secure endpoints for the frontend.

3.  **Machine Learning Service Layer (Flask + YOLOv8)**
    *   A dedicated microservice for running heavy AI inference.
    *   Separating this allows the ML model to scale independently and prevents blocking the main API.

4.  **Data Storage Layer (PostgreSQL)**
    *   Relational database for structured data storage (users, traffic logs, incidents).

## Data Flow (Vehicle Detection)

1.  User uploads an image via the React Frontend.
2.  Frontend POSTs the image to FastAPI `/api/detection/process`.
3.  FastAPI saves the image temporarily and forwards it to the ML Engine at `:8001/detect`.
4.  ML Engine runs YOLOv8 inference, counts vehicles, and returns JSON statistics.
5.  FastAPI receives the stats, saves a record to PostgreSQL (`detection_logs`), and returns the data to the Frontend.
6.  Frontend updates the UI to show the results.
