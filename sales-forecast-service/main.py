from fastapi import FastAPI
from pydantic import BaseModel
from typing import List
import random
from datetime import datetime, timedelta

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ForecastRequest(BaseModel):
    merchant_id: str
    horizon_days: int

class CategoryForecast(BaseModel):
    category_id: str
    category_name: str
    predicted_amount: float
    confidence_score: float

class ForecastResponse(BaseModel):
    forecast_date: str
    predictions: List[CategoryForecast]

@app.post("/forecast", response_model=ForecastResponse)
async def generate_forecast(request: ForecastRequest):
    # Simulate processing time
    # In a real system, this would load a model or query a pre-computed DB
    
    mock_categories = [
        {"id": "cat_1", "name": "Electronics"},
        {"id": "cat_2", "name": "Home & Garden"},
        {"id": "cat_3", "name": "Fashion"},
    ]
    
    predictions = []
    base_amount = 5000.0
    
    for cat in mock_categories:
        # Randomize prediction slightly
        amount = base_amount + random.uniform(-1000, 2000)
        confidence = random.uniform(0.8, 0.99)
        
        predictions.append(CategoryForecast(
            category_id=cat["id"],
            category_name=cat["name"],
            predicted_amount=round(amount, 2),
            confidence_score=round(confidence, 2)
        ))
    
    return ForecastResponse(
        forecast_date=(datetime.now() + timedelta(days=request.horizon_days)).strftime("%Y-%m-%d"),
        predictions=predictions
    )

@app.get("/health")
def health_check():
    return {"status": "ok"}
