import google.generativeai as genai
import os
from fastapi import HTTPException

# Configure API Key
API_KEY = "AIzaSyCdEXahu29yK-rNZOWhgwrWpeQYl2QBVO4"
genai.configure(api_key=API_KEY)

# Rotation List (Priority Order)
MODEL_ROTATION = [
    "gemini-2.5-flash", 
    "gemini-2.0-flash",
    "gemini-2.5-pro"
]

def generate_chat_response(user_message: str):
    last_error = None

    for model_name in MODEL_ROTATION:
        try:
            print(f"Attempting response with model: {model_name}")
            model = genai.GenerativeModel(model_name)
            
            # System instruction
            context = (
                "You are an Emergency Response Assistant. "
                "Capabilities:\n"
                "1. ROUTING: If user says 'Take me from A to B', append '[ROUTE: A | B]'. "
                "CRITICAL: You must resolve generic terms like 'nearest hospital' to a SPECIFIC real place name in Prince George's County (e.g., 'UM Capital Region Medical Center'). "
                "Do not output '[ROUTE: nearest hospital]', that will fail. "
                "Example: User 'from 15000 dunleigh dr to nearest hospital' -> '[ROUTE: 15000 Dunleigh Dr | UM Capital Region Medical Center]'.\n"
                "2. POTHOLES: If user says 'Show potholes' or 'Show potholes in [Location]', append '[FILTER_POTHOLES: Location]' (use 'ALL' if no location).\n"
                "3. HIDE POTHOLES: If user says 'Hide potholes', append '[HIDE_POTHOLES]'.\n"
                "Keep answers concise. Do not explain the tags, just append them."
                f"\n\nUser: {user_message}"
            )

            response = model.generate_content(context)
            
            if response.text:
                return {"response": response.text, "model_used": model_name}
                
        except Exception as e:
            print(f"Model {model_name} failed: {e}")
            last_error = e
            continue # Try next model

    # If all fail
    if last_error:
        print(f"All models failed. Last error: {last_error}")
        raise HTTPException(status_code=503, detail=str(last_error))
    raise HTTPException(status_code=503, detail="Unknown error")
