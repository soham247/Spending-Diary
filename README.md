# Spending Diary

A Next.js application for shared expenses and a personal spending diary. V2 uses PostgreSQL through Drizzle/node-postgres, Better Auth, TanStack Query, Zod and shadcn/ui.

The application supports personal and shared expenses, four split modes, multiple payers, groups, friends, invitation claims, settlement recording, activity and monthly insights. UPI links open the user's payment app; recording a payment requires confirmation.

## Local development

Use Node 24, npm and PostgreSQL. Copy .env.example to .env and configure the pooled DATABASE_URL, direct DIRECT_URL, Better Auth secret, application URL and SMTP. Google OAuth and Web Push require their corresponding settings.

Dependency updates use stable npm releases with compatible peer requirements. TypeScript stays on 6.0.x while the ESLint parser requires versions below 6.1; ESLint stays on 9.x while its React/import plugins exclude 10. Node typings match the Node 24 runtime. Next.js 16 uses src/proxy.ts for request redirects; authorization remains in session/domain guards.

Install dependencies with npm ci. Apply reviewed migrations with npm run db:migrate through DIRECT_URL, then start npm run dev. Test migrations on a disposable database first. Never reset shared application data or use drizzle-kit push against a shared database.

## Checks

Copy .env.test.example to .env.test and set TEST_DATABASE_URL to a disposable database ending in _test. Integration tests migrate and clear that database. Keep it separate from application data.

For the default local setup, start Docker Desktop and run these PowerShell commands once:

```powershell
Copy-Item .env.test.example .env.test
docker run --detach --name spending-diary-postman-test --publish 127.0.0.1:55432:5432 --env POSTGRES_DB=spending_diary_postman_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
npx playwright install chromium
```

The template already matches this container and the HTTP/browser runner. For later sessions, start the existing container and run the checks:

```powershell
docker start spending-diary-postman-test
npm run preflight
```

`.env.test.example` is a tracked template containing local defaults. `.env.test` is your ignored local configuration; do not add real credentials to the example. A shell-level `TEST_DATABASE_URL` overrides the file, so remove a stale override with `Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue` if needed. To run only the unit tests without PostgreSQL, use `npm run test:unit`.

- npm run preflight: run before pushing; includes typecheck, lint, unit/integration tests, Postman artifact lint, production builds, HTTP regression tests and Chromium acceptance journeys. Stops on the first failure. Requires the test databases, Postman CLI and installed Chromium described below.
- npm run verify: TypeScript, ESLint, unit/integration tests, Postman artifact lint and production build.
- npm run test:api: HTTP regression tests against a separate loopback database.
- npm run test:browser: isolated production build, HTTP regression tests and Chromium acceptance journeys.
- npm run db:generate and npm run db:check: migration generation and consistency checks.

Install Chromium with npx playwright install chromium before running browser tests. The HTTP/browser runner uses a disposable database on port 55432 by default and starts its own app and SMTP sink. See [Postman instructions](postman/README.md) for database setup and overrides. Do not run it alongside another Next.js process sharing the build directory.

## Deployment

Configure the server-only Upstash endpoint, token, rate-limit HMAC secret and stable namespace before deploying. Missing Redis configuration intentionally blocks protected auth and people actions with 503. See [Upstash rollout and local fixtures](docs/upstash-rollout.md#operator-setup). Sessions and financial data remain in Postgres.

Apply migrations before deploying application code. Set NEXT_PUBLIC_APP_URL to the deployed origin and configure matching Google OAuth callbacks, SMTP, VAPID keys and CRON_SECRET. Keep BETTER_AUTH_SECRET stable; invitation token recovery also uses it.

Retiring expense descriptions requires the [coordinated production rollout](docs/expense-details-deployment.md). Its maintenance-window sequence takes precedence over the general migration order above: the old app and new schema cannot serve traffic together.

Before release, verify live Google ownership linking, verification/reset email delivery and sender DNS, mobile UPI payment return, Web Push, installation, keyboard navigation, light/dark themes and mobile performance. Local fixtures and Chromium tests do not establish live-provider behavior.

Maintenance runs daily at 03:00 UTC (08:30 India time). Inspect deployment logs after the first run for balance reconciliation mismatches; maintenance reports drift without automatically repairing balances. Wrong-claim reports require manual review through a restricted database connection and never reverse identity merges.

## Project references

- [Product requirements](docs/prd.md)
- [Design](docs/design.md)
- [Schema](docs/schema.md)
- [Decisions](docs/decisions.md)

Recurring expenses, budgets, receipts, export, currency conversion and premium features remain outside Phase 1.
