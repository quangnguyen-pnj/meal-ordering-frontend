# Agent rules – PNJP Meal Ordering System

This repository is the **web** (Next.js). The Java API is the separate repository **meal-ordering-backend**. Both were extracted from the `meal-ordering-platform` monorepo on 2026-11-16 (see `docs/migration/README.md`).

Source of truth: `docs/plan.md` (MVP Plan v1.4, aligned with BRQ-MEAL-001 v1.0).

Docs: `docs/` exists in both repositories; **the canonical copy is in meal-ordering-backend**. Change `docs/` there first, then copy the change here unchanged, so the two copies never differ.

1. Read `docs/plan.md` before each phase. Do exactly one phase per run; never start work belonging to a later phase.
2. Business rules are pure Java functions in `meal-rules` of meal-ordering-backend (no Spring, no database); test names cite the BR code with `@DisplayName`, e.g. `"BR-23: an employee with no forecast can add a meal at 07:59 on day D"`.
3. Never read the wall clock in business code (`Instant.now()`, `LocalDate.now()`, `new Date()`, `System.currentTimeMillis()`…): use `ClockService` in the api and pass `now` into rule functions. Read every deadline from `Setting`; never hardcode. (ArchUnit enforces this in Java, ESLint in TypeScript.)
4. Store timestamps in UTC; convert to Asia/Ho_Chi_Minh in rules and UI. Store serving days as `date`.
5. Check permissions in the guard as (role, action, scope). Every admin endpoint has a 403 test for out-of-scope access.
6. Every change after a lock requires a reason and writes an `AuditLog` entry. Presence confirmation (BR-33) is the one exception: the reason is optional, the audit entry is not.
7. Never delete business data; use statuses or `archivedAt`. `ForecastLine`, `FinalEmployeeLine` and `FinalCount` are write-once; changes after finalization go through `Adjustment` (BR-46).
8. Call DMP only through `DmpClient`. Dev and tests use `DMP_MODE=mock`; never call the real DMP in tests; never call `generate-data`.
9. UI copy is Vietnamese, kept in one messages file (`src/messages/vi.ts`) for easy editing.
10. When the spec is unclear: log it in `docs/open-questions.md`, take the safest option already in the plan, mark a `TODO(BR-xx)`; never invent new rules.
11. Closing a phase: lint, typecheck and tests pass; seed runs; `docs/decisions.md` is updated; write how to demo each exit criterion (`docs/demo-pN.md`).
12. Never commit secrets; `.env.example` lists every variable.
13. The API is Java (meal-ordering-backend; the NestJS API was removed in J3). The web's API types come from the API: `openapi/openapi.json` is a copy of the backend's `openapi.json`, which stays its source of truth. After the backend changes a request or response (`pnpm openapi` there), copy its `openapi.json` to `openapi/openapi.json`, run `pnpm api:types` and commit both files (tests fail while `src/lib/openapi.d.ts` is stale). Never edit either file by hand.
14. Security is part of every change: before closing a phase or change request, go through `docs/security.md` for what you touched (no PIN or secret in a URL, a response, a log or the audit; HTTPS in production; scope checks on ids). Add every new finding to that file with the test that guards it.
15. Before designing, restyling, reviewing or building any screen or component, read `.claude/skills/meal-ui/SKILL.md` and follow it. When the product owner corrects a design, update that file in the same change.

## Commands

Needs Node >= 22.12 and pnpm 9. Past the sign-in page the web needs the API of meal-ordering-backend (default `http://localhost:3001`).

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
pnpm build
pnpm dev                                   # web :3000; /api goes to API_INTERNAL_URL
pnpm api:types                             # after copying the backend's openapi.json to openapi/openapi.json
```
