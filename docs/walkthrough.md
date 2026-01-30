# Implementation Walkthrough: Query Service

I have implemented the **Query Service** component using **Node.js**, **Express**, and **GraphQL**, fully containerized with **Docker**.

## 1. Features Implemented
-   **GraphQL API**: `/graphql` endpoint to query top sales data.
-   **Mock Data Source**: Simulates a database query for category sales.
-   **Docker Support**: `Dockerfile` and `docker-compose.yml` for instant deployment.

### Forecasting Service (New)
-   **Python/FastAPI**: `/forecast` endpoint for future sales predictions.
-   **Integration**: Runs alongside Query Service in `docker-compose`.

### Ingestion Pipeline (New)
-   **Kafka & Zookeeper**: Event bus for sales data.
-   **Ingestion Service**: Generates synthetic sales events.
-   **Stream Processor**: Consumes Kafka events and updates Redis.
-   **Redis**: Shared state store for real-time aggregations.

### Sales Dashboard (New)
-   **React/Vite**: Control plane UI running on Port 3000.
-   **Visualize**: Real-time sales charts only available here.
-   **Control**: Start/Stop/Burst buttons to drive the IO.

## 2. Project Structure
```
sales-query-service/    # Node.js (Reads Redis)
├── Dockerfile
├── index.js
├── docker-compose.yml  # Orchestrates ALL services

sales-dashboard/        # React UI
├── src/App.jsx
├── Dockerfile
...

sales-forecast-service/ # Python
...

sales-ingestion-service/ # Python Producer
├── main.py
...

sales-stream-processor/ # Python Consumer
├── main.py
...
```

## 3. How to Run
The service is already running. You can control it with:

```bash
cd sales-query-service
docker-compose up -d --build  # Start/Rebuild
docker-compose down           # Stop
```

## 4. Verification
I have verified the service by querying the GraphQL endpoint:

**Request:**
```bash
curl -X POST -H "Content-Type: application/json" \
-d '{"query": "{ getTopSales(merchantId: \"123\") { totalRevenue categories { name amount } } }"}' \
http://localhost:4000/graphql
```

**Response:**
```json
{
  "data": {
    "getTopSales": {
      "totalRevenue": 31801.5,
      "categories": [
        { "name": "Electronics", "amount": 15000.5 },
        { "name": "Home & Garden", "amount": 8200 },
        { "name": "Fashion", "amount": 5600.75 },
        { "name": "Sports", "amount": 3000.25 }
      ]
    }
  }
```

**Forecast Verification:**
```bash
curl -X POST -H "Content-Type: application/json" \
-d '{"merchant_id": "123", "horizon_days": 30}' \
http://localhost:8000/forecast
```

**Response:**
```json
{
  "forecast_date": "2026-03-01",
  "predictions": [
    {
      "category_id": "cat_1",
      "category_name": "Electronics",
      "predicted_amount": 5487.65,
      "confidence_score": 0.89
    },
    ...
  ]
}
```

You can also visit:
- **Query Service**: `http://localhost:4000/graphql`
- **Forecast Docs**: `http://localhost:8000/docs` (Swagger UI)

**End-to-End Pipeline Verification:**
Run the following twice to see real-time updates:
```bash
curl -X POST -H "Content-Type: application/json" \
-d '{"query": "{ getTopSales(merchantId: \"123\") { totalRevenue categories { name amount } } }"}' \
http://localhost:4000/graphql
```

**Response 1:**
```json
{"data":{"getTopSales":{"totalRevenue":32540.5,"categories":[...]}}}
```

**Response 2 (After 5s):**
```json
{"data":{"getTopSales":{"totalRevenue":34120.5,"categories":[...]}}}
```
*(Total Revenue increases as Ingestion Service pumps data)*

**UI Dashboard:**
Open `http://localhost:3000` in your browser.
1.  **Monitor Health**: Check the green indicator lights.
2.  **Control Ingestion**: Click **Start Stream** or **Burst 100** to generate traffic.
3.  **Analytics**: Watch the charts update in real-time.
4.  **Forecast**: Click "Generate AI Forecast" to query the Python service.

