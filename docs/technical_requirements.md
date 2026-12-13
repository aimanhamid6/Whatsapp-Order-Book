# Technical Requirements Document (TRD)
## WhatsApp Order Book

**Version:** 1.0  
**Status:** Implementation baseline  
**Product type:** AI-assisted order management web application

## 1. Project Overview

WhatsApp Order Book helps small businesses turn exported WhatsApp TXT chats into structured customers, orders, order items, and payment records. It supports Roman Urdu, Urdu, English, and mixed-language conversations. Users review and correct AI-generated suggestions before approving them as business records. A business assistant answers questions using verified database records.

## 2. Objectives

The system must:

1. Accept and parse WhatsApp TXT exports.
2. Extract potential customers, orders, items, amounts, and payments from conversations.
3. Preserve source-message references so users can check why a field was suggested.
4. Require human review before AI suggestions become confirmed orders or payments.
5. Track order totals, received payments, and remaining balances consistently.
6. Provide searchable order and customer records, dashboard metrics, and business queries.
7. Protect each business's data from access by other businesses.

## 3. MVP Scope

### Included

- User registration, login, and protected access.
- WhatsApp TXT upload, validation, parsing, and processing status.
- AI-assisted order and payment extraction.
- Review, correction, approval, rejection, and duplicate marking for extracted candidates.
- Customer, order, order-item, and payment management.
- Payment filters for unpaid, partially paid, and paid orders.
- Basic dashboard and database-backed AI assistant.
- AI tracing and workflow monitoring with Langfuse.

### Deferred

- Direct WhatsApp Business API integration.
- Voice transcription, image/OCR, and receipt extraction.
- Automatic payment verification and payment reminders.
- Inventory management, forecasting, and advanced analytics.
- PDF/Excel exports and multi-currency accounting.

## 4. Technology Stack

### Frontend

- Next.js App Router and TypeScript
- Tailwind CSS and shadcn/ui
- React Hook Form and Zod for forms and client-side validation
- TanStack Query for server-state management
- Recharts for dashboard visualizations

### Backend

- Python 3.11 or newer
- FastAPI for REST APIs
- Pydantic for API and AI-output validation
- SQLAlchemy for database access
- Alembic for database migrations

### AI and observability

- LangGraph to orchestrate parsing, extraction, validation, and assistant workflows
- OpenRouter and Groq as supported LLM provider options
- LangChain integrations where useful for model access and structured output
- Langfuse for workflow traces, timing, model metadata, and error monitoring

The backend must call providers through a server-side provider adapter. Both OpenRouter and Groq must be supported. Configure OpenRouter as primary and Groq as fallback for eligible provider/transient failures; keep selection configurable per environment and record provider/model per attempt. Validate provider outputs in the backend. API keys must never be sent to the browser.

### Data and deployment

- PostgreSQL for relational application data
- Railway for application deployment and managed PostgreSQL hosting
- Private object storage for uploaded chat exports, accessed through a backend storage adapter
- Six-month retention for source TXT files and normalized messages, with earlier user-initiated deletion
- Use a separate Railway worker service that claims durable processing jobs from PostgreSQL for MVP; Redis is not required initially

Docker, Docker Compose, and Render are not part of the selected deployment plan.

## 5. System Components

1. **Next.js web application:** authentication screens, uploads, processing status, candidate review, orders, customers, payments, analytics, and assistant UI.
2. **FastAPI service:** API endpoints, authentication, authorization, file validation, business logic, and database access.
3. **PostgreSQL:** user/business data, imports, parsed messages, candidates, confirmed records, and audit events.
4. **Chat parser:** converts TXT export lines into normalized timestamp, sender, and message records.
5. **LangGraph workflow:** coordinates extraction and validation tasks with explicit states, retry handling, and review handoff.
6. **LLM provider adapter:** sends model requests to configured OpenRouter or Groq models and normalizes responses.
7. **Langfuse:** captures AI workflow traces and operational diagnostics without unnecessary private chat content.
8. **Railway:** hosts the frontend, backend, and production PostgreSQL service.

## 6. Functional Requirements

### FR-01: Authentication and authorization

- Users must be able to register, log in, and log out.
- Protected API endpoints must require an authenticated identity.
- Every business-owned record must be scoped by `business_id`.
- The backend must verify business membership on every read and write.
- Users must never access another business's records by changing an API identifier.

### FR-02: Chat upload

- The MVP must accept WhatsApp TXT exports.
- The server must validate file extension, content, and configured size limits.
- Initial maximum upload size is 10 MB per TXT file; keep it configurable.
- Empty, invalid, or unsupported files must return clear, user-safe errors.
- Each upload must record uploader, filename, size, checksum, upload time, and processing status.
- Files must be stored privately; storage paths must not be exposed to the browser.
- Block identical uploads within a business by checksum and return the existing import so users can retry it without creating duplicate candidates/orders.
- Retain source files and normalized messages for six months, then delete them; support earlier user-initiated deletion.

### FR-03: Chat parsing

- The parser must extract date/time, sender, and message body from supported export formats where available.
- Each normalized message must retain an import ID and source line number for traceability.
- Unrecognized lines must be counted or reported; they must not be silently lost.
- Parser failures must set a failed status with a user-friendly explanation.

### FR-04: AI extraction and validation

- The workflow must identify potential order, customer, item, and payment information.
- It must support Roman Urdu, Urdu, English, and mixed-language text.
- It must not invent missing names, prices, payment amounts, or dates.
- Unknown or ambiguous fields must remain empty or be flagged for review.
- Each candidate must link to one or more supporting source messages and may include a confidence score.
- Structured model output must be validated with Pydantic before it is stored.
- Invalid or incomplete model output must not create confirmed business records.

### FR-05: Processing workflow

- LangGraph must coordinate parsing, extraction, validation, and review-ready states.
- Processing jobs must expose status, current step, timestamps, and safe error codes.
- Long-running work must not depend on a single open browser request; the UI must be able to retrieve job status separately.
- Failed jobs must be retryable without duplicating previously approved records.
- Deliver live processing updates to the UI using Server-Sent Events (SSE) in the MVP.
- Langfuse trace identifiers may be stored with processing jobs for diagnostics.

### FR-06: Human review

- Users must be able to inspect, edit, approve, reject, or mark candidates as duplicates.
- The review interface must show supporting source messages and flag missing or uncertain fields.
- Approval must save related customer, order, item, and explicitly approved payment records consistently in a database transaction.
- The system must keep an audit record of important approvals and edits.

### FR-07: Orders and customers

- Users must be able to list, search, filter, and view order details.
- Order filters must include order status and payment status.
- Order items must keep a snapshot of their product name and agreed price at the time of the order.
- Possible customer duplicates must be suggested for user review; uncertain identities must not be merged automatically.
- Lists must support pagination.

### FR-08: Payments and balances

- An order may have multiple payment records, including partial payments.
- Monetary values must use integer minor units and an explicit currency code; floating-point money values must not be used.
- Payment status and balance must be calculated from confirmed payment allocations less confirmed allocation reversals:
  - **Unpaid:** net allocated amount is zero.
  - **Partially paid:** net allocated amount is greater than zero and below the order total.
  - **Paid:** net allocated amount equals the order total; allocations must not exceed the order total.
- Balance due must be `max(order total - net allocated amount, 0)`.
- AI-extracted payments must remain unconfirmed until approved by a user.
- The system must not silently discard a possible duplicate payment based only on amount.
- Exclude cancelled orders from sales totals. Record refunds as separate reversal transactions linked to original payments, with allocation-reversal rows where an order allocation is refunded. Show overpayments as unallocated customer credit until explicitly allocated; never show a negative order balance.

### FR-09: Dashboard and analytics

- The dashboard must show total orders, gross sales, approved refunds, net sales, net received payments, outstanding balances, unallocated customer credit, and recent activity.
- Monthly summaries and date filters must use the business timezone.
- All amounts and counts must be calculated from database records, not generated by the language model.
- Cancelled orders are excluded from sales totals. Report gross sales and net sales separately; net sales subtract approved refunds that reverse order allocations. Refunds from unallocated customer credit reduce net received payments, but do not reduce sales. Net received payments equal confirmed receipts less confirmed refunds.

### FR-10: AI Business Assistant

- The assistant must answer business questions using allow-listed, tenant-scoped database functions.
- It must not execute arbitrary SQL generated by a model.
- Responses involving orders or payments should include relevant record references where practical.
- If records do not support an answer, the assistant must say so rather than inventing figures.

## 7. Initial API Requirements

Proposed versioned prefix: `/api/v1`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Authenticate a user |
| POST | `/auth/logout` | End the session |
| GET | `/auth/me` | Return the current user |
| GET | `/businesses` | List businesses available to the user |
| POST | `/businesses` | Create a business and owner membership |
| POST | `/chat-imports` | Upload a TXT export |
| GET | `/chat-imports` | List imports |
| GET | `/chat-imports/{id}` | Get import and processing status |
| GET | `/chat-imports/{id}/events` | Stream live processing updates using Server-Sent Events |
| POST | `/chat-imports/{id}/process` | Start or retry processing |
| GET | `/chat-imports/{id}/candidates` | List extracted candidates |
| PATCH | `/candidates/{id}` | Edit a candidate |
| POST | `/candidates/{id}/approve` | Approve a candidate |
| POST | `/candidates/{id}/reject` | Reject a candidate |
| GET | `/orders` | Search and list orders |
| GET | `/orders/{id}` | Get order details |
| PATCH | `/orders/{id}` | Update an order |
| GET | `/customers` | Search and list customers |
| GET | `/payments` | List payments |
| POST | `/orders/{id}/payments` | Add a payment manually |
| POST | `/payments/{id}/refunds` | Record a refund reversal |
| POST | `/payments/{id}/allocations` | Allocate customer credit to an order |
| GET | `/analytics/summary` | Get dashboard metrics |
| POST | `/assistant/messages` | Ask a business question |

Protected endpoints must enforce authentication, business authorization, request validation, and pagination where applicable.

## 8. Database Requirements

The initial logical schema includes:

- `users`
- `businesses`
- `business_memberships`
- `chat_imports`
- `chat_messages`
- `processing_jobs`
- `customers`
- `products` (optional catalog for MVP)
- `extraction_candidates`
- `candidate_sources`
- `orders`
- `order_items`
- `payments`
- `payment_allocations`
- `payment_allocation_reversals`
- `audit_events`

The database must enforce valid relationships and prevent cross-business references. AI candidates must remain separate from approved order and payment records. Detailed columns and constraints are described in the [Backend Schema](backend_schema.md).
- A user may belong to multiple businesses; each request must use an explicitly selected business context.
- Customer phone numbers may be stored when available; they are optional, business-scoped personal data.
- The product catalog is optional in MVP; order items must support free-text names.

## 9. Security and Privacy Requirements

- Passwords must be stored only as strong password hashes, unless authentication is delegated to an identity provider.
- Database credentials, auth secrets, OpenRouter keys, Groq keys, and Langfuse keys must be stored as server-side environment secrets.
- Provider keys must never appear in frontend bundles, API responses, or logs.
- Uploaded files and normalized messages must be private, retained for six months, and deletable earlier at the user's request. Deletion also clears the file checksum and unapproved candidate evidence.
- Logs and AI traces must avoid unnecessary raw chat text and personal data.
- API errors must not expose stack traces or internal secrets.
- Production traffic must use HTTPS.
- Important edits and approvals must be auditable without logging credentials or excessive personal data.

## 10. Reliability and Performance

- Upload and processing must be separate operations so processing can continue if the user navigates away.
- Processing state must be retrievable through the API and delivered live to the UI using SSE.
- Database updates for approval must be transactional.
- Retry behavior must be idempotent for already-approved candidates.
- Dashboard and list responses must be paginated or bounded.
- Initial upload limit is 10 MB, and initial processing target is five minutes for a valid 10 MB export under normal conditions. Benchmark API response-time targets before production release.
- Provider errors and rate limits must produce retryable, user-safe processing failures where appropriate.

## 11. Deployment Requirements

- Deploy the Next.js frontend and FastAPI backend on Railway.
- Use Railway PostgreSQL for production relational data.
- Connect source control through GitHub for deployment workflows.
- Keep development and production secrets separate.
- Apply database changes through reviewed Alembic migrations.
- Provide a backend health-check endpoint for deployment monitoring.
- Redis is not required for MVP. Select and configure a private object-storage provider before production deployment; the backend uses a provider-neutral storage adapter.

## 12. Documentation and Observability

- FastAPI OpenAPI documentation must describe request and response schemas.
- Langfuse must record workflow steps, model/provider metadata, duration, and error status.
- Traces should use correlation IDs and avoid storing raw customer conversation content by default.
- Processing errors must have stable internal codes and clear user-facing messages.

## 13. Acceptance Criteria

The MVP is technically acceptable when:

1. A user can upload a valid TXT export and receives clear errors for invalid files.
2. Parsed messages retain their sender/date when available and source line references.
3. AI creates reviewable candidates without creating finalized orders or payments prematurely.
4. Users can inspect source messages and correct candidates before approval.
5. Approval creates the related records consistently and avoids duplicate approvals.
6. Payment status and outstanding balance are calculated from stored numeric values.
7. The assistant answers payment/order questions using the current business's database records.
8. A user cannot access another business's records.
9. Processing status, failure, and retry are represented in the API and UI.
10. OpenRouter/Groq and Langfuse credentials remain server-side.

## 14. Initial Performance Target

- Target: a valid chat export up to the 10 MB upload limit should reach review-ready status within five minutes under normal provider and service conditions. Exclude provider outages; validate this target during MVP trials and adjust based on observed results.

**Resolved decisions:** multiple businesses per user; six-month chat retention with earlier deletion; optional catalog with free-text items; live SSE status; 10 MB initial upload limit; OpenRouter primary with Groq fallback; human approval for extracted payments; cancelled orders excluded from sales; refunds recorded as reversals; overpayments shown as customer credit; optional business-scoped customer phone numbers; and reversible archive behavior.

**Performance target:** review-ready within five minutes for a valid export up to 10 MB under normal conditions; validate during MVP trials.
