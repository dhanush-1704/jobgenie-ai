# JobGenie Web

Next.js 16 frontend for the JobGenie AI career workspace.

## Local development

~~~bash
cp .env.example .env.local
npm ci
npm run dev
~~~

Open http://localhost:3000.

Set NEXT_PUBLIC_API_URL to the origin of the FastAPI service. The default is http://localhost:8000.

## Validation

~~~bash
npm run lint
npm run build
~~~

## Deployment

Import the repository into Vercel and set the project Root Directory to apps/web. Configure NEXT_PUBLIC_API_URL with the deployed FastAPI API origin. Configure the API CORS_ORIGINS variable with the exact Vercel production/preview origins that should be allowed.
