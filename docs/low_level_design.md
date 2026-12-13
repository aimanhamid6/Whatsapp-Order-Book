# Low-Level Design (LLD)
## WhatsApp Order Book

**Version:** 1.0  
**Status:** Draft for review

## 1. Suggested Repository Layout

```text
whatsapp-order-book/
├── frontend/
│   ├── app/(auth)/
│   ├── app/(dashboard)/
│   ├── components/
│   ├── features/{businesses,imports,review,orders,payments,assistant}/
│   └── lib/api/
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   ├── core/
│   │   ├── db/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── workers/
│   │   └── ai/{graph.py,state.py,nodes/,providers/}
│   └── alembic/
└── docs/
```

## 2. Backend Module Responsibilities

| Module | Responsibility |
|---|---|
| `api/v1` | HTTP routing, request validation, response status |
| `core` | Settings, authentication utilities, logging and error codes |
| `db` | SQLAlchemy engine, sessions and transaction helpers |
| `models` | SQLAlchemy table definitions |
| `schemas` | Pydantic request, response and AI extraction schemas |
| `repositories` | Tenant-scoped database queries |
| `services` | Import, approval, order, payment and reporting rules |
| `workers` | Asynchronous processing and retention cleanup |
| `ai/graph.py` | LangGraph definition and invocation |
| `ai/nodes` | Parsing, extraction, validation and candidate persistence |
| `ai/providers` | OpenRouter/Groq adapter, retry policy and output normalization |

Repositories must require an authorized business context for business-owned queries. A route must not trust a client-supplied business ID without checking membership.

The Railway worker polls PostgreSQL for queued jobs and claims one in a short transaction using `SELECT ... FOR UPDATE SKIP LOCKED`. It sets a lease expiry, then processes outside the claim transaction. A heartbeat extends the lease; expired leases are eligible for recovery. Redis is not required for MVP.

## 3. Authentication and Business Context

- Require authentication on protected dashboard APIs.
- User selects an active business in the UI.
- Requests include the selected business ID, proposed as `X-Business-Id`.
- FastAPI resolves the user, verifies `business_memberships`, then creates a request-scoped business context.
- Every business-owned query filters by that context. Composite foreign keys or equivalent constraints prevent cross-business references.
- Changing the selected business invalidates/refetches all business-scoped client data and cache keys.
- Use a secure HTTP-only session cookie for browser authentication; protect state-changing cookie-authenticated requests against CSRF.

## 4. Core Database Rules

- Use UUID primary keys.
- Store money as integer minor units plus ISO currency code; never use floating-point money.
- Store timestamps in UTC; use the business timezone for display and date-range interpretation.
- Separate extraction candidates from approved business records.
- Keep parsed source messages immutable.
- Use `archived_at` for reversible order/customer/product archival.
- `chat_imports.delete_after` is six months after upload. Earlier deletion removes the private source file and parsed message text; it preserves approved orders, payments, and required audit records.
- Use Alembic migrations for schema changes.

### Main entities

| Entity | Purpose |
|---|---|
| `users` | Login identity |
| `businesses` | Business name, currency and timezone |
| `business_memberships` | Many-to-many user/business membership and role |
| `chat_imports` | Uploader, file metadata, status and deletion deadline |
| `chat_messages` | Parsed sender/date/body and source-line reference |
| `processing_jobs` | Attempt status, progress, provider/model and trace ID |
| `customers` | Business-scoped customer; phone optional |
| `products` | Optional catalog; free-text order items remain supported |
| `orders` | Confirmed order and totals |
| `order_items` | Product-name and price snapshots |
| `payments` | Confirmed receipt or refund reversal |
| `payment_allocations` | Receipt amounts applied to one or more orders |
| `payment_allocation_reversals` | Refund amounts reversed against specific order allocations |
| `extraction_candidates` | Editable AI suggestions pending review |
| `candidate_sources` | Candidate-to-source-message references |
| `audit_events` | Important edits, approvals and financial actions |

## 5. API Design

Base path: `/api/v1`. Protected business routes require authentication and selected business context. List routes are paginated.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Start authenticated session |
| POST | `/auth/logout` | End session |
| GET | `/auth/me` | Get signed-in user |
| GET | `/businesses` | List user’s businesses |
| POST | `/businesses` | Create business and owner membership |
| POST | `/chat-imports` | Upload validated TXT and create job |
| GET | `/chat-imports` | List imports in active business |
| GET | `/chat-imports/{id}` | Get import/job status |
| GET | `/chat-imports/{id}/events` | SSE job progress stream |
| DELETE | `/chat-imports/{id}/source` | Request earlier deletion of file and parsed text |
| POST | `/chat-imports/{id}/process` | Start or retry processing |
| GET | `/chat-imports/{id}/candidates` | List candidates and source references |
| PATCH | `/candidates/{id}` | Edit candidate |
| POST | `/candidates/{id}/approve` | Approve candidate transactionally |
| POST | `/candidates/{id}/reject` | Reject candidate |
| GET | `/orders` | Search/filter orders |
| GET | `/orders/{id}` | Get order, items, allocations and history |
| PATCH | `/orders/{id}` | Update order |
| POST | `/orders/{id}/archive` | Reversibly archive order |
| GET | `/customers` | Search/list customers |
| GET | `/payments` | List receipts and refunds |
| POST | `/orders/{id}/payments` | Record manual receipt and allocation |
| POST | `/payments/{id}/refunds` | Record refund reversal |
| POST | `/payments/{id}/allocations` | Allocate unallocated receipt credit |
| GET | `/analytics/summary` | Get active-business metrics |
| POST | `/assistant/messages` | Ask an allow-listed business-data question |

### Response conventions

- Return UUIDs and ISO-8601 timestamps.
- Return amounts as integer minor units with currency code; formatted display values may be included.
- Never expose password hashes, provider secrets, private storage keys, or raw internal exceptions.
- Use stable error codes and user-safe messages.
- Reject requests with missing active business context or invalid membership.

## 6. Upload and Processing Workflow

### Upload

`POST /api/v1/chat-imports` accepts `multipart/form-data`.

- Accept non-empty TXT content up to 10 MB (configurable).
- Validate extension, content and encoding; compute SHA-256 for exact duplicate detection within the active business. If a duplicate exists, return that import instead of creating a new one; a retry uses the existing import.
- Store the file privately and record `delete_after`.
- Access private storage through an adapter; choose/configure the production provider before deployment.
- Create an import and asynchronous processing job.
- Return `202 Accepted` with `import_id`, `job_id` and status URL.

### Job states

```text
uploaded → queued → processing → review_ready → completed
                              ↘ failed → queued (retry)
```

SSE delivers progress events; the status endpoint remains the durable source of truth after disconnects. Each attempt records step, progress, timestamps, safe error code, provider/model and Langfuse trace ID.

### LangGraph nodes

```text
START → parse_messages → extract_orders → extract_payments
      → validate_candidates → persist_candidates → END
```

- `parse_messages`: normalize lines and retain source references; fail safely on unsupported formats.
- `extract_orders`: produce typed order candidates and message citations.
- `extract_payments`: produce payment candidates only, never confirmed payments.
- `validate_candidates`: check schema, source IDs, missing/conflicting fields, numeric ranges and unsupported assumptions.
- `persist_candidates`: save candidates and sources; set import status to `review_ready`.

Graph state should hold import/job/business IDs, message references, candidate payloads, validation issues and trace/correlation IDs. Avoid retaining unnecessary raw chat text in traces.

## 7. Provider Adapter and Fallback

Server-side configuration:

```text
LLM_PRIMARY_PROVIDER=openrouter
LLM_FALLBACK_PROVIDER=groq
LLM_PRIMARY_MODEL=...
LLM_FALLBACK_MODEL=...
OPENROUTER_API_KEY=...
GROQ_API_KEY=...
```

- Call OpenRouter first.
- On configured transient, rate-limit or provider failures, retry through Groq if the selected model supports the task.
- Do not fallback for invalid user input or Pydantic validation failures.
- Validate both providers’ outputs with the same Pydantic schema.
- Record provider, model, attempt and error category.
- Keep keys server-side; do not return raw provider errors to the browser.

## 8. Candidate Approval Transactions

### Order candidate

1. Lock the candidate and verify `needs_review` state.
2. Verify candidate, import, sources and selected business all match.
3. Create/link the customer only as confirmed by the user.
4. Create order and item snapshots; validate totals and currency.
5. Mark candidate approved, record reviewer/time and write audit event.
6. Commit once; roll back on any error.

### Payment candidate

1. Lock candidate and verify it is still pending review.
2. Require user confirmation of amount, customer, method, date and intended order allocation.
3. Create a confirmed receipt and allocation(s) only after approval.
4. Keep any unallocated remainder as customer credit when customer is known.
5. Mark candidate approved and write audit event in the same transaction.

Repeated approval requests return the already-created result instead of duplicating records.

## 9. Payment, Refund and Sales Calculations

- Receipt and refund rows use positive amounts; `entry_type` distinguishes them.
- A refund links to its original receipt and cannot exceed its refundable remainder. When it reverses an order allocation, record the amount in `payment_allocation_reversals`.
- Allocations may reference receipt entries only, not refund entries.
- Gross allocations cannot exceed the receipt amount. Net allocated amount equals allocations less confirmed allocation reversals.
- A new allocation cannot exceed current unallocated credit or the order’s unpaid balance; allocation and order currencies must match.
- A refund against allocated funds must create allocation-reversal rows. Total refunds cannot exceed the receipt amount, and allocation reversals cannot exceed their associated allocations.
- Available unallocated credit equals receipt amount less confirmed refunds and net allocations; it must never be negative.
- An order’s paid amount is its confirmed allocations less confirmed allocation reversals.
- `balance_due = max(order_total - net_allocated_paid, 0)`.
- Unallocated confirmed receipt amount is customer credit if the payer is known.
- Cancelled orders are excluded from sales totals. Gross sales sum non-cancelled approved order totals; net sales subtract confirmed refunds against order allocations. Refunds from unallocated customer credit reduce net received payments, not sales.
- Use one shared backend calculation for order pages, dashboard and assistant answers.

## 10. Assistant Query Flow

1. Validate user and active business.
2. Map question to an allow-listed intent.
3. Call fixed functions such as `list_unpaid_orders`, `sum_outstanding_balances`, or `monthly_sales_summary`.
4. Apply business scope, dates, cancellation and refund rules in database/service logic.
5. Give only query results to the LLM for wording.
6. Return answer and relevant record references.

If a question cannot be safely mapped, ask for clarification. Never execute model-generated SQL.

## 11. Frontend Details

- Business selector is visible in shared dashboard navigation.
- Include active business ID in API context and TanStack Query cache keys.
- Clear/refetch all business-scoped data when switching businesses.
- Upload UI states TXT-only, 10 MB maximum and six-month retention notice.
- Processing screen subscribes to SSE and falls back to status API after disconnect.
- Review screen shows candidate fields, confidence/missing indicators and source excerpts.
- Payment UI separates receipt, refund, order allocation and customer credit.
- Confirmed financial entries are append-only. Corrections use a linked reversal and replacement entry; confirmed receipts/refunds are not edited or deleted in place.
- Archive controls are recoverable; avoid permanent-delete controls in ordinary flows.

## 12. Retention Cleanup

A scheduled cleanup task must:

1. Find imports past `delete_after` and imports with earlier deletion requests.
2. Delete the private TXT object.
3. Delete normalized message text and candidate-to-source links, and clear the file checksum; candidate payloads contain structured fields, not copied message text.
4. Remove unapproved candidates whose evidence is deleted; keep minimal import/job metadata needed for user history and audit.
5. Preserve approved customers, orders, items, payments, allocations and required audit events.
6. Record completion without logging deleted message content.

## 13. Initial Performance Target

Valid TXT exports up to 10 MB should reach review-ready status within five minutes under normal service/provider conditions. Measure and validate this during MVP trials; provider outages are excluded.
