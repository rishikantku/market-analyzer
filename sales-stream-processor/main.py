import json
from kafka import KafkaConsumer
import redis
import time

# Wait for infrastructure
time.sleep(20)

print("Starting Stream Processor...")

# Redis Connection
r = redis.Redis(host='redis', port=6379, decode_responses=True)

# Kafka Consumer
consumer = KafkaConsumer(
    'sales-events',
    bootstrap_servers=['kafka:9092'],
    auto_offset_reset='latest',
    enable_auto_commit=True,
    group_id='sales-group',
    value_deserializer=lambda x: json.loads(x.decode('utf-8'))
)

# Processing Loop
for message in consumer:
    event = message.value
    cat_id = event['category_id']
    amount = float(event['amount'])
    
    print(f"Processing: {cat_id} +${amount}")
    
    # Update Redis (Simulate Flink State)
    # Using HINCRBYFLOAT to atomically increment
    r.hincrbyfloat(cat_id, "amount", amount)
    
    # Ensure name exists (simple fallback)
    if not r.hexists(cat_id, "name"):
        names = {"cat_1": "Electronics", "cat_2": "Home & Garden", "cat_3": "Fashion"}
        r.hset(cat_id, "name", names.get(cat_id, "Unknown"))

