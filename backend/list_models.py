import google.generativeai as genai
import os

API_KEY = "AIzaSyCdEXahu29yK-rNZOWhgwrWpeQYl2QBVO4"
genai.configure(api_key=API_KEY)

try:
    print("Listing available models...")
    for m in genai.list_models():
        if 'generateContent' in m.supported_generation_methods:
            print(m.name)
except Exception as e:
    print(f"Error: {e}")
