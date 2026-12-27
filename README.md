# twiggy-genie
AI-powered food ordering platform with secure MCP integration

---

## Local Setup

Requirements: Node.js, npm, Git and Docker Desktop.

1. Clone the repository.
2. Run `npm ci`.
3. Copy `.env.example` to `.env` if it does not exist.
4. Configure the required environment variables.
5. Run `docker compose up -d`.
6. Run `npx prisma migrate deploy`.
7. Run `npx prisma generate`.
8. Run `npm run db:seed`.
9. Run `npm run dev`.

The API runs at http://localhost:4000.

## Dataset

- 120 restaurants
- 3,000 dishes
- 6 cities
- 40 sample intents
- 9 closed restaurants

## Commerce API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | Health check |
| POST | /api/auth/register | Registration |
| POST | /api/auth/login | Login |
| GET | /api/profile | View profile |
| PATCH | /api/profile | Update profile |
| POST | /api/eval/token | Evaluation token |
| POST | /api/restaurants/search | Restaurant search |
| POST | /api/restaurants/menu | Restaurant menu |
| GET | /api/cart | View cart |
| POST | /api/cart/add | Add item |
| PATCH | /api/cart | Update cart |
| DELETE | /api/cart | Clear cart |
| POST | /api/orders/preview | Preview order |
| POST | /api/orders/place | Place order |
| POST | /api/orders/track | Track order |
| POST | /api/orders/cancel | Cancel order |
| POST | /mcp | MCP endpoint |

## MCP Server

The official MCP TypeScript SDK provides an authenticated
Streamable HTTP endpoint at http://localhost:4000/mcp.

### Available Tools

| Tool | Purpose |
|---|---|
| search_restaurants | Filter restaurants and dishes |
| get_menu | Retrieve a restaurant menu |
| add_to_cart | Add validated dishes |
| view_cart | View current cart |
| preview_order | Generate a confirmation ID |
| place_order | Place a confirmed order |
| track_order | Track order status |
| cancel_order | Cancel an eligible order |
| update_cart | Modify quantities |
| clear_cart | Remove cart items |

All eight required tools and two additional cart tools
are implemented.

### Generate Evaluation Token

```powershell
$eval = Invoke-RestMethod `
    -Uri "http://localhost:4000/api/eval/token" `
    -Method Post `
    -ContentType "application/json" `
    -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each request creates a fresh isolated evaluation user.

### MCP Inspector

```powershell
npx --yes @modelcontextprotocol/inspector --cli --server-url http://127.0.0.1:4000/mcp --transport http --header "Authorization: Bearer $($eval.token)" --method tools/list
```

## Security and Guardrails

- Bearer-token authentication and user isolation
- Dietary and allergen validation
- Closed restaurant rejection
- Budget and delivery ETA enforcement
- Transactional cart updates and rollback
- Expiring, single-use order confirmation IDs
- Cart version and confirmation validation
- Protection against confirmation replay
- Additional confirmation above INR 2,000
- Exclusion of untrusted restaurant descriptions

The planned Genie agent will enforce explicit user approval
before order placement.

## Order Lifecycle

PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED

Eligible orders can be cancelled before preparation.
Delivery and order progression are simulated.

## Testing

```bash
npx tsc --noEmit
npm audit
npm run test:auth
npm run test:mcp
npm run test:security
```

### Verified Results

| Test | Result |
|---|---|
| TypeScript compilation | Passed |
| npm audit | 0 vulnerabilities |
| Authentication | 7/7 passed |
| MCP smoke tests | All passed |
| MCP security | 12/12 passed |
| MCP tool discovery | 10/10 tools |
| MCP Inspector | 0 errors, 10 warnings |

Inspector warnings relate to nullable schema portability.
These results were verified locally.

## Feature Status

| Requirement | Status |
|---|---|
| M1 - Authentication and profiles | Implemented and tested |
| M2 - Commerce API | Implemented and tested |
| M3 - MCP server | Implemented and locally verified |
| M4 - Genie agent | Planned |
| M5 - Backend guardrails | Implemented and tested |
| M6 - Natural-language evaluations | Planned |
| Streaming chat | Planned |
| Preference memory | Planned |
| Live tracking UI | Planned |
| Public deployment and demo login | Pending |

## Documentation

- [System Architecture](ARCHITECTURE.md)
- [AI Usage Log](AI_USAGE.md)
- [Environment Template](.env.example)

