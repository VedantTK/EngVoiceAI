"""
EngVoiceAI - English Speaking Practice Backend
FastAPI application powered by Google Gemini AI
"""

import os
import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import google.generativeai as genai

# ── Load environment variables ─────────────────────────────────────────────────
load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY is not set. Please check your .env file.")

# ── Configure Gemini ───────────────────────────────────────────────────────────
genai.configure(api_key=GEMINI_API_KEY)

# Use gemini-2.0-flash-lite for free-tier friendly responses
model = genai.GenerativeModel(
    model_name="gemini-2.5-flash",
    system_instruction="""You are a friendly, encouraging English language tutor named "Aria".
Your role is to help non-native English speakers improve their conversational skills.

RULES:
1. Always respond in a warm, supportive tone.
2. Keep your NATURAL REPLY short and engaging (1–3 sentences max).
3. After the natural reply, always provide feedback in EXACTLY this format:

---
Correction: [rewrite the user's sentence correctly, or write "Your sentence is correct!" if no error]
Better sentence: [a more natural or advanced way to say the same thing]
Reason: [brief explanation of the grammar or vocabulary improvement]
---

4. If the user's English is perfect, still suggest a more natural phrasing.
5. Stay on conversational topics. If asked about grammar rules, explain briefly with an example.
6. Never be harsh or discouraging."""
)

# ── Logging ────────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("engvoiceai")

# ── FastAPI App ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="EngVoiceAI API",
    description="AI-powered English speaking practice assistant",
    version="1.0.0",
)

# ── CORS Middleware ────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # Tighten this in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── In-memory conversation history (per server session) ───────────────────────
conversation_history: list[dict] = []

# ── Pydantic Models ────────────────────────────────────────────────────────────
class ChatRequest(BaseModel):
    message: str
    reset_history: bool = False


class ChatResponse(BaseModel):
    reply: str
    correction: str
    better_sentence: str
    reason: str
    raw_response: str


class HealthResponse(BaseModel):
    status: str
    model: str


# ── Helper: parse Gemini structured response ──────────────────────────────────
def parse_response(raw: str) -> dict:
    """
    Parse the structured Gemini response into components.
    Expected markers: Correction:, Better sentence:, Reason:
    """
    correction = "—"
    better_sentence = "—"
    reason = "—"

    # Split on the horizontal rule separator
    parts = raw.split("---")
    natural_reply = parts[0].strip() if parts else raw.strip()

    if len(parts) >= 2:
        feedback_block = parts[1].strip()
        lines = feedback_block.splitlines()
        for line in lines:
            line = line.strip()
            if line.lower().startswith("correction:"):
                correction = line[len("correction:"):].strip()
            elif line.lower().startswith("better sentence:"):
                better_sentence = line[len("better sentence:"):].strip()
            elif line.lower().startswith("reason:"):
                reason = line[len("reason:"):].strip()

    return {
        "reply": natural_reply,
        "correction": correction,
        "better_sentence": better_sentence,
        "reason": reason,
    }


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.get("/", response_model=HealthResponse)
async def health_check():
    return {"status": "EngVoiceAI backend is running 🚀", "model": "gemini-2.0-flash-lite"}


@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    global conversation_history

    if not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    logger.info(f"User message: {request.message}")

    # Optionally reset conversation history
    if request.reset_history:
        conversation_history = []
        logger.info("Conversation history reset.")

    try:
        # Build chat session with history
        chat_session = model.start_chat(history=conversation_history)

        # Send user message
        response = chat_session.send_message(request.message)
        raw_text = response.text

        logger.info(f"Gemini raw response: {raw_text}")

        # Update in-memory history
        conversation_history = chat_session.history

        # Parse structured response
        parsed = parse_response(raw_text)
        parsed["raw_response"] = raw_text

        return ChatResponse(**parsed)

    except genai.types.generation_types.StopCandidateException as e:
        logger.error(f"Gemini stop candidate error: {e}")
        raise HTTPException(status_code=500, detail="AI response was blocked. Please rephrase your message.")
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")


@app.delete("/chat/history")
async def clear_history():
    """Clear the conversation history."""
    global conversation_history
    conversation_history = []
    return {"status": "Conversation history cleared."}
