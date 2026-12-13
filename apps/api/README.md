# JobGenie API

FastAPI service for authentication, resume management, job tracking, and resume-to-job matching.

## Local setup

~~~bash
cp .env.example .env
uv sync --frozen --no-install-project
uv run alembic upgrade head
uv run uvicorn src.main:app --reload --port 8000
~~~

Open /docs for the interactive API documentation.

## Required environment

- DATABASE_URL: SQLAlchemy database URL. SQLite is supported locally; PostgreSQL URLs are normalized to the installed psycopg v3 driver.
- SECRET_KEY: long random JWT signing secret.
- CORS_ORIGINS: comma-separated exact frontend origins.
- UPLOAD_DIR: resume storage directory. Use a persistent volume in production.
- GEMINI_API_KEY: optional hosted resume parsing. If omitted, the parser tries local Ollama.
- GEMINI_MODEL: defaults to gemini-2.5-flash.
- OLLAMA_MODEL: defaults to llama3:latest.

## Production notes

Run Alembic migrations before serving traffic:

~~~bash
uv run alembic upgrade head
~~~

Start the service with:

~~~bash
uv run uvicorn src.main:app --host 0.0.0.0 --port $PORT
~~~

Do not use an ephemeral filesystem for resume uploads. Attach persistent storage and point UPLOAD_DIR at its mount path, or implement private object storage before scaling to multiple API instances. Set CORS_ORIGINS to the exact Vercel/custom-domain origins; do not use a wildcard in production.
