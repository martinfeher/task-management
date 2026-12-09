<!--
  AGENTS.md is the single source of truth for AI coding agents (Claude Code,
  Cursor, Codex, …). CLAUDE.md imports it; .cursor/rules/*.mdc add short,
  path-scoped reminders on top. Edit project knowledge HERE, not in copies.
  Keep it current: when a rule here turns out wrong, fix it in the same PR.
-->

# This is NOT the Next.js you know

This version (Next **16.2**, React **19.2**) has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

Useful entry points:
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` — `proxy.ts` replaced `middleware.ts`
- `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`, `data-security.md`, `caching-without-cache-components.md`
- `node_modules/next/dist/docs/01-app/02-guides/upgrading/` — what changed between versions

Route `params` / `searchParams` are **Promises** (`const { taskId } = await context.params`). `headers()` / `cookies()` are async.

---

## 1. What this app is

A personal productivity app: todo lists, notes, labels, folders, kanban, a calendar (day / days / week / weeks views, recurring tasks), and a rich task-details editor (formatted lines, images, PDFs, audio, files, version history). There is a web client (this Next.js app) and an Expo mobile client (`mobile/`) that talks to the same REST + offline-sync API.

## 2. Stack

| Concern | Choice | Where |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript strict | `app/` |
| DB | PostgreSQL via Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`) | `prisma/schema.prisma`, `lib/prisma.ts` |
| Generated client | `app/generated/prisma` (git-ignored — never edit, regenerate) | `npm run db:generate` |
| Auth | Better Auth (Google OAuth + email/password, bearer tokens for mobile) | `lib/auth.ts`, `lib/require-user.ts` |
| Styling | Tailwind CSS v4 (`@import "tailwindcss"` in `app/globals.css`) + plain CSS | `app/globals.css`, `app/styles/` |
| Icons | `lucide-react`, `react-icons` | |
| Mobile | Expo / React Native | `mobile/` (own `package.json`, excluded from lint + tsc) |
| Files | Stored on local disk under `uploads/` (tasks, task-files, task-audio) | `lib/task-*-storage.ts` |

`@heroui/react` is installed but not used in `app/` — don't introduce it without asking.

## 3. Commands

```bash
npm run dev                 # runs `prisma migrate deploy && prisma generate` first, then next dev on 0.0.0.0
npx tsc --noEmit            # typecheck — run after every non-trivial change
npm run lint                # ESLint (next core-web-vitals + typescript)
npm run build               # migrate + generate + next build (slow; use before releases)
npm run db:migrate          # create a new migration in dev (prisma migrate dev)
npm run db:studio           # inspect data
npm run verify:sync         # offline-sync API contract (needs dev server + DEV_MOBILE_SESSION_SECRET)
npm run verify:api          # mobile REST contract
npm run verify:clipboard-paste       # paste → document regression fixtures
npm run verify:code-line-persistence # code-block line round-trip
npm run verify:template-styles-db
```

There is **no unit-test runner** yet. The `scripts/verify-*.ts` files are the regression suite — run the ones touching the area you changed and extend them when you fix a bug there.

## 4. Repository map

```
app/
  page.tsx, inbox/, today/, upcoming/, important/, lists/[listId]/…, labels/…, calendar/[view]/, tasks/[taskId]/
                          → thin route pages; almost all render <TodoAppPage initialRoute=…/>
  components/             → all UI (client components). Flat folder, kebab-case, prefixed by feature:
                            calendar-*, task-list-*, task-detail(s)-*, detail-* (editor helpers), sidebar-*, dev-*
  actions/                → Server Actions ("use server"): todo.ts, kanban.ts, storage-quota.ts
  api/                    → Route Handlers (REST for mobile + web fetches). sync/push, sync/pull = offline sync
  dev/ui/                 → UI labs for isolated component work (not user-facing)
  generated/prisma/       → generated, git-ignored
lib/                      → shared logic, ~170 small single-purpose modules (kebab-case)
  task-document/          → structured task-details document: types, validate, html↔doc, plain text, hash
  clipboard-html-fixtures → real-world paste HTML used by verify:clipboard-paste
prisma/                   → schema + migrations (migrations-sqlite/ is legacy, do not touch)
scripts/                  → tsx maintenance + verify scripts (excluded from lint/tsc)
mobile/                   → Expo client
docs/                     → API docs (mobile-api.md, details-api.md), DEPLOY.md, QA checklist
proxy.ts                  → optimistic auth redirect only (cookie presence)
```

**Ignore when searching / never edit:** `.history/` (editor local history), `import/` and `external/` (third-party prototypes and font assets — reference only, they have their own AGENTS.md that does NOT apply here), `external_data/`, `backups/`, `uploads/`, `.next/`, `app/generated/`, `*.tsbuildinfo`.

## 5. Architecture invariants (do not break these)

### Auth & data ownership
- Every Server Action and Route Handler starts with `requireUser()` from `lib/require-user.ts`. Never accept a `userId` from the client.
- Every Prisma query on user data filters by `userId` (`findFirst({ where: { id, userId } })`, not `findUnique({ where: { id } })`). Use the `requireOwnedTask` / `requireOwnedList` style helpers in `app/actions/todo.ts`.
- `proxy.ts` is **not** a security boundary — it only checks that a cookie exists.
- Route Handlers return through `jsonWithCors` / `optionsWithCors` (`lib/api-cors.ts`) and map `UnauthorizedError` → 401.

### Offline sync (web + mobile)
- Tasks carry a per-field last-write-wins clock (`Task.fieldUpdatedAt`, `lib/task-field-clock.ts`).
- **After every task write — including writes that only touch related rows (tags, position) — call `stampTaskFields(taskIds, [fields])`.** Otherwise `/api/sync/pull` never sees the change and mobile clients go stale.
- Mutations from clients are applied in `lib/sync-apply.ts`, which reuses the same Server Actions as the web UI. Add new mutation types there, not ad-hoc in routes.
- Deletes are soft (`Task.deletedAt`); queries for visible tasks must exclude deleted rows.

### Task details document
- Details exist as HTML (`Task.details`) **and** a structured document (`Task.detailsDoc`, `schemaVersion`). Conversions live in `lib/task-document/` only. If the doc shape changes, bump `CURRENT_SCHEMA_VERSION` and handle old versions in `validate.ts` / converters.
- Persist details and title through `persistTaskDetailsUpdate` / `persistTaskRename` (`lib/task-version-persistence.ts`) so version history stays correct.
- Paste handling (`app/components/detail-paste.ts`) is fixture-driven: when you fix a paste case, add an HTML fixture to `lib/clipboard-html-fixtures/` and a row to its README.

### Database & Prisma
- Schema changes = a new migration via `npm run db:migrate -- --name <snake_case_description>`. Never edit an applied migration; never use `db push` for real schema changes.
- After adding a column the app depends on, extend `assertGeneratedClientSupportsSchema()` in `lib/prisma.ts` so a stale generated client fails loudly.
- Uploads are on disk, keyed by task id. Deleting a task must delete its artifacts (`deleteAllTaskUploadArtifacts`). Respect per-user quota (`lib/user-storage-quota.ts`).

## 6. Change checklists

**Adding a field to `Task`** (the most common cross-cutting change):
1. `prisma/schema.prisma` + migration; extend the guard in `lib/prisma.ts` if code relies on it.
2. Write path: Server Action in `app/actions/todo.ts` + `stampTaskFields` with a new `TaskClockField` if clients can edit it.
3. Read paths: `lib/todo-data.ts` (web initial data), `lib/mobile-api-data.ts`, `app/api/tasks/[taskId]/route.ts`.
4. Sync: `SyncTaskPayload`, `syncTaskSelect`, `toSyncTask` and mutation handling in `lib/sync-apply.ts`.
5. Backup/restore: `lib/app-backup.ts`; versions if the field is versioned.
6. Client types + UI; then `mobile/` and `docs/mobile-api.md` if the API shape changed.
7. `npx tsc --noEmit`, `npm run lint`, `npm run verify:sync`.

**Adding an API route:** `requireUser()` → validate body (explicit type narrowing, return 400 with `{ error }`) → user-scoped query → `jsonWithCors`; add `export async function OPTIONS() { return optionsWithCors(); }`; document it in `docs/mobile-api.md` or `docs/details-api.md`.

**Adding a user setting:** follow an existing trio (`*-settings.ts`, `*-settings-types.ts`, `*-settings-server.ts`, e.g. tooltip settings) instead of inventing a new storage path; include it in backup.

## 7. Code conventions

- TypeScript strict; no `any` (use `unknown` + narrowing). Prefer `type` aliases and named exports.
- Imports via `@/` alias (`@/lib/…`, `@/app/…`).
- Files: kebab-case, prefixed by feature area. One responsibility per `lib/` module; put pure logic in `lib/`, keep components about rendering and interaction.
- Server-only modules start with `import "server-only"`. Never import `lib/prisma.ts` or anything server-only from a `"use client"` file.
- Comments explain **why** (constraints, browser quirks, sync rules), not what. Keep the existing JSDoc style on exported helpers.
- No new dependencies without asking; check whether `lib/` already has a helper (dates: `date-format.ts`, `task-due-date.ts`, `task-due-time.ts`; colors: `hex-color-math.ts`, `*-colors.ts`).

### Large components — work with them carefully
`task-details-panel.tsx` (~15k lines), `todo-app.tsx` (~6k), `task-list-panel.tsx` (~5k), `sidebar.tsx`, `calendar-panel.tsx`, `task-date-picker.tsx`, `search-modal.tsx` (2–3k each).
- Read the relevant region (search for the handler/state name) instead of the whole file.
- Make surgical edits; don't reformat or reorder unrelated code.
- **Direction of travel:** when adding non-trivial logic, put it in a new `lib/` module or a new `app/components/<feature>-*.tsx` file and import it, rather than growing these files. Extract pure helpers out when you touch a section anyway. Never do a large refactor as a side effect of a feature change.

### UI
- Match existing visual patterns (frosted popovers, context-menu surfaces, transitions in `app/styles/`) — reuse the `lib/*-surface.ts` / `*-shadow.ts` tokens rather than new ad-hoc values.
- Arbitrary Tailwind values built dynamically must be safelisted with `@source inline(...)` in `app/globals.css`.
- Keyboard shortcuts are listed in `lib/keyboard-shortcuts-catalog.ts`; keep it and the shortcuts modal in sync. Respect `keyboard-platform-override` (Mac vs other).
- Use `app/dev/ui/*` labs to build or debug a component in isolation.

## 8. Verifying work

1. `npx tsc --noEmit` and `npm run lint` must pass for touched code.
2. Run the relevant `verify:*` script(s).
3. For UI changes, check the behaviour in the running app (`npm run dev`, http://localhost:3000) — including reload (persistence) and, for task changes, a second tab/device (sync).
4. Say explicitly what was and was not verified.

## 9. Git & housekeeping

- Write descriptive commit messages (`calendar: fix drag of recurring task across weeks`), not "section update" — the history is the project's memory.
- One concern per commit; keep schema + migration + code that needs it in the same commit.
- Never commit `.env*`, `uploads/`, `backups/`, `prisma/dev.db`, generated client.
- Keep `docs/RELEASE_NOTES.md` and the API docs updated when behaviour visible to users or the mobile app changes.
