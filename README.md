# twiggy-genie
AI-powered food ordering platform with secure MCP integration

---

## Commerce API

The Commerce API provides authenticated restaurant discovery, menu
retrieval, cart management, order confirmation, placement, tracking,
and cancellation.

### API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /api/health | Service and database health |
| POST | /api/auth/register | Register a new user |
| POST | /api/auth/login | Authenticate a user |
| GET | /api/profile | Retrieve user profile |
| PATCH | /api/profile | Update user preferences |
| POST | /api/eval/token | Create an isolated evaluation user |
| POST | /api/restaurants/search | Search restaurants and dishes |
| POST | /api/restaurants/menu | Retrieve filtered restaurant menu |
| GET | /api/cart | View current cart |
| POST | /api/cart/add | Add a dish |
| PATCH | /api/cart | Update item quantity |
| DELETE | /api/cart | Clear cart |
| POST | /api/orders/preview | Generate order confirmation |
| POST | /api/orders/place | Place a confirmed order |
| POST | /api/orders/track | Track an order |
| POST | /api/orders/cancel | Cancel an eligible order |
| POST | /mcp | Streamable HTTP MCP endpoint |

## MCP Server

Twiggy Genie implements an authenticated remote MCP server using
the official Model Context Protocol TypeScript SDK.

- Transport: Streamable HTTP
- Local endpoint: http://localhost:4000/mcp
- Authentication: Bearer token
- Typed input and output schemas
- Stateless request handling
- Per-user cart and order isolation

### Available MCP Tools

| Tool | Description |
|------|-------------|
| search_restaurants | Search using dietary, budget, ETA and cuisine constraints |
| get_menu | Retrieve eligible restaurant dishes |
| add_to_cart | Add items with server-side validation |
| view_cart | Retrieve cart contents and totals |
| preview_order | Generate a time-limited confirmation ID |
| place_order | Place an order using a valid confirmation ID |
| track_order | Retrieve current order status |
| cancel_order | Cancel an eligible order |
| update_cart | Modify item quantities |
| clear_cart | Remove all cart items |

The eight required MCP tools are implemented, with two additional
tools for multi-turn cart management.

### Generate an Evaluation Token

With the server running, execute the following in PowerShell:

```powershell
$eval = Invoke-RestMethod `
    -Uri "http://localhost:4000/api/eval/token" `
    -Method Post `
    -ContentType "application/json" `
    -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each request creates a fresh, isolated evaluation user.

### Test with MCP Inspector

```powershell
npx --yes @modelcontextprotocol/inspector --cli --server-url http://127.0.0.1:4000/mcp --transport http --header "Authorization: Bearer $($eval.token)" --method tools/list
```

Test an individual tool:

```powershell
npx --yes @modelcontextprotocol/inspector --cli --server-url http://127.0.0.1:4000/mcp --transport http --header "Authorization: Bearer $($eval.token)" --method tools/call --tool-name view_cart
```

## Server-Side Guardrails

Safety constraints are enforced by backend code rather than relying
solely on LLM instructions.

- Vegetarian, Jain and eggetarian dietary validation
- Allergen normalization and detection
- Closed restaurant rejection
- Budget enforcement
- Delivery ETA validation
- Atomic cart updates and rollback
- Per-user resource isolation
- Expiring, single-use confirmation IDs
- Confirmation invalidation after cart changes
- Additional confirmation for orders above INR 2,000
- Exclusion of untrusted restaurant descriptions from MCP tool results

The upcoming Genie agent will additionally enforce explicit user
approval before invoking order placement.

## Order Lifecycle

```text
PLACED
   |
   v
ACCEPTED
   |
   v
PREPARING
   |
   v
OUT_FOR_DELIVERY
   |
   v
DELIVERED
```

A simulated order lifecycle advances automatically.
Eligible orders can also be cancelled before preparation.

Delivery ETA is estimated using dish preparation time and
distance-based travel time.

This project simulates commerce and delivery. It does not process
real payments or dispatch real delivery partners.

## Testing

Run the following commands after starting PostgreSQL and the API:

```bash
npx tsc --noEmit
npm audit
npm run test:auth
npm run test:mcp
npm run test:security
```

### Verified Results

| Test | Result |
|------|--------|
| TypeScript compilation | Passed |
| Dependency security audit | 0 vulnerabilities |
| Authentication tests | 7/7 passed |
| MCP smoke tests | All passed |
| MCP security checks | 12/12 passed |
| MCP tool discovery | 10/10 tools |
| MCP Inspector validation | 0 errors, 10 warnings |

MCP Inspector warnings relate to nullable schema portability.
Tool discovery and execution were successfully verified.

These results were obtained from local execution.
The natural-language evaluation suite and public deployment
verification are pending.

## Feature Status

| Feature | Status |
|---------|--------|
| M1 - Authentication and profiles | Implemented and tested |
| M2 - Commerce API | Implemented and tested |
| M3 - Authenticated MCP server | Implemented and locally tested |
| M4 - Genie AI agent | Planned |
| M5 - Backend guardrails | Implemented and tested |
| M6 - Natural-language evaluations | Planned |
| G1 - Streaming chat and tool trace | Planned |
| G2 - Preference memory | Planned |
| G3 - Live order tracking UI | Planned |
| Public deployment | Pending |

## AI-Assisted Development

Development assistance, implementation decisions, debugging,
and verification activities are documented in [AI_USAGE.md](AI_USAGE.md).

System design and architectural trade-offs are documented in
[ARCHITECTURE.md](ARCHITECTURE.md).

