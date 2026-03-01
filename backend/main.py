from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List
import json
import datetime

import models
import schemas
from database import SessionLocal, engine

models.Base.metadata.create_all(bind=engine)

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for hackathon simplicity
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# WebSocket Manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            await connection.send_text(message)

manager = ConnectionManager()

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep the connection alive
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

@app.post("/routes/", response_model=schemas.Route)
async def create_route(route: schemas.RouteCreate, db: Session = Depends(get_db)):
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(minutes=route.expires_in_minutes)
    
    db_route = models.EmergencyRoute(
        vehicle_id=route.vehicle_id,
        start_lat=route.start_lat,
        start_lng=route.start_lng,
        end_lat=route.end_lat,
        end_lng=route.end_lng,
        route_polyline=route.route_polyline,
        expires_at=expires_at,
        is_active=True
    )
    db.add(db_route)
    db.commit()
    db.refresh(db_route)
    
    # Broadcast new route to all connected clients
    await manager.broadcast(json.dumps({
        "type": "new_route",
        "data": {
            "id": db_route.id,
            "vehicle_id": db_route.vehicle_id,
            "start_lat": db_route.start_lat,
            "start_lng": db_route.start_lng,
            "end_lat": db_route.end_lat,
            "end_lng": db_route.end_lng,
            "route_polyline": db_route.route_polyline,
            "is_active": True
        }
    }))
    
    return db_route

@app.get("/routes/", response_model=List[schemas.Route])
def read_routes(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    # Filter for active routes only
    current_time = datetime.datetime.utcnow()
    routes = db.query(models.EmergencyRoute).filter(
        models.EmergencyRoute.is_active == True,
        models.EmergencyRoute.expires_at > current_time
    ).offset(skip).limit(limit).all()
    return routes

@app.get("/")
def read_root():
    return {"status": "Emergency Broadcast System Active"}

from chat import generate_chat_response
from pydantic import BaseModel

class ChatRequest(BaseModel):
    message: str

@app.post("/chat/")
async def chat_endpoint(request: ChatRequest):
    return generate_chat_response(request.message)

@app.delete("/routes/")
async def delete_all_routes(db: Session = Depends(get_db)):
    db.query(models.EmergencyRoute).delete()
    db.commit()
    # Broadcast clear event to all clients so map wipes instantly
    await manager.broadcast(json.dumps({
        "type": "clear_routes",
        "data": {}
    }))
    return {"status": "All routes cleared"}


# ─── Voice AI Pipeline ───────────────────────────────────────────────────────
from fastapi import UploadFile, File
from fastapi.responses import StreamingResponse, JSONResponse
import io

@app.post("/voice-query")
async def voice_query(audio: UploadFile = File(...)):
    """
    Receives audio blob → ElevenLabs STT → Gemini reasoning → ElevenLabs TTS
    Returns: streaming MP3 audio + X-Transcript / X-AI-Response headers
    """
    try:
        from voice import run_voice_pipeline
        audio_bytes = await audio.read()
        filename = audio.filename or "audio.webm"

        user_text, ai_text, mp3_bytes, auto_delay = run_voice_pipeline(audio_bytes, filename)

        def safe_header(s: str, limit: int = 200) -> str:
            return s[:limit].encode("ascii", "replace").decode("ascii")

        headers = {
            "X-Transcript": safe_header(user_text),   # What the user said
            "X-AI-Response": safe_header(ai_text),    # What Gemini said
            "X-Auto-Trigger-Delay": str(auto_delay),
            "Access-Control-Expose-Headers": "X-Transcript, X-AI-Response, X-Auto-Trigger-Delay"
        }

        return StreamingResponse(
            io.BytesIO(mp3_bytes),
            media_type="audio/mpeg",
            headers=headers
        )

    except Exception as e:
        print(f"Voice pipeline error: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.post("/voice-query/reset")
async def voice_query_reset():
    """
    Resets the hardcoded simulation step counter back to 0.
    """
    try:
        import voice
        voice.SIMULATION_STEP = 0
        print("--- SIMULATION STEP RESET TO 0 ---")
        return {"status": "ok", "message": "Simulation reset to step 0"}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})


class TTSRequest(BaseModel):
    text: str

@app.post("/tts/")
async def tts_only(request: TTSRequest):
    """
    Text-to-Speech only — no Gemini call.
    Accepts { text: "..." } and returns raw MP3 audio.
    """
    try:
        from voice import text_to_speech
        import re
        clean = re.sub(r'\[.*?\]', '', request.text).strip()
        if not clean:
            return JSONResponse(status_code=400, content={"error": "No text provided"})
        mp3_bytes = text_to_speech(clean)
        return StreamingResponse(io.BytesIO(mp3_bytes), media_type="audio/mpeg")
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})


@app.post("/voice-query/text")
async def voice_query_text_only(request: ChatRequest):
    """
    Text-only voice response — sends text through Gemini + ElevenLabs TTS.
    Useful for testing without microphone.
    """
    try:
        from voice import text_to_speech, get_live_road_data
        import re

        road_data = get_live_road_data()
        enriched = (
            f"{request.message}\n\n"
            f"[Road context: potholes {road_data['pothole_distance_m']}m ahead, "
            f"risk: {road_data['risk_score']}/100. Respond in 1-2 calm sentences.]"
        )

        gemini_result = generate_chat_response(enriched)
        ai_text = gemini_result.get("response", "I'm here. Please repeat your question.")
        ai_text = re.sub(r'\[.*?\]', '', ai_text).strip()

        mp3_bytes = text_to_speech(ai_text)

        def safe_header(s: str, limit: int = 200) -> str:
            return s[:limit].encode("ascii", "replace").decode("ascii")

        headers = {
            "X-AI-Response": safe_header(ai_text),
            "Access-Control-Expose-Headers": "X-AI-Response"
        }
        return StreamingResponse(io.BytesIO(mp3_bytes), media_type="audio/mpeg", headers=headers)

    except Exception as e:
        print(f"Voice text-only error: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})
