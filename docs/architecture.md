# System Architecture Overview

WhatsApp Order Book is a full-stack application for turning WhatsApp TXT exports into reviewable orders and tracking confirmed business records.

## Assignment AI workflow

```mermaid
flowchart LR
    USER[Business User] --> WEB[Next.js Frontend]
    WEB -->|REST + thread_id| API[FastAPI Backend]
    API --> AUTH[Authentication + business access]
    AUTH --> SUP[LangGraph Supervisor]
    SUP -->|Order or customer lookup| ORDER[Order Lookup Agent]
    SUP -->|Sales, payments, balances| INSIGHTS[Business Insights Agent]
    ORDER --> SEARCH[search_confirmed_orders tool]
    INSIGHTS --> METRICS[get_business_metrics tool]
    SEARCH --> DB[(PostgreSQL / SQLite)]
    METRICS --> DB
    SUP -. state + conversation .-> CHECKPOINT[MemorySaver checkpointer]
    ORDER --> API
    INSIGHTS --> API
    API -->|answer + evidence + selected agent| WEB
```

## Components

- **Frontend:** Next.js assistant chat, business dashboards, import review, customers, orders, and payments.
- **API:** FastAPI with Pydantic request and response models, authentication, and business membership checks.
- **Supervisor:** LangGraph routes sales, payment, and balance questions to Business Insights; it routes order, customer, or item searches to Order Lookup. It uses a configured OpenRouter or Groq chat model when available and a keyword route as a resilient fallback.
- **Business Insights Agent:** Uses a read-only, business-scoped tool to retrieve confirmed sales, net payments, or outstanding balances.
- **Order Lookup Agent:** Uses a read-only, business-scoped tool to search confirmed orders by customer, item, phone, or order ID.
- **Memory:** LangGraph `MemorySaver` checkpoints conversation state by a thread ID scoped to the signed-in user and selected business. It is process-local and resets on backend restart.
- **Data:** SQLAlchemy reads from PostgreSQL in deployment and SQLite in local development. The model does not issue SQL or change financial records.
- **Model providers:** OpenRouter is preferred when configured; Groq is used when OpenRouter is not configured. If neither is available, safe keyword routing and deterministic tool answers remain available.

## Trust and error handling

- Every request checks user access to the selected business before the graph runs.
- Agent tools only read confirmed records and always filter by the authorized business ID.
- Agents return evidence records with their answer; extracted data still requires user review before it becomes a confirmed order.
- Provider failures fall back to deterministic routing and tool-based answers. Unexpected graph failures return a generic API error without exposing database or provider details.

## Sample prompts

- “Show recent orders for Ayesha.”
- “How much is still due?”
- “What are net sales and payments received?”
- “Find the order containing blue fabric.”
