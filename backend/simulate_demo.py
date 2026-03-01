import time
import os
import sys

# Try to import text_to_speech from the existing voice module
try:
    from voice import text_to_speech
    tts_available = True
except ImportError:
    tts_available = False
    print("Warning: Could not import text_to_speech from voice.py. Running text-only mode.")

def run_simulation():
    dialogue = [
        ("User", "yo navi"),
        ("System", "Hi, ready to help."),
        ("User", "how are the roads today?"),
        ("System", "It rained an hour ago so roads may be slippery. Be cautious."),
        ("User", "thanks"),
        ("System", "You're welcome! Drive safe.")
    ]

    print("\n" + "="*50)
    print(" ROADGUARDIAN AI: PRE-RECORDED DEMO SIMULATION ")
    print("="*50 + "\n")
    
    for i, (speaker, text) in enumerate(dialogue):
        print(f"[{speaker}] {text}")
        
        if speaker == "System" and tts_available:
            print("  -> Generating audio response via ElevenLabs...")
            try:
                audio_bytes = text_to_speech(text)
                filename = f"demo_audio_{i}.mp3"
                with open(filename, "wb") as f:
                    f.write(audio_bytes)
                print(f"  -> Saved and playing: {filename}")
                
                # Automatically play the audio on Windows
                if os.name == 'nt':
                     os.startfile(filename)
                     
                # Sleep based on estimated length of text so they don't overlap
                time.sleep(max(2, len(text) * 0.1))
            except Exception as e:
                print(f"  -> [TTS Error: Make sure your ELEVEN_API_KEY is properly set in .env] {e}")
                time.sleep(2)
        else:
            # Simulate natural delay for User speaking or System processing
            time.sleep(2)

    print("\n" + "="*50)
    print(" SIMULATION COMPLETE ")
    print("="*50 + "\n")

if __name__ == "__main__":
    run_simulation()
