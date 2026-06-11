# AI Resume Analyser ✦

[![Frontend: Vercel](https://img.shields.io/badge/Frontend-Vercel-black?style=flat-square&logo=vercel)](https://vercel.com)
[![Backend: Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=flat-square&logo=render)](https://render.com)
[![Core Engine: Gemini AI Pro](https://img.shields.io/badge/Core%20Engine-Gemini%20AI%20Pro-4285F4?style=flat-square&logo=google-gemini)](https://deepmind.google/technologies/gemini/)

---

## 1. Executive Project Overview

The **AI Resume Analyser** is an intelligent, high-contrast, ATS-compatible application that cross-examines resumes against target job descriptions. In today's recruitment landscape, resumes must navigate automated Applicant Tracking Systems (ATS) before reaching human eyes. This tool bridges that gap by allowing candidates to optimize their profiles before submission.

By parsing unstructured PDF data semantically, the application translates complex document formats into raw, normalized text. This extracted text is then cross-examined against target job descriptions using Google Gemini models. Rather than relying on simple, exact keyword match scoring, the analyser maps contextual core competency alignment, extracts target professional titles, calculates an overall match score, and generates actionable, structured feedback to bypass automated filter algorithms.

---

## 2. Microservices Architecture

The application adopts a decoupled, split-layer **microservices architecture** designed for high availability, security, and hosting efficiency:

```mermaid
graph TD
    User([User Browser]) -->|Loads Static Assets| Vercel[Vercel CDN static tier]
    User -->|POST /api/analyze| Render[Render Container backend tier]
    Render -->|JSON Schema API| Gemini[Google Gemini API]
    
    subgraph Client Tier (Vercel)
        Vercel --> HTML[index.html]
        Vercel --> CSS[style.css]
        Vercel --> JS[app.js]
    end
    
    subgraph Server Tier (Render)
        Render --> FastAPI[FastAPI App]
        FastAPI --> PyPDF[PyPDF Extractor]
    end
```

### Why this split-layer architecture was selected:
1. **Scalability & Cost Efficiency**: The static user interface is served instantly via Vercel's global edge network (CDN), guaranteeing fast page loads and minimal resource consumption. High-compute operations (such as processing binary PDF files and interacting with external Gemini endpoints) are offloaded to Render.
2. **Security**: Sensitive data processing, file validation, and API authentication secrets (such as `GEMINI_API_KEY`) remain securely hidden inside the Render backend environment container rather than being exposed to the client browser.
3. **Decoupled API Routing**: Separation allows independent deployment lifecycles. Local environments route requests to `127.0.0.1:8000`, while production requests point directly to the live Render backend microservice.

---

## 3. Technical Stack

| Tier | Component | Technology | Description |
| :--- | :--- | :--- | :--- |
| **Client Tier** | Client Interface | **HTML5 / Tailwind / JS** | Serves as the UI/UX layer. Renders a responsive glassmorphic layout, manages theme state, handles async fetch requests, and caches evaluation history. |
| **Server Tier** | Web Service & Parser | **FastAPI / Uvicorn / PyPDF** | Runs isolated backend container processes. Parses uploaded PDF binary structures, validates file inputs, and exposes RESTful API endpoints. |
| **Intelligence Layer** | AI Inference Engine | **Google GenAI** | Leverages the native Google GenAI SDK and Gemini API models (`gemini-2.5-flash` with fallbacks) to execute semantic evaluation under structured schema rules. |

---

## 4. Core Features

- **Dynamic Client-Side Caching (LocalStorage)**: Logs evaluation history records (caps at 20 entries) directly inside client-side `LocalStorage` including target roles, dates, and scores. Allows instant reloading of past analyses.
- **Real-Time Match Gauge**: Renders an animated SVG matching score circle that counts up dynamically on load.
- **Missing Keyword Pill Selectors**: Automatically parses missing skills and formats them into orange-tinted pill badges with dark borders for instant visual audit feedback.
- **Full Theme Synchronization**: Symmetrically aligned navigation controls that persist Light/Dark mode themes across browser reloads without layout flicker.

---

## 5. Local Setup & Installation

Get a local instance running on your machine by following these instructions:

### Prerequisites
- Python 3.10+
- A Google Gemini API Key

### Step 1: Clone and Prepare Virtual Environment
Open your terminal in the project root directory and run:
```bash
python3 -m venv venv
source venv/bin/activate
```

### Step 2: Install Server Dependencies
```bash
pip install -r backend/requirements.txt
```

### Step 3: Set Environment Variables
Expose your Google Gemini API Key in your shell terminal:
```bash
export GEMINI_API_KEY="your-gemini-api-key-here"
```

### Step 4: Run the Development Server
Launch the native FastAPI/Uvicorn server:
```bash
uvicorn backend.main:app --reload
```
The server will start up on: `http://127.0.0.1:8000/`

### Step 5: Run the Frontend
Since the backend API runs on port 8000, serve the static frontend folder using any local HTTP static server or by launching directly from the browser:
```bash
python3 -m http.server 3000 --directory frontend
```
Then visit `http://127.0.0.1:3000` in your web browser. The application will automatically route request payloads to your local backend at port 8000!
