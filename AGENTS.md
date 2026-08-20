Commands

- Copy `.env.example` to `.env` before the first `npm install` — `postinstall` runs `prisma generate`, which needs `DATABASE_URL` to be *set* (not reachable, just present) or `npm install` itself fails. See `_docs/services/deployment.md`.
- `npm install` - install dependencies
- `npm test` - the whole suite
- `npx vitest run tests/placeholder.test.ts` - one test
- `npm run dev` - run the app locally
- `npm run build` - production build
- `npm run lint` - lint

file

- `_docs/process.md` - how work is organized

Rules

- Dependencies are added in `package.json`. Do not add one without asking

Documents

- '_docs/process.md' - how work is organized

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->