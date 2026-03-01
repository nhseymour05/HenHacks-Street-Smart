"""
voice.py — ElevenLabs STT + TTS voice pipeline for RoadGuardian AI

Flow:
  audio (webm/wav) → ElevenLabs STT → Gemini reasoning → ElevenLabs TTS → MP3 bytes
"""

import os
import io
import httpx
from dotenv import load_dotenv
from chat import generate_chat_response

load_dotenv()

ELEVEN_API_KEY = os.getenv("ELEVEN_API_KEY")
VOICE_ID = "21m00Tcm4TlvDq8ikWAM"  # "Rachel" — calm, professional ElevenLabs voice

# Simulated road data (replace with real sensor data as needed)
def get_live_road_data():
    return {
        "pothole_distance_m": 200,
        "pothole_severity": "moderate",
        "ambulance_direction": "none",
        "traffic_level": "light",
        "risk_score": 42
    }


def transcribe_audio(audio_bytes: bytes, filename: str = "audio.webm") -> str:
    """
    Send raw audio bytes to ElevenLabs Speech-to-Text.
    Returns the transcribed text string.
    """
    url = "https://api.elevenlabs.io/v1/speech-to-text"

    headers = {
        "xi-api-key": ELEVEN_API_KEY
    }

    # ElevenLabs STT expects a file upload
    files = {
        "file": (filename, audio_bytes, "audio/webm"),
        "model_id": (None, "scribe_v1"),
    }

    response = httpx.post(url, headers=headers, files=files, timeout=30)

    if response.status_code != 200:
        raise RuntimeError(f"ElevenLabs STT failed: {response.status_code} — {response.text}")

    data = response.json()
    return data.get("text", "").strip()


def text_to_speech(text: str) -> bytes:
    """
    Send text to ElevenLabs TTS and return raw MP3 bytes.
    """
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}"

    headers = {
        "xi-api-key": ELEVEN_API_KEY,
        "Content-Type": "application/json"
    }

    payload = {
        "text": text,
        "model_id": "eleven_turbo_v2_5",
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.8
        }
    }

    response = httpx.post(url, json=payload, headers=headers, timeout=30)

    if response.status_code != 200:
        raise RuntimeError(f"ElevenLabs TTS failed: {response.status_code} — {response.text}")

    return response.content  # raw MP3 bytes


SIMULATION_STEP = 0

def run_voice_pipeline(audio_bytes: bytes, filename: str = "audio.webm") -> tuple[str, str, bytes]:
    """
    Hardcoded Simulation Pipeline: Ignores audio, returns predefined script, generates TTS.
    Returns: (user_text, ai_text, audio_mp3_bytes)
    """
    global SIMULATION_STEP
    
    dialogue = [
        # 1️ Casual Check-In
        ("Hey Navi, how are the roads today?", "Good morning! Roads are mostly clear, but there are icy patches on Elm Street and a pothole reported on Pine Avenue. I'll keep you updated if anything changes."),
        # 2️ Emergency Vehicle Alert
        ("(automatic)", "🚨 Heads up! An ambulance is approaching from about half a mile behind you. Make sure to stay in your lane and allow it to pass safely."),
        ("Got it, Navi.", "Thanks! Drive safely."),
        # 3️ Automatic Pothole Detection & Reporting
        ("Navi, there's a pothole here.", "✅ Detected pothole at your current location. Reported to county repair requests. Other drivers will be notified."),
        # 4️ Automatic Slippery Road Alert
        ("(automatic)", "⚠️ Caution! You're coming up on a slippery road. Please reduce your speed and drive carefully."),
        ("Okay, slowing down.", "Good! Watch for ice patches and maintain a safe speed."),
        # 5️ Casual Interaction / Reassurance
        ("Thanks, Navi.", "Anytime! I've got your back so you can focus on the road."),
        # 6️ Destination Reached
        ("I've reached my destination. Thank you, Navi.", "Don't thank me, thank my developers. Adam, Nigel, Jessica, and Lily.")
    ]
    
    # Just in case it gets out of bounds
    if SIMULATION_STEP >= len(dialogue):
        SIMULATION_STEP = 0
        
    user_text, ai_text = dialogue[SIMULATION_STEP]
    
    # Check if the NEXT step is an automatic prompt
    auto_delay = 0
    next_step = SIMULATION_STEP + 1
    if next_step < len(dialogue) and dialogue[next_step][0] == "(automatic)":
        auto_delay = 5000
        
    SIMULATION_STEP += 1
        
    # We skip STT and Gemini entirely to make it instant and exactly match setup!
    print(f"--- SIMULATION STEP {SIMULATION_STEP}/{len(dialogue)} ---")
    print(f"User (simulated): {user_text}")
    print(f"AI: {ai_text}")
    if auto_delay > 0:
        print(f"Next step will auto-trigger in {auto_delay}ms")
        
    audio_mp3 = text_to_speech(ai_text)

    return user_text, ai_text, audio_mp3, auto_delay

