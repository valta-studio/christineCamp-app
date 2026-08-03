# IMPLEMENTATION_PLAN.md — CampReg (Hetzner + Docker edition)

Task list designed for execution with Claude Code. Work phases in order; within a
phase, tasks are ordered by dependency. Each task has acceptance criteria (AC).
Tick the box and append a one-line completion note (date, PR/commit).

Legend: ⛔ = blocked on external input from the human (get these moving in Phase 0).

> **Scope note (2026-07-16):** current build targets all non-blocked tasks through
> M1 on the dev stack only. Deferred by decision: 0.2 (prod image/deploy),
> 0.7 (backups), 1.10 (first deploy). Blocked as designed: 0.8, 0.9 — therefore
> the UNL half of 1.8 is also deferred (CSV export only; never guess the format).

Infrastructure baseline: **develop in Docker Compose, deploy as Docker containers
on Hetzner Cloud (eu-central)**. No managed BaaS; Postgres, Redis, and object
storage are part of the stack we run.

---

## Phase 0 — Foundations

- [x] **0.1 Scaffold repo + dev Docker stack**  ✅ 2026-07-16 be67c83/f85b26d — stack verified: app :3000, mailpit, minio, worker heartbeat; CI workflow added
  Next.js 15 (App Router, TS strict), Tailwind, pnpm, ESLint/Prettier, Vitest,
  Playwright. `docker-compose.yml` with services: `app` (node:22-slim, bind-mounted
  src, named volume for node_modules, hot reload), `worker` (tsx watch), `postgres:16`
  (+healthcheck, volume), `redis:7`, `minio` (+bucket bootstrap), `mailpit`.
  `.env.example` covering every service.
  AC: `git clone && docker compose up` on a clean machine yields app on :3000,
  mailpit :8025, minio console :9001; CI (GitHub Actions) runs lint+typecheck+unit
  in the same app image.

- [ ] **0.2 Production image + deploy skeleton** (`/deploy`)  ⏸ deferred by scope decision 2026-07-16 (dev stack only)
  Multi-stage `Dockerfile` (deps → build → `output:'standalone'` runner, non-root
  user, ~150MB target); same image runs worker via alternate CMD.
  `docker-compose.prod.yml`: caddy (auto-TLS), app, worker, postgres, redis,
  one-shot `migrate` service. `Caddyfile`, `deploy/README.md` runbook
  (provision Hetzner CX/CAX + firewall, volume for /var/lib/postgresql, deploy,
  rollback = previous image tag, restore drill).
  AC: `docker compose -f deploy/docker-compose.prod.yml up` serves the app over
  HTTPS on a test VM; image builds in CI and pushes to ghcr.io.

- [x] **0.3 Drizzle + base schema + RLS harness**  ✅ 2026-07-16 8dff353 — two-role model, withTenant set_config pattern, 11 RLS tests green
  Tables: `organizations`, `tenants`, `users`, `tenant_memberships`, `audit_log`.
  App DB role is non-superuser (RLS applies). `withTenant(tenantId, fn)` opens a
  transaction and runs `set local app.tenant_id` (SET LOCAL in explicit tx —
  pool-safe). RLS enabled + policies on all tenant tables. Migrations run via the
  one-shot `migrate` container, never at app boot.
  AC: `pnpm test:rls` (in-container) proves tenant A cannot read/write tenant B
  rows through the app role, and queries outside `withTenant` fail on tenant tables.

- [x] **0.4 Auth + tenant context**  ✅ 2026-07-16 8ddcade — Better Auth, per-request membership, e2e proves 404 on foreign tenant
  Better Auth email/password; membership roles owner/manager/reception/readonly;
  middleware resolves `[tenant]` segment → membership check → session context.
  AC: e2e test: user with membership in T1 gets 404/403 on T2 routes.

- [x] **0.4a Password reset & change**  ✅ 2026-07-28 — forgot-password email flow (Better Auth `sendResetPassword`, localized link email) + per-user password change section on settings, visible to all roles

- [x] **0.5 Audit log plumbing**  ✅ 2026-07-16 272446f — mutate() wrapper, atomic audit rows incl. rollback test
  `audit(actor, action, entity, id, diff)` called from a `mutate()` wrapper used by
  all Server Actions.
  AC: unit test proves guest create/update writes an audit row with diff.

- [x] **0.6 Seed + reference data**  ✅ 2026-07-16 f0e41e5 — idempotent; 199 nationalities via ICU, 91 CZ holidays, placeholder purpose codes
  Seed 1 AT tenant + 1 CZ tenant + demo users; reference tables: ISO-3166 nationality
  codes, CZ public holidays, CZ purpose-of-stay codes (placeholder rows until 0.8).
  AC: `pnpm db:seed` idempotent; login as each demo role works.

- [ ] **0.7 Backups from day one**  ⏸ deferred by scope decision 2026-07-16 (needs Hetzner Storage Box)
  Nightly `pg_dump` container + WAL archiving to Hetzner Storage Box (borg or
  wal-g); MinIO/Object Storage versioning for receipts bucket; documented
  restore procedure.
  AC: scripted restore drill recreates the seeded DB on a scratch container; drill
  documented in `deploy/README.md`.

- [ ] **0.8 ⛔ Request Ubyport web-service access + current UNL v2 spec (human task)**
  Email reguby@pcr.cz per operating rules; obtain Příloha 3 (UNL format) and WS docs;
  commit spec summary to `lib/ubyport/SPEC.md`.
  AC: SPEC.md contains the official field layout; test credentials stored as env secrets.

- [ ] **0.9 ⛔ Obtain official CZ purpose-of-stay číselník + feratel partner docs (human task)**
  AC: purpose codes seeded from official list; feratel API docs linked in `lib/feratel/README.md`.

---

## Phase 1 — Core registration MVP

- [x] **1.1 MRZ library** (`lib/mrz`)  ✅ 2026-07-16 6c3d03a — TD1/TD2/TD3, 100% branch coverage, ICAO specimen cross-validated
  Parse TD1 (3×30), TD2 (2×36), TD3 (2×44); 7-3-1 check digits incl. composite;
  century inference for DOB/expiry; name splitting; normalized `DocumentReadResult`
  with per-check status.
  AC: unit tests with ≥12 fixtures (valid + each check-digit failure + truncated
  input); 100% branch coverage on the parser.

- [x] **1.2 Compliance engines** (`lib/compliance/at.ts`, `cz.ts`)  ✅ 2026-07-16 13a8efc — table-driven deadline tests incl. DST + holiday edges
  Shared interface: `requiredFields(guest)`, `validate(guest)`, `deadlines(guest)`,
  `retentionDate(register)`. AT: 24h entry clock, 6 gender options, >2-month
  Meldezettel flag, 7y retention. CZ: applies to non-CZE nationals incl. children,
  3-working-day police clock using CZ holiday calendar, visa/purpose fields, 6y retention.
  AC: table-driven unit tests for deadline math incl. weekends/holidays/timezone edges.

- [x] **1.3 Bookings + guests schema**  ✅ 2026-07-16 78589fa — 6 tables, per-table RLS policy + isolation spec, migrations via migrate container
  `bookings`, `guests`, `co_travelers`, `police_reports`, `tax_records`,
  `retention_jobs` tables; RLS policies + rls tests for each.
  AC: migrations apply cleanly via the migrate container; `pnpm test:rls` extended and green.

- [x] **1.4 Reception check-in screen** (`/(reception)/[tenant]/checkin`)  ✅ 2026-07-16 388391e — MRZ autofocus/prefill, server re-validation, checksum confirm e2e, audited
  Keyboard-first: autofocused MRZ textarea (hardware swipe readers type here),
  Read → prefill → country-specific fields (from compliance engine) → save.
  Client-side + server-side MRZ re-validation; checksum-fail confirmation flow.
  AC: e2e: swipe-simulated TD3 input → guest saved in <5 interactions; failed
  checksum blocks save until explicit confirm; audit row written.

- [x] **1.5 Signature capture (AT)**  ✅ 2026-07-16 7873355 — canvas pad → Server Action → MinIO, presign render route, AT validate() gate e2e
  Canvas pad component; PNG → MinIO/Object Storage (`signature_object_key`);
  required by AT validate(). Presigned URLs for render; bucket private.
  AC: e2e AT check-in fails without signature, succeeds with; object stored in
  minio in dev via the same S3 client used in prod.

- [x] **1.6 Guest register views**  ✅ 2026-07-16 1086af9 — deadline badges over relative-date fixtures, checkout audited
  `/(dashboard)/[tenant]/register`: RSC table, search/filter, status badges from
  `deadlines()` (24h late / report-due / overdue / reported), checkout action
  (records actual departure).
  AC: e2e over seeded data shows correct badges for on-time, due, and overdue fixtures.
  - [x] **1.6b Edit register entries + bookings**  ✅ 2026-07-20 — dialog edits for guests
    (compliance re-validated via engine, Meldezettel flag recomputed, co-travelers replaced,
    full before/after audit diff; MRZ/signature/timestamps untouched) and bookings
    (label/dates/guest contact, active link expiry follows new stay dates); e2e both.

- [x] **1.7 Printable AT Gästeblatt + CZ sheet**  ✅ 2026-07-16 — A4 print routes single+range, inlined signature, print-media e2e + pdf smoke
  Print-optimized route per guest + "print all in range"; includes signature image.
  AC: Playwright PDF snapshot test; all mandatory fields present.

- [x] **1.8 Exports v1**  ✅ 2026-07-16 09c75c5 — CSV with golden-file tests + audit; UNL half deferred (blocked on 0.8 spec, never guessed)
  Register CSV (both countries); UNL export per pinned SPEC.md with golden-file tests.
  AC: golden files match byte-for-byte; export marks guests
  `police_reports(method='unl', status='exported')`.

- [x] **1.9 Tenant settings**  ✅ 2026-07-16 0e7c0d3 — AT/CZ identity forms, env-secret presence, UNL gating messages e2e
  Site identity forms: AT (Gemeinde/Meldebehörde), CZ (IDUB, zkratka, okres);
  credentials via env-backed secret abstraction.
  AC: settings gate exports (UNL disabled with helpful message until IDUB set).

- [ ] **1.10 First production deploy**  ⏸ deferred by scope decision 2026-07-16 (needs Hetzner account)
  Provision Hetzner VM (CX32/CAX21 class), attach volume, run prod compose, point
  DNS, GitHub Actions deploy job (build → push ghcr → SSH pull & up). Smoke-test
  checklist in runbook.
  AC: pilot URL live over HTTPS; deploy + rollback each demonstrated once;
  backups verified writing to Storage Box.

**Milestone M1: pilotable on production infrastructure.** Demo: check in AT guest
with swipe + signature, CZ family via paste, deadline badges, print sheet,
download UNL + CSV — on the Hetzner deployment.

---

## Phase 2 — Automation

- [x] **2.1 Job infrastructure**  ✅ 2026-07-17 — queues+DLQ+ops_tasks dashboard tasks (integration-tested via pnpm test:jobs), bull-board :3010 basic-auth, Sentry gated on SENTRY_DSN (EU DSN still to be provisioned)
  BullMQ queues consumed by the `worker` container; dead-letter queue; per-tenant
  job metadata; Sentry (EU) instrumentation; queue dashboard (bull-board) behind auth.
  AC: failing job retries with backoff and lands in DLQ + dashboard task; worker
  restarts cleanly under `docker compose restart worker` without losing jobs.

- [ ] **2.2 Ubyport web-service client** (`lib/ubyport/ws.ts`) ⛔ needs 0.8
  Submit guest report, parse response, download/store Doručenka to object storage,
  idempotency key per (tenant, guest, stay), status machine
  queued→submitted→accepted/rejected.
  AC: contract tests against recorded fixtures; rejected records create a fix-it task.

- [x] **2.3 Report dispatcher job**  ✅ 2026-07-17 — 15min scan, idempotent submit/escalation job ids per (tenant,guest,stay), T-1-working-day email (cs), fake-clock unit + integration tests; submit processor surfaces a manual-report ops task until 0.8/2.2 unblocks
  Scans for unreported non-CZE guests, enqueues WS submissions well before the
  3-working-day deadline; escalation alert email at T-1 working day if still unreported.
  AC: time-travel tests (fake clock) prove enqueue + escalation timing.

- [x] **2.4 Deadline alerts (AT)**  ✅ 2026-07-17 — bookings.arrived_at + T+20h clock in lib/compliance/at, one-shot alert email (de) to owner/manager, fake-clock tests + mailpit content assertions
  Alert owner/manager when a booking arrived but no register entry exists at T+20h.
  AC: fake-clock test; email snapshot (mailpit in dev).

- [x] **2.4a Notification settings**  ✅ 2026-07-28 — manager-only settings section: per-country compliance-alert toggle (default ON) + extra recipient emails in tenants.settings jsonb; suppressed alerts still ledger sent_alerts so re-enable never floods; audited action + unit tests

- [x] **2.5 Guest self-check-in** (`/(guest)/c/[token]`)  ✅ 2026-07-17 — hashed capability tokens (tenant-scoped, shown once), mobile wizard behind DocumentScanner interface (mock MRZ impl; no image path by design), bookings+links dashboard page, reception arrivals board with Arrived→registered_at; full-journey e2e green; + bookings.guest_email with send-link-by-mail (tenant-language, mailpit e2e), token expiry (end of last stay day, tenant tz), cancel-booking action revoking the link, cross-tenant token-replay RLS test
  Tokenized pre-arrival link per booking; mobile-first wizard: scan document
  (commercial SDK behind `DocumentScanner` interface), confirm fields, family
  members, signature (AT), submit → completed at the desk via the prefilled
  reception check-in (sets `registered_at`); "Arrived" flips only the booking.
  - [ ] 2.5a ⛔ pick + license scan SDK (Regula / BlinkID / Dynamsoft) — human decision, cost involved
  - [x] 2.5b Arrived/registered decoupled  ✅ 2026-07-28 — "Confirm arrival" flips only booking status; each pending self-check-in entry is completed via reception check-in (form prefilled from the guest record incl. MRZ/co-travelers/stored AT signature, `checkInGuest` updates in place instead of inserting a duplicate)
  - [x] 2.5c No-show removal  ✅ 2026-07-28 — "Won't arrive" on pending entries in the booking details dialog (two-click confirm): audited delete of the unregistered guest row + co-travelers + stored signature object; registered rows refuse removal (statutory record, retention-only); e2e
  AC: e2e with SDK mocked; fields land pre-filled on reception screen; images never uploaded.

- [x] **2.6 Tourist tax engine**  ✅ 2026-07-17 — tax_rates table (effective-dated, per-night age exemptions) + pure lib/tax engine, /[tenant]/tax page with audited rate CRUD + monthly statement + CSV; reconciliation + rate/exemption fixture tests; PDF half deferred (print route later), unrated nights flagged not guessed
  Effective-dated rate tables per Gemeinde/obec, exemptions, per-stay calculation,
  monthly statement export (CSV/PDF).
  AC: unit tests over rate/exemption fixtures; statement totals reconcile with register.

- [x] **2.7 Retention worker**  ✅ 2026-07-17 — nightly 03:30 scan → retention_jobs ledger → idempotent per-guest delete jobs; hard-deletes guest+dependents+signature object, PII-free certificate in audit_log; fake-clock unit + integration tests prove exact eligibility (7y AT vs 6y CZ on identical dates)
  Nightly: hard-delete guest data past retention date (7y AT / 6y CZ from last
  register entry), write deletion certificate to audit log.
  AC: time-travel test deletes exactly the eligible rows, nothing else.

- [x] **2.8 Tenant self-registration + team management**  ✅ 2026-07-17 — public /signup (account + org/tenant/owner in one RLS-bootstrapped tx, slug from unique index), /[tenant]/team roster with role changes/removal (last-owner + owner-altitude guards), email invitations as hashed capability links (7-day TTL, /invite/[token] accept with signup/login), all audited; RLS: tenants_insert_self admits only the declared context, invitations isolation-tested
  Self-serve onboarding: register a campsite (new org + tenant + owner membership),
  invite staff by email with role, accept via tokenized link.
  AC: RLS proves bootstrap cannot touch existing tenants; invite/accept e2e journey works.

- [x] **2.9 Statistics page** (unplanned addition)  ✅ 2026-07-21 — month-scoped `/[tenant]/statistics` (all roles): KPI tiles (arrivals, nights, person-nights, averages, tax total), server-rendered SVG occupancy-per-night chart, nationality top-8 breakdown (registered guests only — co-travelers carry no nationality), booking status mix; pure `lib/stats/monthly.ts` reuses the tax clamping so stats reconcile with the statement by construction; unit + e2e smoke tests

- [x] **2.10 Accommodation types** (unplanned addition)  ✅ 2026-07-21 — per-tenant configurable list (tent, caravan, …) as chips editor in settings (`tenants.settings.accommodationTypes` jsonb, no migration), multi-select checkboxes on new/edit booking (`bookings.accommodation_types text[]`, migration 0012), shown in booking details, monthly breakdown table on statistics via pure `lib/stats/accommodation.ts`; seeded defaults for demo tenants; unit + e2e coverage
  - ✅ 2026-07-28 — built-in types now display in the reader's language: pure `lib/accommodation-types.ts` maps a stored label (de/cs/en suggestion + seed values) back to its key, so settings chips, booking checkboxes/details and the statistics breakdown localize; stored values, test ids and tenant-authored types are untouched, and cross-language duplicates fold into one row/option

- [x] **2.11 Reservation calendar** (unplanned addition)  ✅ 2026-07-21 — `/[tenant]/calendar` month grid (Monday-first, adjacent-month padding): bookings as lane-assigned bars spanning arrival→departure (open-ended clamped to grid, "+N more" overflow popover), per-day party-count occupancy pills, status filter pills, day click → prefilled NewBookingDialog, chip click → BookingDetailsDialog (both made controllable, no schema change); mobile agenda list < lg; pure `lib/calendar/month-grid.ts` (+ `addDaysToDateISO`/`mondayIndexOfDateISO` in lib/time) with 20 unit tests; e2e chips/prefill/month-nav

**Milestone M2: hands-off compliance.** CZ reports go out automatically with
archived receipts; owners only handle exceptions.

---

## Phase 3 — Integrations & scale

- [ ] **3.1 feratel Meldeclient adapter** ⛔ needs 0.9 (AT municipal transmission; adapter interface `MunicipalReporter`)
- [ ] **3.2 Booking channel webhooks** (Booking.com / PMS import → bookings + pre-check-in links)
- [x] **3.2a Public API + tenant API keys** (external systems create reservations)
  _Done: `api_keys` table (sha256 at rest, plaintext shown once, revocable) + settings UI; `POST /api/v1/bookings` Bearer-authenticated, reuses booking pipeline via `mutateAsApiActor` (audit rows carry `actor_api_key_id`); rate limiting deferred (429 reserved). OpenAPI 3.1 spec generated from the zod schemas (`lib/api-docs.ts`) at `/api/v1/openapi.json`, self-hosted Swagger UI at `/api/v1/docs`, linked from Settings._
- [ ] **3.3 Payments** (Stripe: tourist tax collection in self-check-in; SaaS subscription billing)
- [ ] **3.4 i18n completion** (de/cs/en across guest + dashboard surfaces)
  _Partial: language switcher (cookie mutation via Server Action + `LocaleSwitcher`) live on login/dashboard/reception; message-key parity test added. Guest surface pending._
- [ ] **3.5 NFC eMRTD reading** (native companion, BAC from MRZ — spike first)
- [ ] **3.6 Infra hardening**
  Split DB to its own VM or managed EU Postgres when tenant count warrants;
  Hetzner LB + second app node (compose → Docker Swarm or keep single-node with
  vertical scaling — decide by load test); fail2ban/ufw baseline, unattended
  upgrades; pen test; load test 50 concurrent check-ins/tenant; quarterly
  restore drills; GDPR docs pack (DPA, Art. 30 records, subprocessor list —
  Hetzner as EU hoster simplifies this).

---

## Working agreement for Claude Code sessions

1. Read `CLAUDE.md` rules 1–8 before any schema, Server Action, or deploy work.
2. All commands run inside containers (`docker compose exec app …`); never assume
   host-installed toolchains.
3. One task per session/PR where possible; keep diffs reviewable.
4. If a task needs information marked ⛔ and it isn't in the repo, stop and ask —
   never invent authority file formats, purpose codes, or credentials.
5. After finishing a task: run the full DoD checklist, tick the box here with a note.