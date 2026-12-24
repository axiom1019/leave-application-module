# Map of the repo

This is the HRIS (named "Online Application for Leave" until 2026-12-16) (DHSUD Region 10, CSC Form No. 6), rebuilt from the Google Apps Script
pilot as a full-stack app. Everything is TypeScript.

```
leave-application/
├── apps/
│   ├── api/          The server (Express). Answers /api/... requests, checks who you are, talks to the database.
│   └── web/          The website (React + Vite + Tailwind). What people see and click.
├── packages/
│   └── shared/       Code both sides use: roles, statuses, leave types, date rules, and the zod
│                     schemas that check every form. Change a rule here and both sides follow.
├── prisma/           The database design (schema.prisma), its migrations, and the sample data (seed.ts).
├── deploy/           Dockerfiles and Caddy settings for the server (see deploy.md).
├── scripts/          One-off tools: backups, checks and restore (see deploy.md).
├── docs/             These guides.
└── .vscode/          Editor settings, debug buttons and tasks. See vscode.md.
```

## How the pieces talk

```
Browser ──► apps/web ──► /api/... ──► apps/api ──► PostgreSQL
              │                         │
              └──── both import ────────┴──► packages/shared
```

1. A page in `apps/web/src/features/<feature>/` asks TanStack Query for data (`useQuery` / `useMutation`).
2. That calls `<feature>.api.ts`, which uses the one fetch helper, `apps/web/src/lib/api.ts`.
3. The request reaches `apps/api/src/modules/<feature>/<feature>.routes.ts`, which checks the role, checks the
   input with the zod schema from `packages/shared`, and calls the service.
4. `<feature>.service.ts` holds the business rules and reads or writes the database through Prisma.

## Where to find things

| You want to…                                     | Look in                                                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Change a role name, a status label or a limit    | `packages/shared/src/constants.ts`                                                               |
| Change how working days are counted              | `packages/shared/src/dates.ts`, `scheduleRules.ts`                                               |
| Change what a form accepts                       | `packages/shared/src/<feature>.ts` (the zod schema)                                              |
| Add an API route                                 | `apps/api/src/modules/<feature>/<feature>.routes.ts`, then one line in `apps/api/src/app.ts`     |
| Add a page                                       | `apps/web/src/features/<feature>/<Feature>Page.tsx`, then one line in `apps/web/src/App.tsx`     |
| A button, pop-up, table or search box            | `apps/web/src/components/ui/`                                                                    |
| Change how sign-in works                         | `apps/api/src/modules/auth/` (rules in `auth.service.ts`), page in `apps/web/src/features/auth/` |
| Limit a route to some roles                      | `authorize('HR', ...)` from `apps/api/src/middleware/authorize.ts`                               |
| Change a setting like the port or session length | `.env` (copy it from `.env.example`)                                                             |

## Ports

These are different from document-routing so both apps can run at the same time.

| What       | Address                                                       |
| ---------- | ------------------------------------------------------------- |
| Web app    | http://localhost:5174                                         |
| API        | http://localhost:5100 (the web app reaches it through `/api`) |
| PostgreSQL | localhost:5434                                                |

## Commands (run from the repo root)

| Command                         | What it does                                                         |
| ------------------------------- | -------------------------------------------------------------------- |
| `npm install`                   | Installs every package for api, web and shared at once.              |
| `npm run db:up`                 | Starts PostgreSQL in Docker.                                         |
| `npm run dev:api`               | Starts the API and restarts it when you save.                        |
| `npm run dev:web`               | Starts the website and reloads it when you save.                     |
| `npm test`                      | Runs every test (the database ones need `db:up`).                    |
| `npm run typecheck`             | Checks the TypeScript types without running anything.                |
| `npm run lint`                  | Looks for likely bugs (ESLint).                                      |
| `npm run format`                | Tidies the formatting of every file (Prettier).                      |
| `npm run db:migrate`            | Creates or updates the tables from `prisma/schema.prisma`.           |
| `npm run db:seed`               | Loads sample divisions, holidays and one test person per role.       |
| `npm run db:studio`             | Opens Prisma Studio to look inside the tables.                       |
| `npm run test:db -w @leave/api` | Runs only the database tests (in a separate database, `leave_test`). |

| `npm run import:gas <file>` | Imports the GAS app's export file (see migrate-from-gas.md). |

## More guides

- [vscode.md](vscode.md): open the project in VS Code, start everything, debug, run one test.
- [setup-local.md](setup-local.md): install, `.env`, start the database, migrate, seed, run.
- [api.md](api.md): every API route, who may call it, what it takes and what it answers.
- [how-a-request-flows.md](how-a-request-flows.md): one click, "File leave", from the browser to the database and back.
- [add-a-feature.md](add-a-feature.md): the steps (and files to copy) for adding a feature.
- [google-setup.md](google-setup.md): "Sign in with Google" and sending email through Gmail.
- [migrate-from-gas.md](migrate-from-gas.md): move the data of the GAS app into this one.
- [gas-to-new.md](gas-to-new.md): every GAS function and page, and where it is now.
- [deploy.md](deploy.md): run it on a server with Docker and HTTPS, nightly backups and restore.
- [go-live.md](go-live.md): the steps, in order, to go live and retire the GAS app.
- [privacy-notice-201-draft.md](privacy-notice-201-draft.md): privacy wording for 201 files, for the DPO to approve.
- [privacy-notice-draft.md](privacy-notice-draft.md): new privacy notice wording for the DPO to approve.
