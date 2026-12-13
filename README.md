# JobGenie AI — Career Copilot

JobGenie AI is a personal workspace for managing a job search. It brings resume storage, job tracking, resume-to-job comparison, and AI-assisted resume extraction into one place.

## What works in this MVP

- Email/password registration and JWT-based sign-in.
- Private resume library with PDF and DOCX uploads.
- Job tracker for saving job descriptions and required skills.
- Resume-to-job comparison with a transparent heuristic score, skill gaps, and next-step suggestions.
- Optional resume extraction through Gemini API or a locally hosted Ollama model.
- Responsive Next.js dashboard and FastAPI API.

> The match score is an explanatory heuristic, not a commercial ATS score or a prediction of hiring outcomes. Users should verify every suggestion and only claim skills they genuinely have.

## Architecture

- **Web:** Next.js 16, React 19, TypeScript.
- **API:** FastAPI, Pydantic, SQLAlchemy.
- **Database:** PostgreSQL in production; SQLite can be used for local development.
- **Resume parsing:** Gemini API when GEMINI_API_KEY is configured; otherwise local Ollama.
- **Migrations:** Alembic.

## Run locally

### 1. Start the API

~~~bash
cd apps/api
cp .env.example .env
# Edit SECRET_KEY. For AI resume parsing, add GEMINI_API_KEY.
uv sync --frozen --no-install-project
uv run alembic upgrade head
uv run uvicorn src.main:app --reload --port 8000
~~~

The API docs are at http://localhost:8000/docs.

For a local Ollama setup instead of Gemini, install Ollama, pull the configured model (default: llama3:latest), and ensure the API process can reach it. For a hosted API deployment, use Gemini rather than a localhost Ollama instance.

### 2. Start the web app

In another terminal:

~~~bash
cd apps/web
cp .env.example .env.local
npm ci
npm run dev
~~~

Open http://localhost:3000.

## Deploy

Recommended split deployment:

1. **Database:** create a managed PostgreSQL database.
2. **API:** deploy apps/api to Render (or another Python host). Install dependencies with uv sync --frozen --no-install-project; start with uv run uvicorn src.main:app --host 0.0.0.0 --port $PORT. Run migrations with uv run alembic upgrade head from apps/api.
3. **Persistent resume storage:** set UPLOAD_DIR to a persistent disk mount, for example /var/data/resumes, and attach a persistent disk at /var/data. The default local filesystem is not durable on ephemeral hosting. For multiple API instances, replace local disk storage with private object storage.
4. **Web:** import the repository into Vercel and set the project Root Directory to apps/web. Add NEXT_PUBLIC_API_URL with the deployed API origin, for example https://your-api.example.com.
5. **API environment:** set DATABASE_URL, a long random SECRET_KEY, CORS_ORIGINS to the exact deployed frontend origin(s), UPLOAD_DIR to persistent storage, and GEMINI_API_KEY for hosted resume parsing.

Never commit real API keys, database credentials, JWT secrets, or uploaded resumes.

## Environment variables

See API environment example (apps/api/.env.example) and web environment example (apps/web/.env.example).

## Current limitations

- The first release supports manual job entry; job-board scraping and automatic applications are not included.
- Resume parsing requires Gemini credentials or an Ollama service reachable by the API. Upload still succeeds if parsing is unavailable, but matching quality will be limited until the resume has structured data.
- Resume files are stored on the configured filesystem. Production must use a persistent disk or private object storage.
- The current matcher is deterministic and explainable. It is not a trained ranking model and should not be represented as a certified ATS simulator.
- Cover-letter generation, resume rewriting, interview preparation, and application reminders are future milestones.

## License

No license has been added yet. All rights remain with the repository owner unless a license is explicitly added.
