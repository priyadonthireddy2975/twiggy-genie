# AI Usage Log

## Day 1 — December 23, 2026

AI tool: ChatGPT

### Assistance
- Project architecture and technology selection.
- Dataset analysis and identification of edge cases.
- Docker and PostgreSQL configuration.
- Prisma database schema and seed script.
- Troubleshooting Windows PATH and WSL setup.
- Resolving dependency security vulnerabilities.

### Corrections
- Fixed invalid multiline Prisma relation declarations.
- Corrected Prisma database URL configuration.
- Applied patched dependency overrides instead of
  forcing a breaking Prisma upgrade.

### Verification
- Validated the Prisma schema.
- Imported 120 restaurants and 3,000 dishes.
- Confirmed 9 closed restaurants.
- Re-ran seeding without duplicate records.
- npm audit reported zero known vulnerabilities.