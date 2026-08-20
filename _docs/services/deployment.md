# Deployment (Vercel)

Implements backlog issue #18.

## What's done here

- The app builds cleanly with a zero-config Next.js setup — no `vercel.json`
  needed, Vercel auto-detects Next.js 16.
- `package.json` pins `engines.node: ">=22.0.0"` (tested locally on
  22.23.2; architecture.md targets 24.x, untested here but should work —
  worth confirming once 24.x is available wherever this actually deploys).
- `postinstall: prisma generate` — **required**, not optional. Without it,
  a fresh `npm install` (as Vercel always does) leaves `@prisma/client`
  without its generated types/runtime, and every file that imports it fails
  to type-check. Confirmed by deleting the generated client locally and
  reproducing the failure before adding this script.

## Real gotcha found while verifying the above

`prisma generate` (via `postinstall`) needs `DATABASE_URL` to be **set** in
the environment — it does not need to be reachable, just present as a
syntactically valid connection string. Without it, `npm install` itself
fails (not just `npm run build`), because Prisma's config loader
(`prisma.config.ts`) resolves `env("DATABASE_URL")` eagerly.

Practical effect:
- **Local dev**: copy `.env.example` to `.env` (even with a bogus
  `DATABASE_URL` placeholder) *before* running `npm install` for the first
  time, not after.
- **Vercel**: as long as `DATABASE_URL` is configured in the project's
  environment variables (which the acceptance criteria already require —
  see below), this isn't an issue, since Vercel injects env vars during
  `npm install` too. Just don't assume a build will succeed with that
  variable unset.

## What still needs a human with Vercel account access

Everything below requires an actual Vercel account and its GitHub
integration — nothing here can be done from this environment (no Vercel
CLI session, no OAuth to Vercel or GitHub on your behalf). Steps for
whoever has that access:

1. **Connect the project**: on vercel.com, "Add New Project" → import
   `bergimax/weekly-reports` from GitHub. Vercel's GitHub integration
   enables Preview Deployments on every PR and Production deploys on merge
   to `master` (this repo's default branch — the issue says `main`, adjust
   if you rename the branch, or just point Vercel at `master`) automatically,
   with no extra config needed on our side.
2. **Environment variables**: set these for **all three** Vercel
   environments (Development, Preview, Production) — Project Settings →
   Environment Variables:
   - `DATABASE_URL`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GCS_BUCKET`
   - `GCS_SERVICE_ACCOUNT_KEY`
   - `NEXTAUTH_SECRET` (generate a distinct one per environment, e.g. via
     `openssl rand -base64 32` — don't reuse the same secret across
     dev/staging/prod)
   - `NEXTAUTH_URL` (not in the issue's list, but required by NextAuth —
     the deployment's own URL per environment, e.g. the Vercel preview URL
     pattern for Preview, the real domain for Production)

   Not on the issue's list, but needed once those issues are wired up (the
   issue itself flags this gap): `PDF_CONVERTER_URL` / `PDF_CONVERTER_SECRET`
   (#7) once the Cloud Run service exists, and whatever Pub/Sub config #17
   ends up needing once its direction is resolved (see the #17 comment —
   its current approach needs rethinking before it has concrete env vars).
3. **No production database connected yet** — explicitly out of scope
   per the issue. `DATABASE_URL` for Production can point at an empty
   Postgres instance once one exists; nothing here provisions one.
