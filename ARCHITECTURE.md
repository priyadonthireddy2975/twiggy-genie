# Twiggy Genie Architecture

## System Design

```mermaid
flowchart TD
    A[Genie Web Agent] --> B[MCP Server]
    C[External AI Assistants] --> B
    B --> D[Commerce Service]
    E[REST API] --> D
    D --> F[Guardrail Engine]
    F --> G[Prisma ORM]
    H[Authentication Service] --> G
    G --> I[(PostgreSQL)]
```

The commerce service, MCP server, full guardrail engine,
and web agent are planned for subsequent development.

## Database Models

- User: Authentication and dietary preferences.
- Restaurant: Catalog and availability.
- Dish: Menu, price and allergen metadata.
- Cart: User-owned active shopping cart.
- CartItem: Dish quantities.
- OrderConfirmation: Expiring, single-use confirmation.
- Order: Order lifecycle and delivery details.
- OrderItem: Historical order snapshots.

## Design Decisions

- PostgreSQL provides relational integrity and transactions.
- Each user has an independent cart.
- Cart versions support confirmation invalidation.
- Dietary and address profile changes reset the cart.
- Order snapshots preserve historical prices.
- JWT authentication identifies users independently of
  model-generated tool arguments.
- Evaluation users are created with separate identities.
- City-centre coordinates are used when precise delivery
  coordinates are unavailable.
- Restaurant descriptions are untrusted data.
  Future agent tools will exclude injected instructions.

## Trade-offs

A modular backend simplifies development and deployment
compared with distributed microservices.

The initial cart model supports a single restaurant per cart
to simplify delivery estimates and transaction consistency.

---

## System Architecture

```mermaid
flowchart TD
    A[External MCP Clients] --> B[Authenticated MCP Endpoint]
    W[Genie Web App - Planned] --> G[Genie AI Agent - Planned]
    G --> B
    B --> C[Commerce Service Layer]
    R[REST API] --> C
    C --> D[Server-Side Guardrails]
    D --> E[Prisma ORM]
    E --> F[(PostgreSQL)]
    S[Order Lifecycle Simulator] --> E
```

Both external MCP clients and the planned Genie agent use the
same MCP tools and underlying commerce services.

This architecture avoids duplicating business logic and ensures
consistent safety enforcement across different AI assistants.

## Data Model

```mermaid
erDiagram
    USER ||--|| CART : owns
    USER ||--o{ ORDER : places
    USER ||--o{ ORDER_CONFIRMATION : receives
    RESTAURANT ||--o{ DISH : offers
    RESTAURANT ||--o{ CART : serves
    RESTAURANT ||--o{ ORDER : fulfills
    CART ||--o{ CART_ITEM : contains
    DISH ||--o{ CART_ITEM : references
    CART ||--o{ ORDER_CONFIRMATION : generates
    ORDER_CONFIRMATION ||--o| ORDER : authorizes
    ORDER ||--o{ ORDER_ITEM : contains
```

### Data Model Trade-offs

| Decision | Reason | Trade-off |
|----------|--------|-----------|
| PostgreSQL | Relational integrity and transactional consistency | Requires database infrastructure |
| Prisma ORM | Type-safe database operations and migrations | Additional abstraction layer |
| One active cart per user | Simplifies isolation and checkout | Multiple simultaneous carts are not supported |
| One restaurant per cart | Keeps delivery ETA and fulfillment predictable | Users cannot combine multiple restaurants in one order |
| Order item snapshots | Preserves historical prices and item information | Duplicates selected catalogue data |
| Integer prices | Avoids floating-point rounding errors | Current dataset uses whole rupee prices |
| Persistent confirmations | Supports expiry, ownership and replay protection | Additional database records |

## Secure Order Confirmation Flow

```mermaid
sequenceDiagram
    participant A as MCP Client
    participant M as MCP Server
    participant C as Commerce Service
    participant D as PostgreSQL

    A->>M: preview_order
    M->>C: Validate cart and ownership
    C->>D: Store confirmation and cart snapshot
    D-->>C: Confirmation ID
    C-->>A: Cart preview and confirmation ID
    Note over A: User approval required by assistant
    A->>M: place_order with confirmation ID
    M->>C: Validate confirmation
    C->>D: Atomic order creation and confirmation consumption
    D-->>C: Order created
    C-->>A: Order ID and status
```

### Why Confirmation IDs Are Enforced in Code

An LLM prompt alone cannot guarantee that an order will only be
placed after confirmation.

The backend therefore requires a valid confirmation ID that is:

- Associated with the authenticated user.
- Associated with the user's current cart.
- Bound to the cart version and snapshot.
- Valid for five minutes.
- Usable only once.
- Invalidated when the cart changes.
- Subject to additional confirmation for high-value orders.

Confirmation consumption, order creation and cart clearing occur
within a database transaction.

This prevents confirmation replay and stale-cart checkout.

The backend verifies confirmation state. Explicit human approval
must additionally be enforced by the calling assistant or Genie
agent, since an MCP request alone cannot prove human consent.

## Guardrail Enforcement

| Threat | Mitigation |
|--------|------------|
| Allergen exposure | Normalize allergens and validate dish ingredients |
| Dietary violation | Validate dish type and Jain compatibility |
| Closed restaurant | Reject cart additions and unsafe checkout |
| Budget violation | Validate cart totals before committing changes |
| ETA violation | Enforce delivery time constraints |
| Prompt injection | Exclude untrusted restaurant descriptions from tool results |
| Unauthorized access | Authenticate requests and filter resources by user ID |
| Confirmation replay | Single-use confirmation records |
| Stale confirmation | Cart version and snapshot validation |
| High-value orders | Additional confirmation stage |

Safety checks are performed during commerce operations, not merely
during restaurant search.

Failed cart modifications are rolled back, preserving the previous
valid cart state.

## MCP Transport and Authentication

The MCP server uses the official TypeScript SDK with Streamable HTTP
transport at `/mcp`.

Authentication is performed on each request using a bearer token.

The current implementation uses stateless request handling to avoid
maintaining persistent MCP sessions in server memory.

Benefits:

- Simplified horizontal scaling.
- Per-request authentication.
- Reduced shared session state.
- Consistent access control across tools.

Allowed hosts and origins can be configured for local development
and deployment.

## Delivery ETA Calculation

Delivery ETA consists of:

```text
ETA = Preparation Time + Estimated Travel Time
```

The implementation uses the Haversine distance between the user
and restaurant coordinates.

Simulation assumptions:

- Road distance multiplier: 1.25
- Average delivery speed: 24 km/h
- Minimum travel time: 5 minutes
- City-centre coordinates are used when precise evaluation-user
  coordinates are unavailable.

These are deterministic estimates, not live traffic predictions.

## Order Lifecycle Simulator

| Time since placement | Status |
|----------------------|--------|
| 0 seconds | PLACED |
| 10 seconds | ACCEPTED |
| 25 seconds | PREPARING |
| 55 seconds | OUT_FOR_DELIVERY |
| 90 seconds | DELIVERED |

The simulator periodically updates orders stored in PostgreSQL.

Order progression can be derived from the stored placement
timestamp, allowing tracking to recover after a server restart.

Cancellation is permitted only before preparation begins.

## Planned Genie Agent Architecture

The next development phase will introduce:

- LLM-based natural-language ordering.
- Real MCP client integration.
- Multi-turn conversation context.
- Streaming assistant responses.
- Visible tool execution traces.
- Live cart synchronization.
- Explicit user approval before order placement.
- Natural-language evaluation using the supplied sample intents.

These capabilities are planned and are not included in the
verified Day 2 implementation.
