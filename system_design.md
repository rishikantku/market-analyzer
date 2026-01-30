# System Design: QuickBooks Commerce "Top Sales by Category" System

## 1. Requirement Analysis & Assumptions
**(Points 1, 27, 32)**

### User Story (Customer First Mindset)
"As a merchant using QuickBooks Commerce, I want to instantly see which product categories are driving my revenue today, this month, and this year, and what to expect next month, so I can stock up on the right inventory."

### Functional Requirements
1.  **View Top Sales**: Users can view a ranked list of product categories by total sales amount.
2.  **Time Filtering**: Support filtering by presets (Today, Last 7 Days, Last Month, Year to Date) and Custom Range.
3.  **Forecasting**: Display predicted top categories for the upcoming period (Next Week/Month).
4.  **Drill-down**: (Implied) Click a category to see top products within it.

### Non-Functional Requirements & SLA
**(Points 6, 9, 31)**
1.  **Latency (SLA)**: Dashboard load < 500ms (99th percentile). Forecasting generation < 3s.
2.  **Availability**: 99.99% uptime.
3.  **Data Freshness**: Near Real-time (NRT). Sales should reflect within 1 minute.
4.  **Accuracy**: Historical numbers must be 100% accurate (Financial grade). Forecasts must show confidence intervals.
5.  **Scale**: 2M active merchants, 500M daily line items during peak.
    -   *Read QPS*: 5,000 req/s.
    -   *Write TPS*: 50,000 transactions/s (Peak).

### Assumptions
1.  We operate within the existing Intuit ecosystem (Auth, User Service exist).
2.  Forecasting is batch-updated nightly but can be triggered on-demand if data changes significantly.
3.  Multi-currency support is required (normalized to merchant's base currency).

---

## 2. High-Level Architecture
**(Points 4, 7, 21, 26)**

We will use an **Event-Driven Microservices Architecture** with a **CQRS** (Command Query Responsibility Segregation) pattern. This separates the high-volume write load (sales ingestion) from the complex read load (aggregations and forecasting).

### Core Components Diagram
```mermaid
graph TD
    Client[Web/Mobile Client] --> LB[Load Balancer]
    LB --> API[API Gateway]
    
    subgraph "Online Serving Layer"
        API --> QuerySvc[Query/Reporting Service]
        API --> ForecastSvc[Forecasting Service]
        QuerySvc --> Cache[Redis Cluster]
        QuerySvc --> ViewDB[DynamoDB (Pre-aggregated)]
        ForecastSvc --> ForecastDB[DynamoDB (Predictions)]
    end
    
    subgraph "Ingestion & Processing Layer"
        Source[Sales Service (Core)] -->|Events: OrderCreated| Kafka[Kafka Event Bus]
        Kafka --> StreamProc[Flink Stream Processor]
        StreamProc --> ViewDB
        Kafka --> DataLake[S3 / Iceberg Lakehouse]
    end
    
    subgraph "Offline / AI Layer"
        DataLake --> Training[SageMaker Training Pipeline]
        Training --> ModelStore[Model Registry]
        ModelStore --> Inference[Batch Inference Job]
        Inference --> ForecastDB
    end
```

---

## 3. Data Model & Schema
**(Points 3, 2, 8, 14, 24)**

### Database Selection
**(Point 14)**
-   **Source of Truth (Write)**: **Aurora PostgreSQL** (Existing). ACID compliant.
-   **Serving Layer (Read)**: **DynamoDB**.
    -   *Rationale*: Single-digit ms latency, infinite horizontal scaling, flexible schema for different aggregation windows.
-   **Analytics/Training Data**: **S3 (Parquet)**. Cheap, scalable storage for historical training data.

### Detailed Schema

#### 1. Ingestion Event (Kafka Topic: `commerce.orders`)
```json
{
  "event_id": "uuid",
  "timestamp": "2023-10-27T10:00:00Z",
  "merchant_id": "m_12345",
  "currency": "USD",
  "line_items": [
    { "category_id": "cat_1", "product_id": "p_A", "amount": 100.00 },
    { "category_id": "cat_2", "product_id": "p_B", "amount": 50.00 }
  ]
}
```

#### 2. Aggregated View (DynamoDB Table: `AggregatedSales`)
We use a **Single Table Design** or tailored tables for time-buckets.
**Partition Key (PK)**: `MERCHANT#{merchant_id}#WINDOW#{TimeWindow}`
**Sort Key (SK)**: `CATEGORY#{total_sales}` (Inverted index for sorting) or `CATEGORY#{category_id}`

*Optimization*: To support "Top N", we might just store a JSON blob of the top 100 categories for closed time windows (e.g., yesterday), and compute today's live window in memory/Redis.

**Entity**: `DailySalesSummary`
-   `PK`: `MERCHANT#123#DAY#2023-10-27`
-   `SK`: `METADATA`
-   `TopCategories`: `[{ "id": "c1", "amount": 5000 }, { "id": "c2", "amount": 3000 }]` (List structure optimized for read).

#### 3. API Schema (GraphQL Definition)
**(Point 18)**
```graphql
type Query {
  getTopSales(
    merchantId: ID!
    timeRange: TimeRangeInput!
    limit: Int = 10
  ): TopSalesResponse
  
  getSalesForecast(
    merchantId: ID!
    horizon: ForecastHorizon!
  ): ForecastResponse
}

type TopSalesResponse {
  categories: [CategorySales!]!
  totalRevenue: Money!
  currency: String!
}

type CategorySales {
  categoryId: ID!
  name: String!
  amount: Float!
  percentageChange: Float # Comparison to prev period
}
```

---

## 4. Detailed Component Design & Technologies
**(Points 5, 29, 30)**

### 4.1 Ingestion & Real-Time Processing (Kafka + Flink)
**(Point 10)**
-   **Why Kafka?**: Decouples existing monolith/services from our new analytics system. Handles backpressure during Black Friday spikes.
-   **Why Flink?**: Stateful stream processing. We need to aggregate `OrderCreated` events by Category in real-time.
    -   *Logic*: Flink job maintains a tumbling window (e.g., 1-hour or 1-day) and updates the count/sum state.
    -   *Output*: Emits updates to DynamoDB every 10-30 seconds (throttled write).

### 4.2 Query Service (Golang + Redis)
**(Point 15)**
-   **Why Golang?**: High concurrency, low memory footprint, excellent for network-bound services.
-   **caching**:
    -   **Hot Data (Today)**: Read-through from DynamoDB. Cache TTL 1 min.
    -   **Cold Data (Last Month)**: Cache TTL 24 hours. Historical data doesn't change.
    -   **Strategy**: "Cache-Aside" with Redis Cluster.

### 4.3 AI & Forecasting Engine
**(Points 19, 20)**
-   **Problem**: Predict sales for *each* category.
-   **Algorithm**:
    -   **Baseline**: Facebook Prophet (handles seasonality/holidays well).
    -   **Advanced**: DeepAR (Deep Learning for Time Series) if we have enough cross-merchant data to learn global patterns (Global Model).
-   **Workflow**:
    1.  **ETL**: Airflow job nightly dumps DynamoDB/Aurora data to S3 Parquet.
    2.  **Training**: SageMaker trains a model per merchant (or clustered groups of merchants).
    3.  **Inference**: Batch transform job generates predictions for the next 30 days.
    4.  **Publish**: Write predictions to `ForecastDB` (DynamoDB).

---

## 5. Scalability & Operational Excellence
**(Points 6, 9, 23, 22, 25)**

### Scaling the Backend
-   **Stateless Services** (API, Query): Horizontal Auto-scaling (HPA) on Kubernetes (EKS) based on CPU/Memory/Request Count.
-   **Database**:
    -   DynamoDB scales RCUs/WCUs automatically (On-Demand mode or Provisioned Auto-scaling).
    -   Partition Key `merchant_id` ensures even distribution (assuming no single merchant is > 10% of total traffic, which is safe for QB Commerce).

### Reliability
-   **Queueing**: Use Dead Letter Queues (DLQ) in Kafka/SQS for malformed events to prevent pipeline blockage.
-   **Circuit Breakers**: Implement in the Query Service to fail fast if DB is struggling.

### Monitoring
**(Point 13)**
-   **Business Metrics**: "Orders Ingested Per Second", "Forecast Accuracy (MAPE)".
-   **System Metrics**: Latency (p50, p95, p99), Error Rate, CPU Saturation.
-   **Tracing**: OpenTelemetry (distributed tracing) to visualize the path from API -> Flink -> DB.

### Security
**(Points 12, 17)**
-   **Authentication**: OAuth2 / OIDC via Intuit Identity Gateway.
-   **Authorization**: ABAC (Attribute-Based Access Control) to ensure Merchant A cannot query Merchant B's data.
-   **Encryption**: TLS 1.3 in transit. KBS-based Envelope Encryption for DB at rest.

---

## 6. Trade-offs and Rationale
**(Point 28)**

| Decision | Option Selected | Alternative | Rationale |
| :--- | :--- | :--- | :--- |
| **Data Store** | **DynamoDB** | PostgreSQL | Postgres COUNT/SUM is slow on millions of rows. DynamoDB + Pre-aggregation gives reliable <10ms reads. |
| **Consistency** | **Eventual** | Strong | Analytical reporting doesn't need ACID. Eventual consistency allows higher availability and write throughput. |
| **Forecasting** | **Batch (Nightly)** | Real-time | Real-time forecasting is computationally expensive (expensive inference) and sales trends don't shift instantly. Batch is cost-effective. |
| **Processing** | **Stream (Flink)** | Batch (Spark) | Users expect to see today's sales *now*. Spark Batch would mean 24h delay. Flink gives us Low Latency. |

## 7. Summary
This design ensures **High Availability** and **Scalability** by decoupling reads (Query Svc) from writes (Stream Proc). It uses **AI** effectively by separating training (heavy lift) from serving (fast reads). The choice of **DynamoDB** and **Flink** provides the robustness needed for a financial platform like QuickBooks.
