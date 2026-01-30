import time
import json
import random
import threading
from collections import deque
from fastapi import FastAPI, BackgroundTasks
from kafka import KafkaProducer
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware

import logging
import os

# Logging Setup
os.makedirs("logs", exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("logs/service.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("ingestion-service")

app = FastAPI()

# Enable CORS for the UI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Kafka Setup
producer = None
try:
    producer = KafkaProducer(
        bootstrap_servers=['kafka:29092'],
        value_serializer=lambda v: json.dumps(v).encode('utf-8')
    )
except Exception as e:
    logger.warning(f"Kafka not immediately available: {e}")

def get_producer():
    global producer
    if producer:
        return producer
    try:
        producer = KafkaProducer(
            bootstrap_servers=['kafka:29092'],
            value_serializer=lambda v: json.dumps(v).encode('utf-8')
        )
        logger.info("Kafka connected successfully.")
        return producer
    except Exception as e:
        logger.error(f"Kafka connection failed: {e}")
        return None

CATEGORIES = ["cat_1", "cat_2", "cat_3"]
MERCHANT_ID = "123"

# State
class IngestionState:
    running = False
    event_log = deque(maxlen=20) # Keep last 20 events

state = IngestionState()

def generate_event():
    return {
        "event_id": str(time.time()),
        "merchant_id": MERCHANT_ID,
        "category_id": random.choice(CATEGORIES),
        "amount": round(random.uniform(10.0, 500.0), 2),
        "timestamp": time.time()
    }

def background_stream():
    """Continuous stream of events"""
    logger.info("Background stream started.")
    while state.running:
        prod = get_producer()
        if prod:
            try:
                event = generate_event()
                prod.send('sales-events', event)
                state.event_log.appendleft(event)
                logger.debug(f"Stream event sent: {event['event_id']}")
            except Exception as e:
                logger.error(f"Error sending stream event: {e}")
        else:
            logger.warning("Waiting for Kafka producer...")
        time.sleep(random.uniform(0.5, 2.0))
    logger.info("Background stream stopped.")

@app.on_event("startup")
def startup_event():
    # Retry connection logic could go here
    pass

@app.get("/health")
def health():
    return {"status": "ok", "ingestion_running": state.running}

@app.post("/ingest/start")
def start_ingestion(background_tasks: BackgroundTasks):
    if not state.running:
        state.running = True
        background_tasks.add_task(background_stream)
        return {"status": "started"}
    return {"status": "already_running"}

@app.post("/ingest/stop")
def stop_ingestion():
    state.running = False
    return {"status": "stopped"}

class BurstRequest(BaseModel):
    count: int

@app.post("/ingest/burst")
def burst_data(req: BurstRequest):
    prod = get_producer()
    if not prod:
        return {"error": "Kafka producer not initialized"}
    
    count = req.count
    for _ in range(count):
        event = generate_event()
        try:
             prod.send('sales-events', event)
             if len(state.event_log) < 20: 
                  state.event_log.appendleft(event)
        except Exception as e:
             logger.error(f"Failed to send burst event: {e}")
    
    prod.flush()
    logger.info(f"Burst completed: {count} events.")
    return {"status": "success", "sent": count}

@app.get("/logs/{service_name}")
def get_service_logs(service_name: str, lines: int = 50):
    # For now, we only have one log file for this service
    # In a full impl, we'd read from shared volume
    log_file = "logs/service.log" 
    if not os.path.exists(log_file):
        return {"error": "Log file not found"}
    
    try:
        with open(log_file, "r") as f:
            all_lines = f.readlines()
            return {"logs": all_lines[-lines:]}
    except Exception as e:
        return {"error": str(e)}

@app.get("/events/recent")
def get_recent_events():
    return list(state.event_log)
