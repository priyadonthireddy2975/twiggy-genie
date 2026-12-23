# AI Usage Log

## Project: Twiggy Genie

This document records AI-assisted development, technical
decisions, troubleshooting, corrections, and verification
performed throughout the challenge.

---

## Day 1 — December 23, 2026

### AI Tools Used

- ChatGPT: Architecture planning, code generation,
  troubleshooting, security recommendations, and testing guidance.

### Development Environment

- Initialized a public GitHub repository.
- Configured Node.js, npm, Git, and Docker.
- Resolved Windows PATH configuration issues.
- Installed WSL 2 to enable Docker Desktop.
- Established the project folder structure.

### Architecture and Dataset

- Selected TypeScript, Express, PostgreSQL, and Prisma ORM.
- Analyzed the supplied dataset and sample user intents.
- Identified 8 prompt-injected restaurant descriptions.
- Identified sample requests containing unavailable catalog items.
- Designed relational database models for users, restaurants,
  dishes, carts, confirmations, and orders.
- Configured PostgreSQL using Docker Compose.
- Implemented an idempotent database seed script.

### Backend Development

- Implemented the Express backend and health endpoint.
- Configured Prisma Client for PostgreSQL connectivity.
- Implemented user registration and login.
- Added bcrypt password hashing and JWT authentication.
- Added input validation using Zod.
- Added authentication endpoint rate limiting.
- Implemented authenticated profile retrieval and updates.
- Implemented cart invalidation on profile changes.
- Implemented the required POST /api/eval/token endpoint.
- Ensured evaluation users receive separate identities,
  profiles, carts, and bearer tokens.

### AI-Assisted Troubleshooting and Corrections

| Issue | Resolution |
|---|---|
| Node.js and npm not recognized | Corrected Windows PATH configuration |
| Docker Desktop could not start | Installed WSL 2 |
| Docker Compose configuration missing | Created the Docker Compose file |
| Invalid multiline Prisma relations | Corrected relation declarations |
| Missing Prisma datasource URL | Corrected Prisma configuration |
| TypeScript module resolution error | Added TypeScript configuration |
| Dependency security vulnerabilities | Applied patched dependency overrides |
| Deprecated rate-limit import | Replaced with the named import |

### Human Verification

All generated code was implemented, executed, and tested
in the local development environment.

Verification included database migration, dataset seeding,
API testing, authentication testing, and dependency auditing.

### Verified Results

| Metric | Result |
|---|---|
| Restaurants imported | 120 |
| Dishes imported | 3,000 |
| Closed restaurants | 9 |
| Invalid dish references | 0 |
| Authentication tests passed | 7/7 |
| Authentication tests failed | 0 |
| Authentication test execution time | 3.27 seconds |
| Vulnerabilities after dependency fixes | 0 reported by npm audit |

The authentication tests are separate from the mandatory
AI ordering intent evaluations, which are planned for
subsequent development.

### Security Practices

- Actual credentials are stored in the ignored `.env` file.
- `.env.example` contains placeholders only.
- Passwords are hashed before database storage.
- Password hashes are excluded from public API responses.
- Authentication tokens have an expiration period.
- User identities are derived from verified bearer tokens.
- Invalid and unauthenticated requests are rejected.
- Profile updates are isolated to the authenticated user.

---

## Responsible AI Usage

AI is used as a development assistant, not as a replacement
for human understanding, technical verification, or testing.

Generated suggestions are reviewed, tested, and corrected
before integration. Evaluation results are based on actual
execution rather than AI-generated estimates.

This document will be updated throughout the five-day
development period.