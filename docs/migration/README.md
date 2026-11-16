# Extraction from the monorepo (2026-11-16)

This repository (**meal-ordering-frontend**, the web) and **meal-ordering-backend** (the Java API) were extracted from the monorepo `quangnguyen-pnj/meal-ordering-platform` at commit `2fcd523` (`main`, 2026-11-16). The monorepo is left unchanged and stays the rollback source.

## History

Extracted with `git-filter-repo` 2.47.0 from a full (non-shallow) mirror of the monorepo:

```bash
git filter-repo \
  --path apps/web/ --path packages/shared/ --path .claude/ --path .kiro/ --path .agents/ --path skills-lock.json \
  --path docs/ --path AGENTS.md --path README.md --path eslint.config.mjs --path tsconfig.base.json \
  --path .prettierrc.json --path .prettierignore --path .editorconfig --path .gitattributes --path .gitignore \
  --path .dockerignore --path .env.example --path pnpm-lock.yaml \
  --path docker/web.Dockerfile --path docker/nginx.conf --path docker/docker-compose.yml \
  --path-rename apps/web/: --path-rename packages/shared/src/:src/shared/ \
  --path-rename docker/web.Dockerfile:Dockerfile --path-rename docker/docker-compose.yml:docker-compose.yml
```

| Item                       | Result                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                     | 174 of the monorepo's 180 commits (56 merges kept); 6 commits that touched none of these paths were dropped                                     |
| Branches                   | `main`, and `archive/brave-lamport-jmgsl7` (the unmerged workflow guide with screenshots, `docs/workflow-guide*`); no other branch was migrated |
| Tags                       | The monorepo has none                                                                                                                           |
| Authors, committers, dates | Unchanged for every commit (checked commit by commit)                                                                                           |
| Messages                   | Unchanged, except a quoted commit hash, which points to the new hash (one `This reverts commit …`)                                              |
| Trees                      | At both branch tips, every file equals the monorepo's file at the mapped path (checked blob by blob)                                            |

[`commit-map.txt`](commit-map.txt) maps every monorepo commit to its commit here.

Limitations:

- Every commit hash is new. `Merge pull request #N` messages refer to pull requests of **meal-ordering-platform**.
- Signatures (31 GitHub web-flow merge signatures in the monorepo) are dropped by any history rewrite.
- The monorepo's root `package.json`, `pnpm-workspace.yaml` and `turbo.json` are not in this history (they would collide with the app's `package.json` and were monorepo glue). Old commits therefore do not build on their own; the history is for reading, blame and `log --follow`.
- `packages/shared/src` appears as `src/shared` throughout the history.

## Changes made by the extraction

Everything below is in the single commit `chore: extract the web from the monorepo` on top of the history. No application or business code changed.

| File                                                   | Change                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                                         | Lint tooling from the monorepo root (`eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `prettier`, `typescript`, same ranges); `packageManager`, `engines`, `pnpm.onlyBuiltDependencies` (`esbuild`, `sharp`, `unrs-resolver`); `format` scripts; `@meal/shared: workspace:*` removed; `api:types` reads `openapi/openapi.json` |
| `pnpm-lock.yaml`                                       | The monorepo lockfile with one importer (root + `apps/web`), packages nothing reaches removed (`turbo`, `embedded-postgres`, `pg`). No package version changed                                                                                                                                                                                       |
| `src/shared` (was `packages/shared`)                   | Source unchanged. Its `package.json`, `tsconfig*.json` and `vitest.config.ts` removed: `@meal/shared` is now a path alias (`tsconfig.json`, `vitest.config.ts`), so the 22 importing files are unchanged and its tests run with the web's                                                                                                            |
| `tsconfig.json`                                        | Extends `./tsconfig.base.json`; `@meal/shared` alias                                                                                                                                                                                                                                                                                                 |
| `next.config.ts`                                       | `outputFileTracingRoot` is this repository                                                                                                                                                                                                                                                                                                           |
| `eslint.config.mjs`                                    | Ignore paths relative to this repository; `.claude/**` and `.kiro/**` ignored (agent skills; the monorepo never linted them); NestJS (`apps/api-legacy`) overrides removed                                                                                                                                                                           |
| `openapi/openapi.json`                                 | New: copy of the backend's `openapi.json` at `2fcd523` (was `../api/openapi.json`)                                                                                                                                                                                                                                                                   |
| `src/lib/api-types.test.ts`, `src/lib/api-types.ts`    | Path of the OpenAPI copy (test logic unchanged)                                                                                                                                                                                                                                                                                                      |
| `Dockerfile` (was `docker/web.Dockerfile`)             | Single-package build; runs `server.js`                                                                                                                                                                                                                                                                                                               |
| `docker-compose.yml` (was `docker/docker-compose.yml`) | Web + nginx only; the API is reached at `API_UPSTREAM` / `API_INTERNAL_URL`                                                                                                                                                                                                                                                                          |
| `docker/nginx.conf`                                    | A template: the API upstream is `${API_UPSTREAM}` (was the `api` Compose service)                                                                                                                                                                                                                                                                    |
| `.env.example`                                         | Web variables only (`API_INTERNAL_URL`, `NGINX_PORT`, `API_UPSTREAM`). `WEB_PORT` was not carried over: nothing reads it (`pnpm dev` uses port 3000)                                                                                                                                                                                                 |
| `.gitignore`, `.prettierignore`                        | Monorepo and Maven entries removed; generated-file paths updated                                                                                                                                                                                                                                                                                     |
| `AGENTS.md`, `README.md`                               | Scoped to the web; the canonical copy of `docs/` is in meal-ordering-backend                                                                                                                                                                                                                                                                         |

## The API contract

The backend's `openapi.json` is the source of truth (its `OpenApiTest` fails when it differs from what the API serves). This repository keeps a copy in `openapi/openapi.json`; `pnpm api:types` turns it into `src/lib/openapi.d.ts`, and `src/lib/api-types.test.ts` fails when the generated file is stale. After a backend API change: copy the file, run `pnpm api:types`, commit both.

Nothing checks automatically that the copy matches the backend's current file; compare them when the backend's API changes.

## Rollback

The monorepo `quangnguyen-pnj/meal-ordering-platform` is unchanged (`main` at `2fcd523`, all branches). To go back, keep working there and archive the two new repositories.
