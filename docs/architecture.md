# System Architecture Overview
## WhatsApp Order Book

**Version:** 1.0  
**Status:** Implementation baseline

This file is the short architecture index for the project. Detailed system architecture is in [High-Level Design](high_level_design.md); implementation modules, APIs, workflows and data rules are in [Low-Level Design](low_level_design.md). Product behavior is defined in [Product Requirements](product_requirements.md), technical constraints in [Technical Requirements](technical_requirements.md), and relational entities in [Backend Schema](backend_schema.md).

## System at a glance

```mermaid
flowchart LR
    USER[Business User] --> WEB[Next.js]
    WEB --> API[FastAPI]
    WEB -->|SSE| API
    API --> DB[(Railway PostgreSQL)]
    API --> STORE[Private File Storage]
    API --> WORKER[Railway Worker]
    WORKER --> DB
    WORKER --> GRAPH[LangGraph]
    GRAPH --> OR[OpenRouter Primary]
    GRAPH -. eligible provider failure .-> GROQ[Groq Fallback]
    GRAPH --> LF[Langfuse]
```

## Agreed runtime decisions

- Frontend: Next.js App Router and TypeScript.
- Backend: FastAPI, Python, Pydantic, SQLAlchemy and Alembic.
- Database: PostgreSQL.
- AI orchestration: LangGraph; OpenRouter primary, Groq fallback; Langfuse tracing.
- Hosting: Railway for frontend, API, worker and PostgreSQL.
- Background work: separate Railway worker claims durable jobs from PostgreSQL. Redis is not required for MVP.
- Processing progress: Server-Sent Events (SSE), with REST status as the durable fallback.
- Uploads: private TXT storage, 10 MB initial limit, six-month retention; user may request earlier deletion.

## Core data and access rules

- Users may belong to multiple businesses and select an active business context.
- Every business-owned read and write is scoped to that selected membership.
- AI output remains a candidate until user review and approval.
- Confirmed financial records are append-only. Refunds and corrections use linked reversals; order balances derive from payment allocations and reversals.
- Cancelled orders do not count toward sales. Reports show gross sales, refunds, net sales and net received payments separately.
- The assistant uses allow-listed, business-scoped database query functions; it never executes model-generated SQL.

## Deployment boundaries

The browser communicates only with FastAPI. Provider keys, database credentials and Langfuse credentials remain server-side in Railway environment secrets. Docker, Docker Compose and Render are not part of the selected deployment setup.
