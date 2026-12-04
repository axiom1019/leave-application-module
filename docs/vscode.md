# Working in VS Code

The repo comes with a `.vscode/` folder, so VS Code already knows how to format, check, run and debug it.

## 1. Open the project

1. Open VS Code, then **File → Open Folder…** and choose the `leave-application-module` folder.
2. If VS Code asks "Do you trust the authors?", click **Yes**. (It's your own repo.)

Optional: **File → Open Workspace from File…** and choose `leave-application.code-workspace`. The sidebar then shows
api, web, shared, prisma and docs as separate folders, which is easier to scan once the app grows.

## 2. Install the recommended extensions

A pop-up in the bottom-right says "Do you want to install the recommended extensions?". Click **Install**.
If you missed it: open the Extensions panel (Cmd+Shift+X), type `@recommended`, and install everything listed.

| Extension                 | Why you want it                                                   |
| ------------------------- | ----------------------------------------------------------------- |
| ESLint                    | Underlines likely bugs as you type.                               |
| Prettier                  | Tidies the code every time you save.                              |
| Prisma                    | Colours and formats the database schema.                          |
| Tailwind CSS IntelliSense | Suggests class names like `bg-brand` and shows their colour.      |
| Vitest                    | Adds a Testing panel where you can run one test with a click.     |
| Docker                    | Shows the database container and lets you stop or start it.       |
| DotENV                    | Colours the `.env` file.                                          |
| Error Lens                | Prints errors at the end of the line, so you don't have to hover. |
| GitLens                   | Shows who changed a line and when.                                |

The first time you open a `.ts` file, VS Code may ask **"Use workspace TypeScript version?"**. Click **Allow**.
**Why:** this repo picks a TypeScript version on purpose, and the editor should use the same one as `npm run typecheck`.

## 3. First-time setup (once)

Open the built-in terminal with **Ctrl+`** (Control and the backtick key), then:

```bash
npm install
```

**Why do this:** downloads every package the api, web and shared folders need, in one go.

```bash
cp .env.example .env
```

**Why do this:** `.env` holds your local settings and secrets. Git ignores it, so it never gets committed.
Open it and change `CHANGE_ME` to any password you like (use the same one in both places it appears).

You also need **Docker Desktop** running for the database.

## 4. Start everything with one task

**Terminal → Run Task… → Start everything.**

It starts the database, then the API and the website in two side-by-side terminals. When the web terminal shows
`Local: http://localhost:5174/`, open that address. In Phase 1 the page says **"API is running"**.

To stop: click in each terminal and press **Ctrl+C**, or use the trash-can icon on the terminal.

The other tasks (`db:up`, `dev:api`, `dev:web`, `test`, `typecheck`, and later `db:migrate` and `db:seed`) are in
the same menu if you only want one thing.

## 5. Set a breakpoint and hit it from the browser

A breakpoint pauses the code on a line so you can look at every variable.

1. Stop any API you started with the task (Ctrl+C in its terminal), because the debugger starts its own.
2. Open `apps/api/src/modules/health/health.routes.ts` and click in the margin left of the line
   `const health: HealthDto = {`. A red dot appears.
3. Open **Run and Debug** (Cmd+Shift+D), choose **Debug Full Stack**, and press **F5**.
   This starts the API with the debugger attached, starts the website, and opens Chrome on it.
4. The page asks the API for `/api/health`, and VS Code stops on your red dot. Hover over `req` or `env` to see
   their values. Press **F10** to go one line at a time, **F5** to continue.

Choose **Debug API** alone when you only want to stop in server code, or **Debug Web** to stop in React code
(put the red dot in a `.tsx` file).

From Phase 4 onwards, the same steps work in any service, for example
`apps/api/src/modules/applications/applications.service.ts` when you click **File leave** in the browser.

## 6. Run one test

**From the Testing panel:** click the flask icon in the left bar. Expand the tree down to a test and click the ▶
next to it. A green tick means it passed.

**From the file:** open a test file such as `packages/shared/src/dates.test.ts`. Small ▶ icons appear next to each
`it(...)`. Click one to run just that test.

**With the debugger:** open a test file, choose **Debug current test file** in Run and Debug, and press F5.
Breakpoints in the test or in the code it calls will stop.

**From the terminal:**

```bash
npm test
```

**Why do this:** runs every test in api, web and shared. Do it before you commit.

## 7. See the database with Prisma Studio (from Phase 2)

Once the database has tables:

```bash
npx prisma studio
```

**Why do this:** opens a website (usually http://localhost:5555) where you can browse and edit the tables like a
spreadsheet. Handy for checking what a button actually saved. Press Ctrl+C in the terminal to close it.

## Things VS Code does for you on every save

- **Prettier** formats the file (spacing, quotes, line breaks).
- **ESLint** fixes what it can automatically, and underlines the rest.

The same checks run from the terminal with `npm run format` and `npm run lint`.
