# Railway deployment

The app is a monorepo with a Next.js frontend and FastAPI backend. Keep the PostgreSQL service private. Publish the frontend; let its server-side API route contact the backend through Railway private networking. The backend stores uploaded TXT files on a private Railway volume mounted at `/data`.

## Create Railway services

In one Railway project and environment, add a PostgreSQL database and create two empty application services:

| Service | Root directory | Builder | Health check |
| --- | --- | --- | --- |
| Backend | `/backend` | Dockerfile | `/api/v1/health` |
| Frontend | `/frontend` | Dockerfile | `/` |

Railway should detect each Dockerfile from its service root. Attach a persistent volume to **Backend** at `/data`. Keep the backend at one replica while its local private volume and in-process retention task are used. Generate a public domain for **Frontend**. The backend can remain private; the frontend API route proxies requests to it server-side.

You can deploy the local folders directly with Railway CLI; a GitHub remote is not required:

```powershell
npm install --global @railway/cli
railway login
railway link
railway up ./backend --service Backend --path-as-root
railway up ./frontend --service Frontend --path-as-root
```

Create/link the Railway project and add the Postgres, Backend, and Frontend services before the two `railway up` commands. If the service names differ, use their exact names in the commands and variable references. `railway up` uploads source files and does not create a public domain by itself; generate a domain for Frontend in Railway Networking after deployment. Choose a free plan if Railway offers it for the account; usage limits and any paid-plan prompt must be reviewed before continuing.

## Backend variables

Set these on the Backend service:

| Variable | Value |
| --- | --- |
| `ENVIRONMENT` | `production` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (use the exact PostgreSQL service name) |
| `AUTH_SECRET_KEY` | A unique random secret, at least 32 characters |
| `UPLOAD_DIR` | `/data/private_uploads` |
| `FRONTEND_ORIGIN` | `https://<frontend-public-domain>` |
| `UPLOAD_LIMIT_BYTES` | `10485760` |
| `OPENROUTER_API_KEY` | Optional provider key for order extraction |
| `OPENROUTER_MODEL` | `openrouter/free` or another configured model |
| `GROQ_API_KEY` | Optional fallback provider key |
| `GROQ_MODEL` | `openai/gpt-oss-20b` or another configured model |

Generate a secret locally in PowerShell with:

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

Paste the result directly into Railway's Backend variable editor. Never put the production secret or provider keys in a repository file or in chat.

## Frontend variables

Set this on the Frontend service:

```text
BACKEND_API_URL=http://${{Backend.RAILWAY_PRIVATE_DOMAIN}}:${{Backend.PORT}}
```

Use the exact backend service name in the variable reference. The browser calls the same-origin Next.js proxy; it does not connect directly to Railway's private network.

## First deployment checks

1. Confirm the Backend and Frontend builds complete and Backend health check returns HTTP 200.
2. Open the Frontend public domain and register an account. The production PostgreSQL database starts empty; local SQLite records and WhatsApp exports are not uploaded by the deployment.
3. Test a chat import only after provider keys are configured. Check orders, payment status, and the assistant with the deployed account.
4. Confirm the backend volume is mounted at `/data` before accepting real chat uploads.

The Dockerfiles bind to Railway's injected `PORT`. The Next.js API proxy reads `BACKEND_API_URL` at runtime. PostgreSQL URLs are normalized to the installed psycopg v3 driver. The backend image runs `alembic upgrade head` before starting; future schema changes should be added as reviewed Alembic revisions.

## Product scope still outstanding

This deployment supports the working local demo features. It does not yet implement AI-extracted payment suggestions with explicit approval, durable extraction jobs with live SSE progress, audit history, or full pagination/status management. Treat this as a class demo deployment, not a production bookkeeping service.
