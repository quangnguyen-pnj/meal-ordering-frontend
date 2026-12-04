# PNJP Meal Ordering System – web

Replaces the Excel-and-paper lunch ordering at the PNJP Go Vap factory: employees register a week ahead, the system cancels meals for absent employees from DMP attendance, and the HC admin finalizes the count at 08:30 and exports a file for the caterer.

This repository is the **web**: a Next.js 15 (App Router) app with sign-in, menus, registration and the admin screens. The API (Java 25 + Spring Boot 4, PostgreSQL) is the separate repository **meal-ordering-backend**. Both were extracted from the `meal-ordering-platform` monorepo with their Git history; see [docs/migration/README.md](docs/migration/README.md).

## Layout

| Path                   | What                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `src/app`              | Routes (`(auth)` sign-in, `(app)` screens), `middleware.ts` next to it                      |
| `src/components`       | Screens and shadcn/ui components                                                            |
| `src/lib`              | API client, session, stores; API types in `openapi.d.ts` (generated)                        |
| `src/shared`           | Zod form schemas, enums, settings and the few rule functions the web shows (`@meal/shared`) |
| `src/messages/vi.ts`   | All user-facing copy (Vietnamese)                                                           |
| `openapi/openapi.json` | Copy of the backend's OpenAPI description, the input of `pnpm api:types`                    |
| `docker/nginx.conf`    | Same-domain reverse proxy (template) used by `docker-compose.yml`                           |
| `docs`                 | `plan.md`, `decisions.md`, `open-questions.md`, `security.md`, demo guides                  |

Working rules for contributors and agents are in [AGENTS.md](AGENTS.md).

## How the web reaches the API

The browser only ever calls the **same-origin** `/api`; the API has no CORS configuration, and the session cookie (`meal_session`, `SameSite=Lax`) only works when the web and `/api` share one origin.

- `pnpm dev`: Next.js rewrites `/api/*` to `API_INTERNAL_URL` (default `http://localhost:3001`).
- Docker: nginx serves `/` from the web and `/api` from `API_UPSTREAM`.
- Server components check the session by calling `API_INTERNAL_URL/api/auth/me` directly.

The rewrite target is read when `next dev` / `next build` starts; in the Docker image nginx does the routing.

## Quick start (no Docker)

Needs Node >= 22.12 and pnpm 9.

1. Start the API from meal-ordering-backend (see its README: `pnpm db:local`, `pnpm db:seed`, `pnpm dev`, API on :3001).
2. Here:

```bash
pnpm install
cp .env.example .env     # optional: API_INTERNAL_URL defaults to http://localhost:3001
pnpm dev                 # web :3000
```

Sign in at http://localhost:3000 with `PNJP000001` and the PIN `123456`; you are asked to change it. More accounts and the demo scripts: [docs/demo-p0.md](docs/demo-p0.md) … [docs/demo-p4.md](docs/demo-p4.md).

## Quick start (Docker)

```bash
# 1. In meal-ordering-backend: PostgreSQL + API, API published on localhost:3001
docker compose up --build
# 2. Here: web + nginx
cp .env.example .env
docker compose --env-file .env up --build
```

Open http://localhost:8080 (`NGINX_PORT`). The stacks are development-only (mock Microsoft sign-in, fake time, seeded data on start). For an API that is not on the Docker host, set `API_UPSTREAM` (nginx) and `API_INTERNAL_URL` (web).

## Environment

| Variable           | Used by              | Default                     |
| ------------------ | -------------------- | --------------------------- |
| `API_INTERNAL_URL` | Next.js server       | `http://localhost:3001`     |
| `NGINX_PORT`       | `docker-compose.yml` | `8080`                      |
| `API_UPSTREAM`     | nginx (Compose)      | `host.docker.internal:3001` |

The backend's `APP_BASE_URL` and `ENTRA_REDIRECT_URI` must use the origin users open (nginx, `http://localhost:8080` by default).

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

After the backend changes an API request or response: copy its `openapi.json` to `openapi/openapi.json`, then `pnpm api:types` regenerates `src/lib/openapi.d.ts`. A test fails while the generated file is stale.

## CI/CD

Docker images are built and pushed to GHCR, then deployed to Kubernetes by Argo CD through the
`meal-ordering-gitops` repository. The pipeline lives in `ci/*.sh` and runs on any CI tool
(`.github/workflows/ci-cd.yml` and `bitbucket-pipelines.yml` only call it): see [ci/README.md](ci/README.md).

## Notes

- `docs/plan.md` is the MVP plan and the source of truth for every phase. The canonical copy of `docs/` is in meal-ordering-backend.
- All user-facing copy is Vietnamese and lives in `src/messages/vi.ts`.
- `docs/security.md` is the security checklist every change goes through. Production must run on HTTPS (`COOKIE_SECURE=true` in the backend; the api refuses to start otherwise).
