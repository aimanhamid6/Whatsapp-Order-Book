# WhatsApp Order Book

## Start locally

Use two PowerShell terminals from the project root.

### Backend API

```powershell
Set-Location backend
Copy-Item .env.example .env
uv run fastapi dev src/backend/main.py --host 127.0.0.1 --port 8000
```

API docs: <http://127.0.0.1:8000/docs>

### Frontend

```powershell
Set-Location frontend
Copy-Item .env.local.example .env.local
npm run dev
```

App: <http://localhost:3000>

## Current implementation

- Account registration, login, logout token revocation, and business membership checks protect business APIs.
- A default `My Business` workspace is created on first backend start.
- TXT imports (up to 10 MB) are parsed and saved to a local SQLite database.
- Original chat files are kept in `backend/data/private_uploads`; each import records a six-month deletion date.
- The dashboard lists imports for the selected business and shows a message preview.
- Re-importing an identical file into the same business returns the existing import.
- The **Delete** action removes a selected import, its local source TXT, parsed messages, and unapproved AI suggestions.
- **Extract orders** sends the latest 100 messages (bounded to 18,000 prompt characters) to OpenRouter first and Groq on failure, after a confirmation prompt.
- AI results are stored as `needs_review` candidates with linked source messages. Users can correct the draft, confirm it into a saved order, or reject it.
- Confirmed orders appear in the Orders page and dashboard count. Approval is transactional and safe to repeat; deleting the source import preserves confirmed order data.
- The Orders page can record manually confirmed payments, calculate paid and remaining balances, and reject payments larger than the outstanding order amount.
- The default OpenRouter model is `openrouter/free`; the Groq fallback model is configurable with `GROQ_MODEL`.

For the local demo, SQLite needs no separate database server. `.env.example` uses SQLite by default. PostgreSQL can be enabled by setting `DATABASE_URL` to a PostgreSQL connection string.

The current local project includes account registration/login, business-scoped access, chat import and order extraction, editable human review, confirmed orders, customer records, manual payments and refunds, dashboard totals, and a business assistant that answers supported questions from confirmed database records. Uploaded files and message evidence are removed after six months by the backend cleanup task, and users can delete an import earlier. Run frontend checks with `npm run lint` and `npm run build` from `frontend`; run the backend with the commands above.

## AI Supervisor and agents

The Business Assistant uses a LangGraph Supervisor to route each question to one of two specialized agents. The Order Lookup Agent searches confirmed records with a tenant-scoped database tool. The Business Insights Agent reads sales, received payments, or outstanding balances through a separate read-only tool. Both return record evidence with their answer; they cannot write or approve financial records.

```mermaid
flowchart LR
    U[Business user] --> UI[Next.js chat UI]
    UI -->|question + thread_id| API[FastAPI /assistant/messages]
    API --> SUP[LangGraph Supervisor]
    SUP -->|orders, customer, item| OL[Order Lookup Agent]
    SUP -->|sales, payments, balance| BI[Business Insights Agent]
    OL --> OT[search_confirmed_orders tool]
    BI --> MT[get_business_metrics tool]
    OT --> DB[(PostgreSQL / SQLite)]
    MT --> DB
    OL --> API
    BI --> API
    API -->|answer, evidence, agent route| UI
    SUP -. conversation state .-> CP[LangGraph MemorySaver checkpointer]
```

The graph uses a checkpointer and a browser-persisted thread ID scoped to the signed-in user and business. Checkpoint data is in memory and resets when the backend process restarts. If `OPENROUTER_API_KEY` or `GROQ_API_KEY` is configured, the supervisor and agents use that provider; safe intent routing and database tools remain available when a model provider is unavailable.

Sample prompts:

- “Show recent orders for Ayesha.”
- “How much is still due?”
- “What are net sales and payments received?”
- “Find the order containing blue fabric.”

Railway deployment steps and environment settings are in [docs/railway-deployment.md](docs/railway-deployment.md). The Railway deployment files use PostgreSQL and a private persistent backend volume. Do not commit local `.env` files, database files, or WhatsApp exports.

Remaining documented product work includes AI-extracted payment suggestions with explicit review, durable background processing with live SSE progress, audit history, and broader pagination/status management. The assistant currently supports a small set of verified order/payment summaries. Provider model and free-tier availability can change.
