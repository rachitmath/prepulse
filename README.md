# PrepPulse AI — AI Mock Interview & Career Prep SaaS

<p align="center">
  <strong>Practice real-world technical interviews in a Google Meet / Zoom-style studio with a voice-enabled, screen-aware AI interviewer.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Angular-22-dd0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular" />
  <img src="https://img.shields.io/badge/NestJS-12-e0234e?style=for-the-badge&logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169e1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Gemini_AI-Multimodal-4285f4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini AI" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
</p>

---

## Overview

**PrepPulse AI** is a full-stack SaaS interview preparation platform built with **Angular**, **NestJS**, **PostgreSQL**, and **Google Gemini (`@google/genai`)**.

Candidates upload their resume (PDF, DOCX, TXT, or pasted text), select a target job profile, join a **Google Meet / Zoom-inspired interview room** with live webcam & screen sharing, answer tailored questions hands-free via voice auto-submit, and receive an actionable **readiness scorecard** with prioritized topics to study next.

---

## Screenshots

### 1. SaaS Landing & Authentication
> JWT-secured sign in / sign up plus a one-click **Demo Account** for instant exploration.

![Auth & Landing](docs/screenshots/01-auth.png)

### 2. Resume Analysis & Job Profile Setup
> Drag-and-drop PDF/DOCX/TXT resume parsing with AI skill extraction, 8 seeded job profiles (+ custom role builder), and interview history.

![Setup & Dashboard](docs/screenshots/02-dashboard.png)

### 3. Live Google Meet / Zoom AI Interview Room
> Full-viewport call experience featuring pre-join green room, gallery & screen-presentation layouts, AI voice synthesis, live captions (`CC`), hands-free silence auto-submit, and a collapsible scored transcript drawer.

![Live Interview Room](docs/screenshots/03-interview-room.png)

### 4. Post-Interview Scorecard & Study Roadmap
> Overall readiness ring (`0–100`), 4-category breakdown (`Technical Depth`, `Communication`, `Problem Solving`, `Role Fit`), key strengths, and prioritized **Topics You Should Prepare**.

![Post-Interview Report](docs/screenshots/04-report.png)

---

## Key Features

- **Multi-Industry Support (16 Seeded Tracks + Custom Roles)**: Ready out-of-the-box for **Engineering/Tech**, **Finance**, **Marketing**, **Sales**, **HR**, **UI/UX Design**, **Consulting**, **Operations**, and **Healthcare**, with domain-aware interviewer personas and dynamic report labels.
- **Resume-Aware AI Questioning & Anti-Repeat Memory**: Extracts raw text from `.pdf` (`pdf-parse`), `.docx` (`mammoth`), and `.txt`/`.md` files, and rotates focus areas and interview angles while avoiding previously asked questions across sessions.
- **Adaptive Expertise & Tone Confidence Tracking**: Start at **Beginner**, **Intermediate**, or **Professional**. Combines `Web Audio API` microphone prosody metrics (vocal energy, fluency, speaking pace, hedging detection) with LLM evaluation to step difficulty up gradually (`Beginner → Intermediate → Professional → Expert`) as you answer confidently.
- **Google Meet / Zoom Call Experience**:
  - **Pre-Join Lobby**: Preview webcam, microphone, and screen share before joining.
  - **Dynamic Layouts**: 50/50 gallery view by default, automatically switching to a spotlight presentation layout when you share your screen (`getDisplayMedia`).
  - **Human Neural AI Voice & Hands-Free Turn-Taking**: Synthesizes natural neural speech via `POST /api/ai/tts` (`en-US-AvaNeural` + optional ElevenLabs, with browser fallback), opens your microphone automatically (`SpeechRecognition`), displays live closed captions, and auto-submits after an adjustable pause (`6s` default, configurable `4s–12s` in-call).
  - **Multimodal Screen Context**: Captures lightweight JPEG snapshots of your shared screen when answering so Gemini can inspect code, diagrams, or slides you present.
- **Instant Coaching & Final Evaluation**: Every response is scored (`0–100`) with a coaching note, followed by a comprehensive end-of-interview report persisted in PostgreSQL.
- **Smart Demo Fallback**: Works out-of-the-box with `GEMINI_API_KEY`, and gracefully falls back to a deterministic Demo AI mode when no API key is configured.

---

## Architecture

```mermaid
flowchart LR
    A["Angular 22 SPA<br/>(Signals, WebRTC Media, Web Speech API)"] -->|"/api (HTTP + JWT)"| B["NestJS 12 REST API<br/>(Auth, Resumes, JobProfiles, Interviews)"]
    B -->|"TypeORM"| C[("PostgreSQL 16")]
    B -->|"@google/genai<br/>(Text + Screen JPEG)"| D["Google Gemini API"]
```

### Repository Structure

```text
interview-prep/
├── backend/                  # NestJS 12 ESM API (TypeORM, Passport JWT, Multer, @google/genai)
│   ├── src/
│   │   ├── ai/               # Gemini + smart Demo AI service & unit tests
│   │   ├── auth/             # JWT authentication & guards
│   │   ├── entities/         # TypeORM PostgreSQL entities
│   │   ├── interviews/       # Interview lifecycle, turn scoring & final reports
│   │   ├── job-profiles/     # Seeded & custom job profile tracks
│   │   └── resumes/          # PDF / DOCX / TXT upload & parsing
├── frontend/                 # Angular 22 standalone SPA (Signals, SCSS, dev proxy)
│   └── src/app/
│       ├── core/             # Auth guard/interceptor, API & Web Speech services
│       ├── pages/            # Auth, Dashboard, Meet-style Interview Room, Report
│       └── shared/           # Navigation bar
├── docs/screenshots/         # Portfolio UI screenshots
├── docker-compose.yml        # PostgreSQL 16 container setup
└── .env.example              # Environment template
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 22`
- **PostgreSQL 16** (local install or **Docker Desktop**)
- *(Optional)* **Google Gemini API Key** (`GEMINI_API_KEY`)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/rachitmath/prepulse.git
cd prepulse
cp .env.example .env
```

Edit `.env` to add your `GEMINI_API_KEY` (leave blank to run in Demo AI mode) and customize `JWT_SECRET` for production.

### 2. Start PostgreSQL

Using Docker Compose:
```bash
docker compose up -d
```
*(The NestJS backend also checks and creates the `interview_prep` database automatically on startup if PostgreSQL is already running locally on port `5432`.)*

### 3. Start the NestJS Backend

```bash
cd backend
npm install
npm run start:dev
```
API runs at `http://localhost:3000/api` (`GET /api/health` verifies PostgreSQL + active AI provider mode).

### 4. Start the Angular Frontend

```bash
cd frontend
npm install
npm start
```
Open `http://localhost:4200` in **Chrome** or **Edge** (recommended for Web Speech Recognition + screen/camera capture).

---

## Deployment

### Option A: Render Blueprint (`render.yaml`)
1. Push this repository to GitHub and create a new **Blueprint** in Render pointing to [render.yaml](render.yaml).
2. Set `GEMINI_API_KEY`, `FRONTEND_URL` (your `preppulse-web` URL) on `preppulse-api`, and `API_URL` (your `preppulse-api` URL) on `preppulse-web`.

### Option B: Full-Stack Production Docker Compose
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
Serves the Angular SPA + Nginx `/api` proxy on `http://localhost` (port `80`), connected to the NestJS container and PostgreSQL 16.

### Option C: Split Hosting (Vercel Frontend + Render/Railway Backend)
1. Deploy `backend/` as a Node web service (`npm ci && npm run build`, start `node dist/main.js`) with `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `FRONTEND_URL`, and `GEMINI_API_KEY`.
2. Deploy `frontend/` on Vercel (Root Directory: `frontend`, Output Directory: `dist/frontend/browser`, SPA routing configured in [frontend/vercel.json](frontend/vercel.json)) and inject your backend URL into `public/config.js`:
   ```bash
   echo "window.__PREPPULSE_API_URL__='https://your-backend-url';" > public/config.js && npm run build
   ```

---

## Testing & Verification

```bash
# Backend build, lint, and unit tests
cd backend
npm run build
npm run lint
npm test

# Frontend production build and unit tests
cd frontend
npm run build
npm test -- --watch=false
```

---

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service, PostgreSQL, and AI mode health check |
| `POST` | `/api/auth/register` | Create account & receive JWT |
| `POST` | `/api/auth/login` | Sign in & receive JWT |
| `GET` | `/api/job-profiles` | List seeded & custom job profiles |
| `POST` | `/api/resumes/upload` | Upload PDF/DOCX/TXT or paste resume text |
| `POST` | `/api/ai/tts` | Synthesize natural neural MP3 voice for interviewer speech |
| `POST` | `/api/interviews` | Create a new mock interview session |
| `POST` | `/api/interviews/:id/start` | Start interview & generate opening question |
| `POST` | `/api/interviews/:id/respond` | Submit answer (+ screen snapshot) & get next question |
| `POST` | `/api/interviews/:id/finish` | Generate final score & study roadmap |
