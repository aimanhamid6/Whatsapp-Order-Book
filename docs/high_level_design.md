# High-Level Design (HLD)
## WhatsApp Order Book

**Version:** 1.0  
**Status:** Draft for review

## 1. Purpose

WhatsApp Order Book converts WhatsApp TXT exports into structured business records. AI extracts order and payment candidates; a user reviews and approves them. Confirmed records power order management, payment tracking, analytics, and the AI Business Assistant.

## 2. Design Principles

- A user may belong to multiple businesses. Every request is scoped to an explicitly selected business.
- AI output is a suggestion; no extracted order or payment is finalized without user approval.
- The backend and database calculate balances and reports; the language model does not invent or calculate financial facts.
- Source TXT files and normalized messages are retained for six months, with earlier user-requested deletion. Identical uploads within one business return the existing import.
- OpenRouter is the primary model provider and Groq is the configured fallback for eligible provider/transient failures.
- Uploaded files are private and limited initially to 10 MB per TXT export.

## 3. System Context

```mermaid
flowchart LR
    USER[Business User] --> WEB[Next.js Web App]
    WEB -->|HTTPS REST| API[FastAPI Backend]
    WEB -->|SSE progress| API
    API --> AUTH[Authentication and Business Access]
    API --> DB[(PostgreSQL)]
    API --> FILES[Private File Storage]
    API --> JOBS[Create Processing Job]
    DB --> WORKER[Railway Worker]
    WORKER --> FILES
    WORKER --> PARSER[WhatsApp TXT Parser]
    PARSER --> GRAPH[LangGraph Workflow]
    GRAPH --> PROVIDER[LLM Provider Adapter]
    PROVIDER --> OR[OpenRouter Primary]
    PROVIDER -. eligible failure fallback .-> GROQ[Groq]
    GRAPH --> LF[Langfuse]
    GRAPH --> DB
    API --> QUERY[Assistant Query Service]
    QUERY --> DB
```

## 4. Major Components

### 4.1 Next.js Web Application

Provides registration/login, an active-business selector, dashboard, uploads, processing progress, candidate review, orders, customers, payments, analytics, and assistant UI. The browser never connects directly to PostgreSQL, private storage, model providers, or Langfuse.

### 4.2 FastAPI Backend

Provides versioned REST APIs, authentication and membership checks, upload validation, application services, candidate approval, transaction handling, job creation, and the SSE endpoint for progress updates. A separate Railway worker service claims processing jobs from PostgreSQL.

### 4.3 PostgreSQL

Stores users, businesses, memberships, imports, parsed messages, processing jobs, AI candidates, customers, products, orders, items, payments, payment allocations, payment allocation reversals, and audit events. Business-owned records include `business_id`; API authorization and database constraints prevent cross-business access and references.

### 4.4 Private File Storage and Retention

Stores original TXT files privately through a provider-neutral backend adapter. The production provider must be configured before deployment. Import metadata records the storage reference and deletion deadline. Cleanup removes source files, parsed text and unapproved candidates after six months or an earlier user request while preserving approved business records.

### 4.5 AI Processing and Observability

LangGraph coordinates parsing, order extraction, payment extraction, validation, and candidate persistence. A provider adapter calls OpenRouter first and may use Groq for eligible transient/provider failures. Each attempt records provider and model. Langfuse captures workflow diagnostics without raw conversation content by default.

### 4.6 Assistant Query Service

Maps questions to allow-listed, tenant-scoped query functions, such as listing unpaid orders or summing outstanding balances. The database returns facts; the LLM formats an explanation. Model-generated SQL is never executed.

## 5. Main Data Flows

### 5.1 Upload and extraction

1. User selects a business and uploads a TXT file no larger than 10 MB.
2. FastAPI authenticates the user, checks membership, validates the file, and stores it privately.
3. Backend creates an import and asynchronous processing job.
4. Parser normalizes messages and keeps source-line references.
5. LangGraph extracts and validates order/payment candidates.
6. UI receives live progress through Server-Sent Events (SSE); the status API remains available if the stream disconnects.
7. User reviews candidates with their supporting source messages.
8. Approval saves confirmed records transactionally.

### 5.2 Payment and balance flow

1. AI payment findings remain review candidates.
2. User confirms the amount, customer, method, date, and order allocation.
3. Backend stores the receipt and confirmed allocation(s).
4. Refunds are separate reversal entries linked to original receipts; allocated refunds also create allocation-reversal rows.
5. Unallocated receipt amounts are shown as customer credit when the customer is known.
6. Order payment status and due balance are calculated from allocations and allocation reversals. Gross sales and net sales are reported separately.
7. Cancelled orders are excluded from sales totals.

### 5.3 Assistant query

1. User asks a question in the active business context.
2. Backend maps it to a safe query function and scopes the query to that business.
3. Database returns rows or aggregates using the product’s payment and cancellation rules.
4. LLM explains the returned facts and may include record references.

## 6. Deployment View

```mermaid
flowchart TB
    GH[GitHub] --> RAIL[Railway]
    RAIL --> FE[Next.js Service]
    RAIL --> BE[FastAPI Service]
    RAIL --> WORKER[PostgreSQL-backed Worker]
    RAIL --> PG[(Railway PostgreSQL)]
    BE --> FS[Private File Storage]
    BE --> PG
    WORKER --> PG
    BE --> OR[OpenRouter]
    BE -. fallback .-> GR[Groq]
    BE --> LF[Langfuse]
    WORKER --> OR
    WORKER -. fallback .-> GR
    WORKER --> LF
```

Railway hosts the frontend, API, worker, and production PostgreSQL. Environment secrets hold database credentials, authentication secrets, provider keys, and Langfuse keys. Docker, Docker Compose, and Render are not part of this deployment design.

## 7. Security, Reliability, and Performance

- Authenticate every protected request and verify membership in the selected business.
- Keep uploads private, validate TXT content, and enforce the configurable 10 MB initial limit.
- Process jobs asynchronously; expose progress via SSE and durable job status via REST.
- A PostgreSQL-backed Railway worker claims queued jobs with row locks and recoverable leases; Redis is not required for MVP.
- Make approval transactional and safe to retry.
- Keep provider credentials server-side and exclude raw chat text from routine logs/traces.
- Archive orders, customers, and products reversibly by default.
- Retain source chats for six months; earlier deletion must remove source files and parsed text but preserve approved business records.
- Initial target: valid exports up to 10 MB reach review-ready within five minutes under normal service/provider conditions. Validate during MVP trials; provider outages are excluded.
- Gross sales exclude cancelled orders; net sales subtract refunds reversing order allocations. Refunds from unallocated credit reduce net received payments, not sales.
