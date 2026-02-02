# System Design: Market Analyzer (Top Sales by Category)

## 1. Problem Statement
Merchants using QuickBooks Commerce struggle to identify which product categories are driving revenue in real-time. Without accurate, up-to-date sales data and future forecasts, they risk stocking the wrong inventory, leading to lost sales or excess capital tied up in slow-moving goods. This system provides a "Top Sales by Category" dashboard with historical filtering and AI-driven forecasting to enable data-driven inventory decisions.

---

## 2. Functional Requirements
1.  **Top Sales Dashboard**: Ranked list of product categories by revenue.
2.  **Time-Based Filtering**: Today, Last 7 Days, Last Month, Year-to-Date (YTD), and Custom Ranges.
3.  **Revenue Forecasting**: Predictive analysis for next week/month categories.
4.  **Drill-down Analytics**: Detail-level views for specific categories.
5.  **Multi-Currency Support**: Automatic normalization to the merchant's base currency.

---

## 3. Non-Functional Requirements
1.  **Latency (SLA)**:
    -   Dashboard Load: < 500ms (p99).
    -   Forecast Generation: < 3s.
2.  **Availability**: 99.99% uptime (highly available across regions).
3.  **Data Freshness**: Near Real-time (NRT); sales data should reflect within < 60 seconds.
4.  **Accuracy**: 100% financial accuracy for historical data.
5.  **Scalability**: Support 2M+ active merchants and 500M+ daily transactions.

---

## 4. Capacity Estimation

### Traffic
-   **Write Volume**:
    -   Average: 500M daily items / 86,400s ≈ 5,800 TPS.
    -   Peak: 50,000 TPS (Black Friday/Cyber Monday).
-   **Read Volume**:
    -   5,000 QPS (Dashboard queries and reporting).

### Storage
-   **Ingestion Logs (Kafka)**: 7 days retention. 500M * 500 bytes ≈ 250GB/day → 1.75 TB.
-   **Cold Storage (S3/Data Lake)**: 500M * 200 bytes ≈ 100GB/day → 36.5 TB/year.
-   **Aggregated Views (DynamoDB)**: 2M merchants * 100 categories * 10 windows ≈ 2B records. Estimated 1-2 TB.

---

## 5. Entities
-   **Merchant**: Profile, base currency, timezone.
-   **Category**: ID, name, parent category (hierarchical).
-   **Order/Transaction**: ID, timestamp, merchant_id, currency, total_amount.
-   **LineItem**: category_id, product_id, amount, quantity.
-   **Forecast**: merchant_id, category_id, predicted_amount, confidence_interval, window.

---

## 6. High-Level Architecture

The system follows a **CQRS (Command Query Responsibility Segregation)** pattern to decouple high-volume ingestion from complex low-latency reads.

```mermaid
graph TD
    classDef client fill:#f9f,stroke:#333,stroke-width:2px;
    classDef gateway fill:#bbf,stroke:#333,stroke-width:2px;
    classDef logic fill:#dfd,stroke:#333,stroke-width:2px;
    classDef storage fill:#ffd,stroke:#333,stroke-width:2px;
    classDef messaging fill:#fdd,stroke:#333,stroke-width:2px;
    classDef ai fill:#ccf,stroke:#333,stroke-width:2px;

    subgraph "Clients"
        Web[React Web App]:::client
        Mobile[Mobile App]:::client
    end

    LB[Load Balancer] --> Gateway[API Gateway]:::gateway

    subgraph "Query Layer (Reads)"
        Gateway --> QuerySvc[Query Service - Node.js]:::logic
        QuerySvc --> Redis[Redis Cache]:::storage
        QuerySvc --> Dynamo[DynamoDB - Aggregated Views]:::storage
    end

    subgraph "Ingestion Layer (Writes)"
        IngestSvc[Ingestion Service - Python]:::logic --> Kafka[Kafka Event Bus]:::messaging
        Kafka --> StreamProc[Stream Processor - Python/Flink]:::logic
        StreamProc --> Dynamo
        Kafka --> DataLake[S3 Data Lake]:::storage
    end

    subgraph "Intelligence Layer"
        DataLake --> Training[SageMaker Training]:::ai
        Training --> ForecastSvc[Forecast Service - Python]:::logic
        ForecastSvc --> ForecastDB[DynamoDB - Predictions]:::storage
        Gateway --> ForecastSvc
    end
```

### 6.1 Order Data Flow Diagram
This diagram illustrates the journey of an order event from ingestion to visualization.

```mermaid
sequenceDiagram
    participant O as Order Service
    participant K as Kafka (Topic: orders)
    participant S as Stream Processor (Flink)
    participant D as DynamoDB (Aggregations)
    participant Q as Query Service
    participant C as UI Dashboard

    Note over O,K: Data Ingestion
    O->>K: Emit OrderCreated Event
    K-->>S: Consume Event
    
     Note over S,D: Real-time Processing
    S->>S: Aggregate Category Total
    S->>D: Upsert Category Record
    
    Note over C,Q: Data Consumption
    C->>Q: Request Top Sales
    Q->>D: Query Aggregated Data
    D-->>Q: Return Result
    Q-->>C: Display Top Categories
```

---

## 7. API & Data Model Design

### API (GraphQL)
```graphql
type Query {
  getTopCategories(merchantId: ID!, range: TimeRange!, limit: Int): [CategorySales!]
  getCategoryForecast(merchantId: ID!, horizon: Horizon!): [CategoryForecast!]
}

type CategorySales {
  id: ID!
  name: String!
  revenue: Float!
  trend: Float # % change vs prev period
}
```

### Data Model (DynamoDB - Single Table Design)
-   **Partition Key (PK)**: `MERCHANT#<ID>#RANGE#<WINDOW>`
-   **Sort Key (SK)**: `REVENUE#<REVERSE_DATETIME>` or `CAT#<ID>`
-   **LSI/GSI**: Used for ranking categories by revenue within a specific time window.

---

## 8. Scalability & Performance
-   **Horizontal Scaling**: All services run as stateless containers on EKS with HPA enabled.
-   **Caching Strategy**: Redis stores hot dashboard data (Today's top categories) with a 60-second TTL to reduce DynamoDB read pressure.
-   **Database Sharding**: DynamoDB handles sharding automatically based on the `merchant_id` Partition Key.
-   **Global Acceleration**: CloudFront/Global Accelerator for low-latency entry points worldwide.

---

## 9. Consistency, Availability & Trade-offs
-   **Eventual Consistency**: Ingestion follows an eventual consistency model (NRT). This prioritizes **Availability** and **Partition Tolerance** (AP) during ingestion spikes.
-   **Strong Consistency**: Historical financial reports (YTD) use strongly consistent reads from DynamoDB where required, or are verified against the SQL source of truth.
-   **Trade-off**: We trade real-time forecasting (compute heavy) for **Batch Inference** (cost-effective) updated every 6 hours.

---

## 10. Async Processing & Messaging
-   **Kafka Brokers**: Decouple order ingestion from analytics processing.
-   **Consumer Groups**: Separate groups for "Real-time Aggregation" and "Data Lake Archiving" ensure that aggregation delays don't affect archiving.
-   **Backpressure**: Kafka naturally buffers spikes during peak sales events, preventing the Query Layer from being overwhelmed.

---

## 11. Reliability & Fault Tolerance
-   **Dead Letter Queues (DLQ)**: Failed events in the Stream Processor are moved to a DLQ for manual inspection/replay.
-   **Circuit Breakers**: Implemented in the Query Service to prevent cascading failures if the cache or database is slow.
-   **Multi-AZ Deployment**: Services and databases are distributed across 3 Availability Zones.

---

## 12. Observability & Operations
-   **Metrics**: Prometheus/Grafana tracking QPS, Error Rates, and p99 Latencies.
-   **Logging**: ELK Stack (Elasticsearch, Logstash, Kibana) for distributed logging.
-   **Distributed Tracing**: OpenTelemetry/Jaeger for tracking requests from Gateway → Ingest → Kafka → Processor.
-   **Alerting**: PagerDuty integration for SLA breaches (e.g., Data Freshness > 2 mins).

---

## 13. Cost & Practical Constraints
-   **Cost Optimization**: Use Spot Instances for Batch Training and Inference.
-   **Data Aging**: Move historical data from S3 Standard to Glacier after 1 year to reduce storage costs.
-   **Compute**: Node.js for I/O bound Query Service; Python for compute/ML bound Ingest and Forecast services.

---

## 14. Summary
This design ensures high throughput and low-latency access to critical sales insights. By utilizing a hybrid infrastructure (Kafka, DynamoDB, SageMaker), we balance the need for financial accuracy with the demands of a high-scale global commerce platform.
