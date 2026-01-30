# Implementation Plan: Sales Dashboard UI

## Goal
Create a unified "Control Plane" UI to visualize sales data, forecast trends, monitor service health, and control data ingestion.

## 1. Backend Updates

### Ingestion Service (Upgrade)
-   **Current**: `while True` loop script.
-   **New**: **FastAPI** application.
    -   `POST /ingest/start`: Start background stream.
    -   `POST /ingest/stop`: Stop stream.
    -   `POST /ingest/burst`: Generate N events immediately (Test Data).
    -   `GET /health`: Service status.

### Query Service
-   Add `GET /health` endpoint (Express).

## 2. Frontend Architecture
-   **Stack**: React (Vite), Tailwind CSS, Recharts (Visualization).
-   **Containeration**: Nginx or Node serve in Docker.

### Components
1.  **Status Bar**: Traffic light indicators for all 4 services (Query, Forecast, Ingestion, Redis).
2.  **Live Sales Ticker**: Total revenue updating in real-time (polling).
3.  **Analytics Panel**:
    -   *Top Sales*: Bar Chart.
    -   *Forecast*: Line Chart showing historical vs predicted.
4.  **Control Deck**:
    -   "Generate 500 Orders" Button.
    -   "Forecast Next Month" Button.

## 3. Deployment
-   Add `sales-dashboard` service to `docker-compose.yml` on Port 3000.
