# Architecture, agent workflow and data model

Diagrams are Mermaid (render natively on GitHub/GitLab and in VS Code with a Mermaid extension).

## 1. System architecture

```mermaid
flowchart LR
  subgraph Browser
    FE["React + TypeScript SPA<br/>customer app · staff console"]
  end
  subgraph Backend["FastAPI backend"]
    API["REST routers<br/>auth · orders · tickets · refunds · escalations · admin"]
    AUTHZ["JWT auth + RBAC<br/>customer / agent / admin"]
    AG["AI agent orchestrator<br/>(max 6 steps, allow-listed tools)"]
    LLM["LLM provider<br/>mock (offline) | OpenAI-compatible"]
    T["Tools<br/>get_order_details · search_return_policy<br/>process_refund · escalate_to_human"]
    RS["Refund service<br/>FINAL AUTHORITY on eligibility + execution"]
    POL["Policy retrieval (BM25)<br/>policies/return_policy.md"]
    SIM["Simulated payment gateway"]
    AUD["Audit log"]
  end
  DB[("PostgreSQL")]
  HUMAN["Support agent / admin"]

  FE -- "HTTPS + Bearer JWT" --> API
  API --> AUTHZ
  API --> AG
  AG <--> LLM
  AG --> T
  T --> RS
  T --> POL
  RS --> SIM
  RS --> AUD
  API --> DB
  RS --> DB
  AUD --> DB
  RS -- "> ₹5,000: pending_review + escalation" --> HUMAN
  HUMAN -- "approve / reject / request info" --> API
```

Key design rule: **the LLM only proposes tool calls.** Identity, ticket and authorization are injected server-side; the refund service re-validates everything and is the only code that creates refunds.

## 2. Refund decision flow

```mermaid
flowchart TD
  A["Customer message / refund form"] --> B{"Order ID known?"}
  B -- no --> Q["Ask for order ID (no tools called)"]
  B -- yes --> C["get_order_details (ownership enforced server-side)"]
  C -- "not found / not yours" --> E1["Safe 'couldn't find that order' (no data leaked)"]
  C -- ok --> D["search_return_policy(category) — RAG"]
  D --> F["process_refund → refund service"]
  F --> G{"Delivered?"}
  G -- no --> R1["Reject: not delivered"]
  G -- yes --> H{"Within category window?"}
  H -- no --> R2["Reject: window expired (audit event)"]
  H -- yes --> I{"Live refund already exists?"}
  I -- yes --> R3["Reject: duplicate (409)"]
  I -- no --> J{"Amount ≤ order total?"}
  J -- no --> R4["Reject: invalid amount"]
  J -- yes --> K{"Amount > ₹5,000?"}
  K -- yes --> L["Refund = pending_review + Escalation (high)"]
  L --> M["Staff approves / rejects → audit + customer notified"]
  K -- no --> N["Refund = processed (simulated txn ref)"]
```

## 3. Entity-relationship diagram

```mermaid
erDiagram
  USERS ||--o{ ORDERS : places
  USERS ||--o{ TICKETS : opens
  ORDERS ||--o{ TICKETS : "optionally linked"
  TICKETS ||--o{ MESSAGES : contains
  ORDERS ||--o{ REFUNDS : "refunded by"
  TICKETS ||--o{ REFUNDS : "tracked on"
  TICKETS ||--o{ ESCALATIONS : escalated_as
  REFUNDS ||--o| ESCALATIONS : "reviewed via"
  TICKETS ||--o{ INTERNAL_NOTES : "staff notes"
  USERS ||--o{ AUDIT_LOGS : "acts in"

  USERS { int id PK; string name; string email UK; string password_hash "argon2id"; string role "customer|agent|admin"; bool is_active; datetime created_at }
  ORDERS { int id PK; string order_number UK; int customer_id FK; string status; string item_name; string category; numeric total_amount; date delivery_date; datetime created_at }
  TICKETS { int id PK; int customer_id FK; int order_id FK "nullable"; string subject; text description; string category; string status; string priority; datetime created_at; datetime updated_at }
  MESSAGES { int id PK; int ticket_id FK; string sender_type "customer|ai_agent|staff|system"; int sender_id FK; text content; json meta "tool trace"; datetime created_at }
  REFUNDS { int id PK; int order_id FK; int ticket_id FK; numeric amount; text reason; string status "processed|pending_review|rejected"; int requested_by FK; int reviewed_by FK; string idempotency_key UK; string transaction_ref; datetime created_at; datetime reviewed_at }
  ESCALATIONS { int id PK; int ticket_id FK; int refund_id FK; text summary; string priority; int assigned_to FK; string status; string decision; text internal_note; json context; datetime created_at; datetime decided_at }
  INTERNAL_NOTES { int id PK; int ticket_id FK; int author_id FK; text content; datetime created_at }
  AUDIT_LOGS { int id PK; int actor_id FK; string actor_type; string action; string entity_type; int entity_id; json details; datetime created_at }
```

**Integrity guarantees in the database itself:** FK constraints; `CHECK` on role, order total and refund amount; unique `refunds.idempotency_key`; and a **partial unique index `uq_refunds_one_active_per_order`** (one `processed`/`pending_review` refund per order) so even racing requests cannot create a duplicate refund. Indexes cover FK columns and the filter/sort columns (`tickets.status/priority/created_at`, `messages.created_at`, `audit_logs.action/created_at`, entity lookup).
