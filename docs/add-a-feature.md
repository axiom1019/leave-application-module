# Add a feature

A worked example: **HR can add a note to an application**. Follow the same steps for any new feature. Each step
names the file to copy from.

## 1. The shape of the data (`packages/shared`)

Write the input schema once; the API checks with it and the web form uses its type.

```ts
// packages/shared/src/applications.ts
export const noteInput = z.object({ text: text(300).min(1, 'Required') });
export type NoteInput = z.infer<typeof noteInput>;
```

Anything both sides need (a label, a limit, a rule) goes in `packages/shared/src/`, never copied into each app.

## 2. The database, only if a table or column must change (`prisma/schema.prisma`)

Add the model or column, then:

```bash
npm run db:migrate -- --name add_application_notes
```

This writes a new folder in `prisma/migrations/`. Commit it with the code. Never edit an old migration.

## 3. The rules (`apps/api/src/modules/<feature>/<feature>.service.ts`)

Services take an `Actor` (who is acting) and plain inputs, never the Express request. Write inside a
transaction and log it in the same transaction:

```ts
export async function addNote(actor: Actor, applicationId: string, input: NoteInput) {
  if (!isHr(actor.employee)) {
    throw new AppError('FORBIDDEN', 'Only HR can add notes.');
  }
  await prisma.$transaction(async (tx) => {
    await tx.applicationNote.create({
      data: { applicationId, text: input.text, authorId: actor.employee.id },
    });
    await audit(tx, actor, 'ADD_NOTE', applicationId, { text: input.text });
  });
}
```

- Throw `AppError(code, message)` (`apps/api/src/lib/errors.ts`) with a message a person can read; the error
  handler turns it into the right status.
- Role checks: `authorize(...)` on the route, or `hasRole` / `isHr` (`middleware/authorize.ts`) inside a service.
- Changing an existing application? Use `mutate()` from `applications/mutate.ts`, which locks the row and saves
  `version` for you.
- Emails: add them to the `Outbox` (`notify/notify.service.ts`) so they go out after the save. Never name the leave
  type or an illness.

## 4. The route (`apps/api/src/modules/<feature>/<feature>.routes.ts`)

```ts
applicationsRouter.post('/:id/notes', authorize('HR', 'ADMIN'), async (req, res) => {
  const input = noteInput.parse(req.body);
  res.json(await addNote(actorOf(req), id.parse(req.params.id), input));
});
```

A new router gets one line in `apps/api/src/app.ts`: `app.use('/api/notes', notesRouter);`, after
`router.use(requireAuth, requireCsrf)` at the top of the routes file.

## 5. A test

Add a case to a `*.dbtest.ts` file (they run against a real database, `leave_test`). Copy one from
`apps/api/src/modules/applications/signing.dbtest.ts`:

```ts
it('lets HR add a note', async () => {
  const app = await fileAs(w, 'staff');
  const hr = await w.api('hr');
  ok(await hr.post(`/api/applications/${app.applicationId}/notes`, { text: 'Called the applicant' }));
  const staff = await w.api('staff');
  expect(err(await staff.post(`/api/applications/${app.applicationId}/notes`, { text: 'x' })).code).toBe(
    'FORBIDDEN',
  );
});
```

Rules with no database (a date rule, a label) get a plain `*.test.ts` next to the code instead.

## 6. The page (`apps/web/src/features/<feature>/`)

1. Add the call to `<feature>.api.ts` (copy `features/applications/applications.api.ts`).
2. Build the page or panel from the parts in `apps/web/src/components/ui/` (`TextField`, `SelectField`, `Button`,
   `DataTable`, `Modal`, `ErrorNote`). Use `useMutation` and refresh what changed with `invalidateQueries`.
3. A new page gets one line in `PAGES` in `apps/web/src/App.tsx`, and a menu entry in `menuFor()` in
   `apps/web/src/components/layout/AppShell.tsx` for the roles that use it.

## 7. Check and document

```bash
npm run typecheck
npm run lint
npm run format
npm test
```

Then add the route to `docs/api.md`. Each new file starts with a short comment saying what it is for.
