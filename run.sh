#!/bin/bash
echo "Starting QuickBooks Commerce System..."
docker-compose down
docker-compose up -d --build
echo "All services started!"
echo "- Dashboard: http://localhost:3000"
echo "- Query API: http://localhost:4000/graphql"
echo "- Forecast API: http://localhost:8000/docs"
echo "- Ingestion API: http://localhost:8001/docs"
