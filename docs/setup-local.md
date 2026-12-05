# Run it on your own computer

Everything here runs from the repo root, in VS Code's terminal (Ctrl+`).
You need **Node.js 22** or newer and **Docker Desktop** (running).

## First time

```bash
npm install
```

**Why do this:** downloads every package for api, web and shared. At the end it also runs `prisma generate`,
which writes the database client code that matches `prisma/schema.prisma`.

```bash
cp .env.example .env
```

**Why do this:** `.env` holds your local settings and passwords. Git ignores it, so it never gets committed.
Open it and replace **both** `CHANGE_ME`s with the same password of your choice (one is the database's own
password, the other is inside `DATABASE_URL`, which the API uses to log in to it).

```bash
npm run db:up
```

**Why do this:** starts PostgreSQL in Docker on port 5434. The data lives in a Docker volume, so it survives
restarts. Docker Desktop shows it as `leave-application-module-db-1` (or similar).

```bash
npm run db:migrate
```

**Why do this:** creates every table by running the SQL files in `prisma/migrations/`. If it asks for a migration
name, you changed `schema.prisma`; see "Changing the database" below.

```bash
npm run db:seed
```

**Why do this:** loads sample data: the Region 10 divisions, sample holidays, default settings, and one test
person per role (staff, cos, chief, ao, cao, rd, oic, hr, admin, all `@leave.test`). It is safe to run again.

## Every day

```bash
npm run db:up
```

**Why do this:** makes sure the database is running (it does nothing if it already is).

Then **Terminal → Run Task… → Start everything**, or in two terminals:

```bash
npm run dev:api
```

**Why do this:** starts the API on http://localhost:5100 and restarts it when you save a file.

```bash
npm run dev:web
```

**Why do this:** starts the website on http://localhost:5174 and reloads it when you save a file.

Open http://localhost:5174. You land on the sign-in page. On your own computer you can sign in three ways:

- **Sign in as (dev):** click one of the test people (staff, hr, admin, …). Fastest way to try a role.
- **Emailed code:** type a test address such as `staff@leave.test`. With `MAIL_PROVIDER=log` the email is not
  sent; the API's terminal shows it, code included. Type that code on the page.
- **Google:** only after the steps in [google-setup.md](google-setup.md).

http://localhost:5174/health should say **"API and database are running"**.

## Look inside the database

```bash
npm run db:studio
```

**Why do this:** opens Prisma Studio (usually http://localhost:5555), a spreadsheet-like view of every table.

## Changing the database

1. Edit `prisma/schema.prisma`.
2. Run:

```bash
npm run db:migrate -- --name short_description_of_change
```

**Why do this:** Prisma compares the schema with the database, writes a new SQL file in `prisma/migrations/`, and
runs it. Commit that SQL file together with the schema change, so everyone's database gets the same change.

Never edit a migration that is already committed; add a new one instead.

## Start over with an empty database

```bash
npx prisma migrate reset
```

**Why do this:** deletes every table and row, runs all migrations again, then runs the seed. Only for your local
database: it asks you to confirm first.

## When something goes wrong

| You see                                                | What to do                                                                                                                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "The API is running, but it cannot reach the database" | Run `npm run db:up` and check Docker Desktop is open.                                                                                                                                                      |
| `P1000: Authentication failed`                         | The two passwords in `.env` don't match, or you changed them after the database was first created. Fix `.env`, or run `docker compose down -v` (this deletes the local data) and start again from `db:up`. |
| `Port 5434 is already in use`                          | Something else uses that port. Stop it, or change both port numbers in `docker-compose.yml` and `DATABASE_URL`.                                                                                            |
| `Cannot find module '.prisma/client'`                  | Run `npm run db:generate`.                                                                                                                                                                                 |
