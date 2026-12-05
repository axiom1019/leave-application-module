# How a request flows: "File leave", end to end

This follows one click, **File leave**, from the browser to the database and back, naming the real files. Every
other action (sign, withdraw, cancel, HR filing) takes the same path.

## 1. The page (`apps/web`)

1. `apps/web/src/App.tsx` maps `/file` to `FileLeavePage`, wrapped in `ProtectedRoute` (signed-in people only).
2. `apps/web/src/features/applications/FileLeavePage.tsx` shows the form. It reads:
   - the signed-in person from `useAuth()` (`features/auth/useAuth.ts`), for items 1–5 and the leave types they
     may file (`leaveTypesFor` from `packages/shared/src/leaveTypes.ts`);
   - the holidays from `GET /api/bootstrap` (`features/admin/admin.api.ts`), to count working days as dates are
     picked with `leaveDays` from `packages/shared/src/scheduleRules.ts`, the same function the server uses.
3. The 6.B fields for the chosen type come from `LeaveDetailsFields.tsx`.
4. The page makes one random **idempotency key** when it opens (`crypto.randomUUID()`). If the button is pressed
   twice, or the network retries, the server files the leave only once.
5. On **File leave**, TanStack Query's `useMutation` calls `fileLeave()` in `features/applications/applications.api.ts`,
   which calls `apiFetch('/applications', { method: 'POST', body })` in `apps/web/src/lib/api.ts`. `apiFetch`
   sends the sign-in cookie, adds the `X-CSRF-Token` header, and turns any error into an `ApiError` whose message
   the page shows with `ErrorNote`.

## 2. The way in (`apps/api`)

6. Vite (port 5174) passes `/api/...` to the API (port 5100). `apps/api/src/app.ts` runs, in order: request id
   and logging, `helmet` security headers, CORS, JSON body, the rate limit, `requireSameOrigin`
   (`middleware/csrf.ts`), then `app.use('/api/applications', applicationsRouter)`.
7. `apps/api/src/modules/applications/applications.routes.ts`: `requireAuth` (`middleware/requireAuth.ts`) finds
   the session from the cookie and puts the person on `req.auth`; `requireCsrf` checks the token. The route checks
   the body with the zod schema `fileLeaveInput` (`packages/shared/src/applications.ts`); a bad body becomes a
   400 VALIDATION listing each wrong field (`middleware/errorHandler.ts`). `actorOf(req)` (`lib/actor.ts`) makes
   the Actor: who is acting, and the request id for the audit log.

## 3. The rules (`filing.service.ts`)

8. `fileLeave()` opens one database transaction (`prisma.$transaction`), so everything below is saved together
   or not at all.
9. It locks the applicant's row (`SELECT … FOR UPDATE`), so two filings by the same person take turns.
10. If an application with this idempotency key exists, it returns that one (`replayOf`).
11. `loadCtx()` (`applications.model.ts`) reads everything the rules need once: people, divisions, Settings
    (`settings/settings.service.ts`), OIC assignments, holidays and today's Manila date.
12. Checks, each with the GAS app's wording: may this person file online (`filingBlock`), working days and half
    days (`leaveDays`), overlapping open applications, the leave type and CTO/SPL rules (`checkEntitlement` in
    `creditsCheck.ts`), and the CTO, wellness, SPL and solo parent balances (`checkCreditBalance`, which reads
    `modules/credits/credits.data.ts`).
13. `nextNumber()` takes the next `LA-YYYY-NNNN` from `application_counters` with one `INSERT … ON CONFLICT DO
UPDATE … RETURNING`, which locks the year's row until the transaction ends.
14. `flowFor()` (`signers.ts`) works out the signing steps from Settings (skipping the chief step, adding the CAO,
    or the Regional Director's own short flow). They are saved as `application_steps` rows with the application,
    so changing Settings later doesn't move it.
15. `audit(tx, actor, 'FILE_LEAVE', …)` (`audit/audit.service.ts`) writes the audit row in the same transaction.
16. The emails for the first signers and the applicant are put in an `Outbox` (`notify/notify.service.ts`), not
    sent yet.

## 4. The way out

17. The transaction commits. Only then does `outbox.send()` send the emails through `sendMail()`
    (`notify/mail.service.ts`: the API log in development, Gmail in production). A failed email is logged and
    never undoes the filing.
18. `detail()` (`applications.dto.ts`) builds the `ApplicationDetail`: the form, the steps with who may sign each
    (`eligibleSigners` in `signers.ts`), and `can` (what this viewer may do now).
19. The route answers 201 with it. Back in the browser, `FileLeavePage` refreshes the cached lists and the inbox
    count (`invalidateQueries`) and opens `/applications/LA-…` (`ApplicationDetailPage.tsx`).

## Changing an application (sign, withdraw, cancel, HR)

`workflow.service.ts` and `hrFiling.service.ts` all go through `mutate()` in `mutate.ts`: one transaction, lock
the application row, `loadCtx`, check the person may see it (`canView`), run the change, raise `version`, save,
then send the emails. `advance()` moves to the next step and queues the emails for it.

## Where the tests are

- `apps/api/src/modules/applications/*.dbtest.ts` and `employees/admin.dbtest.ts` call these routes over HTTP
  against a real PostgreSQL database (`leave_test`), signed in as the GAS app's test people
  (`apps/api/src/testing/dbFixtures.ts`). Run them with `npm run test:db -w @leave/api`.
- `packages/shared/src/scheduleRules.test.ts` covers the working-day counting.
