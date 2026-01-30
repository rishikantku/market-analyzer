# QuickBooks Commerce Top Sales System

This repository contains the implementation of the Top Sales by Category feature.

## Documentation
- [System Design](./docs/system_design.md) - Architecture, Data Model, and Trade-offs.
- [Implementation Walkthrough](./docs/walkthrough.md) - Guide to running and verifying the system.
- [UI Implementation Plan](./docs/ui_plan.md) - Design details for the Dashboard Control Plane.

## Quick Start
 **One-Command Start:**
   Run the helper script from the root directory:
   ```bash
   ./run.sh
   ```
   This will stop any existing containers, rebuild, and start the full stack.

 **Stop All Services:**
   ```bash
   ./stop.sh
   ```

## Access Points
- **Dashboard UI**: [http://localhost:3000](http://localhost:3000)
- **Query API**: [http://localhost:4000/graphql](http://localhost:4000/graphql)
- **Forecast API**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Ingestion Control**: [http://localhost:8001/docs](http://localhost:8001/docs)

## Services
- **Query Service**: Node.js/GraphQL
- **Ingestion Service**: Python/FastAPI
- **Forecast Service**: Python/FastAPI
- **Stream Processor**: Python/Kafka Consumer
- **Dashboard**: React/Vite
