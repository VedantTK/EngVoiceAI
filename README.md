# EngVoiceAI 🎓

**AI-powered English speaking & writing practice assistant**  
Built with FastAPI · Google Gemini · Web Speech API · Docker

---

## ✨ Features

| Feature | Details |
|---|---|
| 💬 **Chat UI** | ChatGPT-like interface with message bubbles |
| 🎤 **Voice Input** | Browser Speech-to-Text (Web Speech API) |
| 🔊 **Voice Output** | Text-to-Speech for AI replies and corrected sentences |
| ✏️ **Grammar Correction** | Instant AI feedback on every message |
| 🌙 **Dark / Light Mode** | Toggle with preference saved |
| 📊 **Session Stats** | Messages sent, corrections received, elapsed time |
| 🐳 **Docker Ready** | One command to launch the full stack |

---

## 🗂️ Project Structure

```
engvoiceai/
├── frontend/
│   ├── index.html       # Chat UI
│   ├── style.css        # Full design system (dark/light)
│   └── script.js        # Chat logic, STT, TTS, API calls
├── backend/
│   ├── main.py          # FastAPI app + Gemini integration
│   ├── requirements.txt # Python dependencies
│   └── Dockerfile       # Backend container
├── Dockerfile.frontend  # Nginx frontend container
├── docker-compose.yml   # Full stack orchestration
├── .env                 # API keys (not committed)
└── README.md
```

---

## 🚀 Quick Start

### 1. Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey)

### 2. Configure your API key

Edit the `.env` file in the project root:

```env
GEMINI_API_KEY=your_actual_api_key_here
```

### 3. Launch with Docker Compose

```bash
docker-compose up --build
```

| Service | URL |
|---|---|
| 🌐 Frontend | http://localhost:3000 |
| ⚙️ Backend API | http://localhost:8000 |
| 📄 API Docs | http://localhost:8000/docs |

### 4. Stop the application

```bash
docker-compose down
```

---

## 🧪 Running Locally (without Docker)

### Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

Open `frontend/index.html` directly in your browser, or serve it with any static server:

```bash
# Using Python
cd frontend
python -m http.server 3000
```

> **Note:** Make sure `API_BASE` in `script.js` points to `http://localhost:8000`

---

## 📡 API Reference

### `GET /`
Health check endpoint.

**Response:**
```json
{
  "status": "EngVoiceAI backend is running 🚀",
  "model": "gemini-1.5-flash"
}
```

---

### `POST /chat`
Send a message and receive an AI reply with grammar feedback.

**Request body:**
```json
{
  "message": "I goed to the market yesterday.",
  "reset_history": false
}
```

**Response:**
```json
{
  "reply": "Oh nice! What did you buy at the market?",
  "correction": "I went to the market yesterday.",
  "better_sentence": "I visited the market yesterday.",
  "reason": "'Goed' is incorrect — 'go' is an irregular verb. Its past tense is 'went'.",
  "raw_response": "..."
}
```

---

### `DELETE /chat/history`
Clear the server-side conversation history.

---

## 🤖 AI Behavior

Aria (your AI tutor) follows these rules:

1. Gives a **natural, friendly reply** (1–3 sentences)
2. Always provides structured **grammar feedback**:
   - **Correction** — the corrected sentence
   - **Better sentence** — a more natural phrasing
   - **Reason** — brief grammar/vocabulary explanation
3. Encourages learners without being harsh

---

## 🔐 Security Notes

- API keys are loaded from environment variables — **never hardcoded**
- CORS is set to `*` (all origins) for development — tighten this for production
- In production, consider adding rate limiting via a reverse proxy (e.g., Nginx or Caddy)

---

## 🌐 Browser Compatibility

| Feature | Chrome | Firefox | Safari | Edge |
|---|---|---|---|---|
| Chat UI | ✅ | ✅ | ✅ | ✅ |
| Speech-to-Text | ✅ | ❌ | ✅ | ✅ |
| Text-to-Speech | ✅ | ✅ | ✅ | ✅ |

> Speech recognition (STT) is fully supported in Chrome/Edge. Firefox users can still type.

---

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Web Speech API
- **Backend:** Python 3.11, FastAPI, Uvicorn
- **AI:** Google Gemini 1.5 Flash (`gemini-1.5-flash`)
- **Containerization:** Docker, Docker Compose, Nginx

---

## 📝 License

MIT — free to use, modify, and distribute.
