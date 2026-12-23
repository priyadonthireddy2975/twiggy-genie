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