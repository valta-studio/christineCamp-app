# CLAUDE.md — CampReg

Multitenant guest-registration SaaS for campsites in Austria (AT) and the Czech Republic (CZ).
Core jobs: read guest ID documents (MRZ), maintain the statutory guest registers
(AT Gästeverzeichnis / CZ domovní kniha), and report to authorities (CZ Ubyport,
AT municipal e-Gästeblatt) on time.

## Stack & infrastructure

- Next.js 15+ (App Router, RSC, Server Actions), TypeScript strict, Tailwind
- PostgreSQL 16 + Drizzle ORM, multitenancy via **Row-Level Security (RLS)**
- Better Auth (sessions carry `userId`, `tenantId`, `role`)
- Zod for all input/output schemas (shared client/server)
- BullMQ + Redis for background jobs (reports, alerts, retention deletion)
- MinIO (dev) / Hetzner Object Storage (prod, EU) for signatures & Doručenka PDFs
- Vitest (unit), Playwright (e2e), SQL tests for RLS policies

**Development runs entirely in Docker** (`docker compose up`).
**Production runs on Hetzner Cloud** (Falkenstein/Nuremberg — EU data residency by
default) as Docker containers behind Caddy. See `deploy/README.md`.

## Environments

| | Dev (Docker Compose) | Prod (Hetzner) |
|---|---|---|
| App | `app` container, hot reload via bind mount | `app` container, Next.js `output: 'standalone'` image |
| Worker | `worker` container (tsx watch) | `worker` container (same image, `CMD node worker.js`) |
| DB | `postgres:16` container + volume | `postgres:16` container, dedicated volume, nightly `pg_dump` + WAL archiving to Storage Box |
| Redis | `redis:7` container | `redis:7` container (jobs only — safe to flush) |
| Storage | `minio` container | Hetzner Object Storage (S3 API) |
| Mail | `mailpit` container (catch-all UI :8025) | Postmark/Resend (EU) |
| TLS/proxy | none | `caddy` container (auto-TLS) |
| Deploy | — | GitHub Actions → build → push ghcr.io → SSH `docker compose pull && up -d` (or Coolify) |

## Commands

```bash
docker compose up -d                     # full dev stack (app :3000, mailpit :8025, minio :9001)
docker compose exec app pnpm db:generate # drizzle-kit generate migrations
docker compose exec app pnpm db:migrate  # apply migrations
docker compose exec app pnpm db:seed     # seed demo tenants (1 AT, 1 CZ) + reference data
docker compose exec app pnpm test        # vitest unit tests
docker compose exec app pnpm test:rls    # tenant-isolation tests (MUST pass before merge)
docker compose exec app pnpm test:e2e    # playwright (against the compose stack)
docker compose exec app pnpm lint && docker compose exec app pnpm typecheck
docker compose logs -f worker            # watch job processing
```

Never run pnpm directly on the host; the container is the only supported dev
environment (parity with prod). Node deps live in a named volume.

## Directory map

```
/app
  /(dashboard)/[tenant]/...     owner/manager UI (registers, reports, settings)
  /(reception)/[tenant]/checkin keyboard-first check-in, MRZ field autofocus
  /(guest)/c/[token]            guest self-check-in (mobile-first)
/lib
  /mrz          ICAO 9303 parser (TD1/TD2/TD3, check digits) — pure functions
  /compliance   at.ts, cz.ts — field rules, deadline clocks, retention math
  /ubyport      web-service client, UNL generator, receipt archiving
  /feratel      AT municipal e-Gästeblatt adapter
/db             drizzle schema, migrations, RLS policies (SQL)
/jobs           BullMQ workers: report-dispatch, deadline-alerts, retention-delete
/deploy         Dockerfile, docker-compose.prod.yml, Caddyfile, backup scripts, README
/tests          unit, rls, e2e
docker-compose.yml               # dev stack
```

## Hard rules (never violate)

1. **Tenant isolation.** Every tenant-owned table has `tenant_id`. All queries go
   through `withTenant(tenantId, fn)` which opens a transaction and runs
   `set local app.tenant_id` (SET LOCAL inside an explicit transaction — pool-safe).
   NEVER query tenant tables outside that wrapper. App connects as a non-superuser
   role so RLS actually applies. Every new tenant table gets an RLS policy + a case
   in `tests/rls/`.
2. **No document images.** Store extracted fields + raw MRZ text only. Never
   persist photos/scans of passports or ID cards. Signature images (AT) are the
   only stored image, in object storage, referenced by `signature_object_key`.
3. **Server-side re-validation.** Client-extracted MRZ data is untrusted: re-run
   check-digit validation in the Server Action; failed checks require explicit
   human confirmation (`confirmedDespiteChecksum: true` + audit entry).
4. **Compliance logic lives only in `/lib/compliance`.** UI and jobs consume
   `requiredFields() / validate() / deadlines() / retentionDate()`. Never hardcode
   country rules in components or workers.
5. **Authority submissions are jobs, not request handlers.** Idempotent, retried
   with backoff, receipt archived, failures land in the dead-letter queue and
   surface as dashboard tasks. Never fire-and-forget.
6. **EU data residency.** Hetzner region eu-central only; no subprocessor/SDK/
   telemetry that ships personal data outside the EU. Secrets (Ubyport/feratel
   credentials, S3 keys) come from env/secret files — never in the DB, repo, or images.
7. **Audit everything on guest records**: create/update/delete and every
   submission writes to `audit_log` (actor, diff, timestamp).
8. **Data survives containers.** Postgres and MinIO use named volumes; any change
   to `deploy/` must keep the backup path (nightly dump + WAL to Storage Box) intact.
   Migrations run as a one-shot container step on deploy, never automatically at
   app boot in prod.

## Domain rules cheat-sheet

AT (Meldegesetz): register entry within 24 h of arrival; fields = names per
document, DOB, gender (männlich/weiblich/divers/inter/offen/keine Angabe), doc
type+number, home address, arrival/departure, guest signature; co-travelling
family members = name + DOB rows; stay > 2 months → flag "Meldezettel required";
retention 7 years from last entry.

CZ (z. 326/1999 Sb.): applies to every guest without CZ citizenship incl.
children; fields = name, DOB, nationality, doc number, visa number if issued,
purpose-of-stay code (official číselník in reference data), home address abroad,
stay start/end; police report within 3 working days (CZ holiday calendar in
`lib/compliance/cz-calendar.ts`); primary channel Ubyport web service, fallback
UNL export (spec pinned in `lib/ubyport/SPEC.md` — golden-file tests in
`tests/unit/ubyport`); retention 6 years from last entry. Printed, signed
Doručenka sheets are a first-class workflow (physical domovní kniha).

## Conventions

- Server Actions for all mutations: `zod parse → auth/role check → withTenant → work → audit`.
- RSC by default; client components only for MRZ input, signature pad, camera scan.
- Dates: store `date` for stay dates, `timestamptz` for events; all deadline math
  in the tenant's timezone via `lib/time.ts`. Never `new Date()` arithmetic inline.
- Naming: DB snake_case, TS camelCase, Zod schemas `XxxSchema`, one schema per legal form.
- Errors: typed `Result<T, DomainError>` returns from lib code; no thrown strings.
- i18n: user-facing strings via `next-intl` (de, cs, en). No hardcoded copy in JSX.
- Migrations are append-only; never edit an applied migration.
- One production image serves both app and worker (different CMD) — keep worker
  deps out of client bundles.

## Definition of done (every task)

typecheck + lint clean · unit tests for new lib code · RLS test if schema touched ·
audit log covered for guest-data mutations · works inside `docker compose up` from
a clean clone · no rule 1–8 violations · `IMPLEMENTATION_PLAN.md` checkbox ticked
with a one-line note.

## Pointers

- `IMPLEMENTATION_PLAN.md` — phased task list; work top-to-bottom unless told otherwise.
- `deploy/README.md` — Hetzner runbook: provisioning, deploy, rollback, backup/restore drill.
- `lib/ubyport/SPEC.md` — pinned official Ubyport v2 UNL spec (do not guess the format;
  if the file is missing, STOP and ask the human to supply the official Příloha 3).
- `.claude/commands/` — repo slash-commands (`/rls-check`, `/new-migration`, `/compliance-review`).