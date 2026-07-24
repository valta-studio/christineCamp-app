# CampReg marketing site

Standalone, statically generated Astro site for CampReg. The product application remains in the
repository root and is deployed separately.

## Local development

From the repository root:

```bash
docker compose up marketing
```

The site is available at <http://localhost:4321>. Signup and sign-in links point to
`http://localhost:3000` by default.

## Commands

Run commands through the isolated Docker service:

```bash
docker compose run --rm --no-deps marketing pnpm check
docker compose run --rm --no-deps marketing pnpm build
docker compose run --rm --no-deps marketing pnpm test:smoke
docker compose run --rm --no-deps marketing pnpm test:e2e
```

## Environment

- `APP_URL` — origin of the CampReg product application. Required on Netlify.
- `SITE_URL` — canonical marketing-site origin. Netlify's `URL` is used as a fallback.

Copy `.env.example` to `.env` only when running Astro outside Docker. Production values belong in
Netlify environment variables; do not commit them.
