import google.generativeai as genai
import os

API_KEY = "AIzaSyCdEXahu29yK-rNZOWhgwrWpeQYl2QBVO4"
genai.configure(api_key=API_KEY)

try:
    print("Testing Gemini 1.5 Flash...")
    model = genai.GenerativeModel("gemini-1.5-flash")
    response = model.generate_content("Hello, can you hear me?")
    print(f"Success! Response: {response.text}")
except Exception as e:
    print(f"Error: {e}")
