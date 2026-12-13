# Backend Schema
## WhatsApp Order Book

**Status:** Final (logical schema specification)  
**Version:** 1.0  
**Database:** PostgreSQL  
**Backend:** FastAPI + SQLAlchemy + Alembic

This document defines the approved relational schema for importing WhatsApp TXT exports, reviewing extracted records, tracking orders and payments, and answering business questions. Physical PostgreSQL DDL and Alembic migrations are implementation artifacts generated from this specification.

## 1. Design decisions

- Use UUID primary keys for records exposed through the API.
- Scope business data to a `business_id`. Every query must be authorized against the signed-in user's business membership.
- Store money as integer minor units (for example, PKR paisa) with an explicit currency code. Never use floating-point values for money.
- Keep imported messages and AI extraction candidates separate from approved business records. AI output remains a suggestion until a user approves it.
- Store receipts and refund reversals as appendable ledger records; calculate order paid totals from payment allocations and calculate balances from totals. Do not ask the model to calculate balances.
- Keep confirmed payment and refund entries immutable; corrections use linked reversal and replacement entries.
- Preserve source-message references and extraction confidence so users can verify AI suggestions.
- Use UTC timestamps in storage; format dates using the business timezone in the application.

## 2. Entity relationship overview

```mermaid
erDiagram
  USERS ||--o{ BUSINESS_MEMBERSHIPS : joins
  BUSINESSES ||--o{ BUSINESS_MEMBERSHIPS : has
  BUSINESSES ||--o{ CHAT_IMPORTS : owns
  CHAT_IMPORTS ||--o{ CHAT_MESSAGES : contains
  CHAT_IMPORTS ||--o{ PROCESSING_JOBS : runs
  CHAT_IMPORTS ||--o{ EXTRACTION_CANDIDATES : produces
  BUSINESSES ||--o{ CUSTOMERS : owns
  BUSINESSES ||--o{ PRODUCTS : catalogs
  CUSTOMERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  PRODUCTS o|--o{ ORDER_ITEMS : references
  CUSTOMERS ||--o{ PAYMENTS : makes
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
  ORDERS ||--o{ PAYMENT_ALLOCATIONS : receives
  PAYMENT_ALLOCATIONS ||--o{ PAYMENT_ALLOCATION_REVERSALS : reversed_by
  PAYMENTS ||--o{ PAYMENT_ALLOCATION_REVERSALS : records_refund_against
  EXTRACTION_CANDIDATES ||--o{ CANDIDATE_SOURCES : cites
  CHAT_MESSAGES ||--o{ CANDIDATE_SOURCES : supports
  USERS ||--o{ AUDIT_EVENTS : performs
```

## 3. Tables

### 3.1 `users`

Application identities. Passwords are stored only as a strong password hash; alternatively an external identity provider can own authentication.

| Column | Type | Rules / purpose |
|---|---|---|
| `id` | UUID | Primary key |
| `email` | CITEXT | Required, unique |
| `password_hash` | TEXT | Nullable only if external auth is used |
| `full_name` | TEXT | Required |
| `is_active` | BOOLEAN | Required, default true |
| `created_at`, `updated_at` | TIMESTAMPTZ | Required |

### 3.2 `businesses` and `business_memberships`

Separates a user's login from business data. A user may belong to multiple businesses; every request must use an explicitly selected business context.

`businesses`: `id UUID PK`, `name TEXT NOT NULL`, `currency CHAR(3) NOT NULL DEFAULT 'PKR'`, `timezone TEXT NOT NULL DEFAULT 'Asia/Karachi'`, `created_at`, `updated_at`.

`business_memberships`: `business_id UUID FK`, `user_id UUID FK`, `role TEXT CHECK (role IN ('owner','admin','member'))`, `created_at`; composite primary key `(business_id, user_id)`. Admin/platform operators should use a separate privileged mechanism, not an ordinary business membership role.

### 3.3 `chat_imports`

One uploaded WhatsApp export and its lifecycle metadata.

| Column | Type | Rules / purpose |
|---|---|---|
| `id` | UUID | Primary key |
| `business_id` | UUID | Required FK to businesses |
| `uploaded_by` | UUID | Required FK to users |
| `original_filename` | TEXT | Required, display name only |
| `storage_key` | TEXT | Nullable private object-storage reference; cleared when source file is deleted |
| `file_sha256` | CHAR(64) | Required while source is retained; cleared when the source is deleted |
| `file_size_bytes` | BIGINT | Required, positive |
| `status` | TEXT | `uploaded`, `queued`, `processing`, `review_ready`, `completed`, `failed` |
| `message_count` | INTEGER | Nullable until parsed |
| `uploaded_at`, `created_at`, `updated_at` | TIMESTAMPTZ | Required |
| `delete_after` | TIMESTAMPTZ | Required; set to six months after upload |

Index `(business_id, created_at DESC)` and enforce a partial unique index on `(business_id, file_sha256)` where the checksum is not null. An identical upload is blocked and returns the existing import; users may explicitly retry processing that import instead of creating a second one. On six-month expiry or earlier deletion, remove the file and parsed content and clear the checksum so the same export can be imported again later.

### 3.4 `chat_messages`

Normalized source lines. Retain only fields needed to support review, traceability and reprocessing.

`id UUID PK`, `business_id UUID NOT NULL`, `chat_import_id UUID NOT NULL FK`, `source_line_number INTEGER NOT NULL`, `sent_at TIMESTAMPTZ NULL`, `sender_name TEXT NULL`, `sender_phone TEXT NULL`, `body_text TEXT NOT NULL`, `message_type TEXT NOT NULL DEFAULT 'text'`, `created_at TIMESTAMPTZ NOT NULL`.

Unique `(chat_import_id, source_line_number)`; index `(business_id, chat_import_id, source_line_number)`. `business_id` is repeated for tenant-safe filtering and must match the parent import. Imported messages are immutable after parsing; corrections should be represented in extraction/review data rather than rewriting source evidence.

### 3.5 `processing_jobs`

Tracks asynchronous parse/extraction attempts and errors.

`id UUID PK`, `business_id UUID NOT NULL`, `chat_import_id UUID NOT NULL FK`, `attempt_number INTEGER NOT NULL`, `status TEXT NOT NULL CHECK (status IN ('queued','running','succeeded','failed','cancelled'))`, `current_step TEXT NULL`, `progress_percent SMALLINT NULL CHECK (progress_percent BETWEEN 0 AND 100)`, `started_at TIMESTAMPTZ NULL`, `finished_at TIMESTAMPTZ NULL`, `lease_expires_at TIMESTAMPTZ NULL`, `error_code TEXT NULL`, `error_message TEXT NULL`, `model_provider TEXT NULL CHECK (model_provider IN ('openrouter','groq'))`, `model_name TEXT NULL`, `prompt_version TEXT NULL`, `langfuse_trace_id TEXT NULL`, `created_at TIMESTAMPTZ NOT NULL`.

Unique `(chat_import_id, attempt_number)`; index `(business_id, status, created_at DESC)`. Keep secrets, full prompts with private chat content, and sensitive data out of routine logs.

### 3.6 `customers`

`id UUID PK`, `business_id UUID NOT NULL FK`, `display_name TEXT NOT NULL`, `phone_e164 TEXT NULL`, `notes TEXT NULL`, `created_at`, `updated_at`, `archived_at TIMESTAMPTZ NULL`.

Index `(business_id, display_name)` and `(business_id, phone_e164)`. Do not globally unique phone: numbers may be missing/shared, and the same contact can appear in different businesses. Possible duplicate matching should suggest a match for user confirmation instead of silently merging customers.

### 3.7 `products`

Optional catalog in MVP; order items must support free-text names without a catalog match.

`id UUID PK`, `business_id UUID NOT NULL FK`, `name TEXT NOT NULL`, `sku TEXT NULL`, `default_unit_price_minor BIGINT NULL CHECK (default_unit_price_minor >= 0)`, `currency CHAR(3) NOT NULL`, `is_active BOOLEAN NOT NULL DEFAULT true`, `created_at`, `updated_at`.

Unique `(business_id, sku)` when SKU is not null; index `(business_id, name)`. Order item prices are snapshots and must not change if the catalog price changes.

### 3.8 `orders`

Approved orders. Only confirmed records belong here; draft AI output stays in candidates.

`id UUID PK`, `business_id UUID NOT NULL FK`, `customer_id UUID NULL FK`, `created_from_import_id UUID NULL FK`, `created_by UUID NULL FK users`, `order_number TEXT NULL`, `ordered_at TIMESTAMPTZ NULL`, `status TEXT NOT NULL CHECK (status IN ('pending','confirmed','processing','completed','cancelled'))`, `currency CHAR(3) NOT NULL`, `subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0)`, `discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0)`, `delivery_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (delivery_fee_minor >= 0)`, `total_minor BIGINT NOT NULL CHECK (total_minor >= 0)`, `delivery_address TEXT NULL`, `notes TEXT NULL`, `created_at`, `updated_at`, `archived_at TIMESTAMPTZ NULL`.

Enforce `discount_minor <= subtotal_minor` and `total_minor = subtotal_minor - discount_minor + delivery_fee_minor`. Unique `(business_id, order_number)` when supplied. Index `(business_id, ordered_at DESC)`, `(business_id, status, ordered_at DESC)`, `(business_id, customer_id)`.

Payment state is derived from confirmed allocations less confirmed allocation reversals: `unpaid` at zero, `partially_paid` between zero and total, and `paid` when equal to total. Allocation to an order cannot exceed the unpaid balance. Balance is `GREATEST(total_minor - net_allocated_payments, 0)`. Exclude cancelled orders from sales totals. Gross sales sum non-cancelled approved order totals; net sales subtract confirmed refund reversals against order allocations. Refunds from unallocated customer credit reduce net received payments, not sales. Unallocated receipt amounts remain customer credit.

### 3.9 `order_items`

`id UUID PK`, `business_id UUID NOT NULL`, `order_id UUID NOT NULL FK`, `product_id UUID NULL FK`, `product_name TEXT NOT NULL` (snapshot), `quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0)`, `unit TEXT NULL`, `unit_price_minor BIGINT NULL CHECK (unit_price_minor >= 0)`, `line_total_minor BIGINT NULL CHECK (line_total_minor >= 0)`, `notes TEXT NULL`, `created_at`, `updated_at`.

Index `(business_id, order_id)`. Nullable prices are permitted when the source did not specify an amount; the system must not invent one. Calculate each priced line as quantity multiplied by unit price and round half up to the currency's minor unit; subtotal is the sum of line totals. Unpriced items remain flagged for review and are not assigned an invented amount.

### 3.10 `payments`

Confirmed receipts and refund reversals. An extracted but unverified payment stays in a candidate until user approval. A receipt can be partially or fully unallocated as customer credit.

`id UUID PK`, `business_id UUID NOT NULL`, `customer_id UUID NULL FK`, `recorded_by UUID NULL FK users`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `currency CHAR(3) NOT NULL`, `method TEXT NOT NULL CHECK (method IN ('cash','jazzcash','easypaisa','bank_transfer','card','other','unknown'))`, `received_at TIMESTAMPTZ NULL`, `reference TEXT NULL`, `entry_type TEXT NOT NULL DEFAULT 'receipt' CHECK (entry_type IN ('receipt','refund'))`, `status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','voided'))`, `source_candidate_id UUID NULL`, `reverses_payment_id UUID NULL FK payments`, `created_at`, `updated_at`.

Index `(business_id, customer_id, received_at DESC)`. AI-extracted payments are not inserted here until approved; the `confirmed` default is for manually entered or approved records. Refunds are separate positive-amount reversal entries linked to the original receipt, preserving its history; enforce that refund entries have `reverses_payment_id` and receipt entries do not. Duplicate detection must use evidence and review, not amount alone. A payment with no customer match remains unassigned and cannot be shown as a specific customer's credit.

### 3.11 `payment_allocations`

Allocates part or all of a confirmed receipt to an order. One receipt may be split across multiple orders; remaining unallocated funds are customer credit when `customer_id` is known.

`id UUID PK`, `business_id UUID NOT NULL`, `payment_id UUID NOT NULL FK payments`, `order_id UUID NOT NULL FK orders`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `allocated_by UUID NULL FK users`, `created_at TIMESTAMPTZ NOT NULL`.

Index `(business_id, order_id)` and `(business_id, payment_id)`. Allocations may reference receipt entries only, never refund entries. Gross allocations for a receipt cannot exceed its amount, and a new allocation cannot exceed either current available credit (`receipt amount - confirmed refunds - net allocations`) or the order's unpaid balance. Allocation and order currencies must match. Order paid totals are derived from allocations less confirmed reversals, not by counting an entire receipt against multiple orders.

### 3.12 `payment_allocation_reversals`

Maps a confirmed refund against the order allocation(s) it reverses, keeping order balances correct when a receipt was split across orders. A refund from unallocated customer credit does not require an allocation reversal.

`id UUID PK`, `business_id UUID NOT NULL`, `refund_payment_id UUID NOT NULL FK payments`, `payment_allocation_id UUID NOT NULL FK payment_allocations`, `amount_minor BIGINT NOT NULL CHECK (amount_minor > 0)`, `created_at TIMESTAMPTZ NOT NULL`.

Index `(business_id, payment_allocation_id)` and `(business_id, refund_payment_id)`. Only refund entries may be referenced as `refund_payment_id`. Total reversal amount for a refund cannot exceed its amount; reversals for an allocation cannot exceed that allocation's unreversed amount. Refund, receipt and order currencies must match.

### 3.13 `extraction_candidates` and `candidate_sources`

Stores structured, editable AI suggestions before approval. Suggested JSON structure is validated by Pydantic before insertion; evidence is stored through `candidate_sources`, not copied raw into the JSON payload. Core totals are copied to typed columns only after review/approval.

`extraction_candidates`: `id UUID PK`, `business_id UUID NOT NULL`, `chat_import_id UUID NOT NULL FK`, `candidate_type TEXT NOT NULL CHECK (candidate_type IN ('order','payment','customer'))`, `status TEXT NOT NULL CHECK (status IN ('needs_review','approved','rejected','duplicate'))`, `payload JSONB NOT NULL`, `confidence NUMERIC(4,3) NULL CHECK (confidence BETWEEN 0 AND 1)`, `reviewed_by UUID NULL FK users`, `reviewed_at TIMESTAMPTZ NULL`, `approved_order_id UUID NULL FK orders`, `approved_payment_id UUID NULL FK payments`, `created_at`, `updated_at`.

`candidate_sources`: `candidate_id UUID NOT NULL FK`, `chat_message_id UUID NOT NULL FK`, `source_role TEXT NULL`, primary key `(candidate_id, chat_message_id)`. This many-to-many mapping allows an order/payment to cite several messages and a message to support several candidates. Index candidates by `(business_id, chat_import_id, status)`.

### 3.14 `audit_events`

Minimal change history for important business actions and AI review decisions.

`id UUID PK`, `business_id UUID NOT NULL`, `actor_user_id UUID NULL FK users`, `entity_type TEXT NOT NULL`, `entity_id UUID NOT NULL`, `action TEXT NOT NULL`, `before_data JSONB NULL`, `after_data JSONB NULL`, `created_at TIMESTAMPTZ NOT NULL`.

Append-only to application roles; never include password/token secrets. Apply a retention limit and avoid copying unnecessary personal data into snapshots.

## 4. Relationships and integrity rules

- Each business-owned row must carry `business_id`; users may belong to multiple businesses, and authorization checks membership against the selected business before reads or writes. Consider PostgreSQL row-level security as defense in depth.
- Foreign-key relationships between business-owned rows should prevent cross-business references. Enforce this with composite unique keys/FKs or equivalent service-layer checks plus database constraints.
- Use `ON DELETE RESTRICT` for financial/order history. Prefer archive/soft-delete for customers, products, and orders. A separate retention workflow handles uploaded chat deletion.
- Approval must run in one database transaction: create or link customer, create order and items, add confirmed payments only when explicitly approved, mark candidates, and write audit events.
- Archive orders, customers, and products reversibly by default. Source-chat retention cleanup is separate and may permanently delete source files/messages after six months or earlier by user request; it must preserve approved business records.
- Derived payment status and balances should be calculated in SQL/service logic from active confirmed allocations and allocation reversals, with one canonical definition reused by APIs and reports.
- A worker claims queued jobs transactionally using PostgreSQL row locks (`FOR UPDATE SKIP LOCKED`); `lease_expires_at` lets the service recover jobs abandoned by a stopped worker.
- Never let natural-language assistant output issue arbitrary SQL. Map questions to allow-listed, tenant-scoped query functions and return the queried records/aggregates as evidence.

## 5. Suggested indexes and constraints

- Every FK column gets an index where it is used for joins/filtering.
- Tenant list pages: `(business_id, created_at DESC)` or `(business_id, ordered_at DESC)`.
- Search: start with case-insensitive prefix matching on customer/product names; add PostgreSQL trigram indexes only if measured search needs justify them.
- Add pagination to all list endpoints. Prefer cursor pagination for growing order/message lists.
- Use unique constraints for user email, membership pair, import source line, job attempt and non-null business order number.

## 6. API-facing payload notes

- API returns `id`, `business_id` only where useful, ISO-8601 timestamps, currency code and money as integer minor units (optionally also a formatted display string).
- List endpoints return paginated records and server-calculated `paid_minor`, `balance_due_minor`, and `payment_status` for orders.
- Candidate review payloads include confidence, missing/uncertain field indicators, and source message IDs/snippets.
- Never expose `storage_key`, password hashes, provider secrets or internal raw exception traces to the browser.

## 7. Resolved product decisions

- A user may belong to multiple businesses; all data access uses the selected business membership.
- Source TXT files and normalized messages are retained for six months, with earlier user-initiated deletion. Cleanup removes unapproved candidates and source links; approved orders/payments remain.
- AI-extracted payments require explicit human approval.
- Cancelled orders are excluded from sales totals. Refunds are append-only reversal entries linked to receipts. Overpayments are displayed as customer credit until explicitly allocated; order balance due cannot be negative.
- Report gross sales and net sales separately; net sales subtract refunds against order allocations. Refunds from unallocated customer credit only reduce net received payments. Confirmed financial entries are immutable and corrected through linked reversals.
- Customer phone is optional, stored when available, and business-scoped.
- Product catalog is optional in MVP; free-text order item names are supported.
- Orders, customers, and products are archived reversibly by default; source-chat purge follows a separate retention workflow.

## 8. Implementation notes

- Initial TXT upload limit: 10 MB, configurable.
- Live processing status uses Server-Sent Events (SSE) in MVP.
- OpenRouter is primary and Groq fallback for eligible provider/transient failures; record provider/model for each attempt.
- Background processing uses a separate Railway worker service that claims durable jobs from PostgreSQL; Redis is not required for MVP. Claim jobs with row locks and recover expired leases.
- Initial target: valid uploads up to 10 MB become review-ready within five minutes under normal provider/service conditions; validate in MVP trials.

## 9. Suggested MVP implementation order

1. `users`, `businesses`, `business_memberships`
2. `chat_imports`, `chat_messages`, `processing_jobs`
3. `customers`, `orders`, `order_items`, `payments`, and payment allocation/reversal tables
4. `extraction_candidates`, `candidate_sources`, and transactional review/approval
5. `audit_events`, analytics query views/functions, and optional row-level security

Implement these approved logical entities and constraints through reviewed Alembic migrations. Preserve financial invariants in database constraints and transaction-level service logic.
