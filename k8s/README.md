# Kubernetes deployment – meal-web

The web runs on Kubernetes, deployed by Argo CD from this repository (GitOps). The API (`meal-api`,
repository meal-ordering-backend) has the same layout in its own `k8s/` and deploys into the same
namespace. **Its `k8s/README.md` is the full guide** (Secret, database, replicas, open questions for
the platform team); this file covers what is specific to the web.

```
docker/nginx.conf       the same-domain proxy, used by Docker Compose and (as a ConfigMap) by Kubernetes
docker/kustomization.yaml  turns nginx.conf into ConfigMap meal-web-nginx (included by k8s/base)
k8s/
  base/                 Deployment meal-web (Next.js + nginx containers), ClusterIP Service meal-web-service:8080
  overlays/local/       kind cluster "plc": HTTPRoute meal.localhost on traefik-gateway
  overlays/uat/         UAT: ConfigMap, Service on 192.168.5.28:8010 (externalIPs), image set by CI
  overlays/prod/        production placeholder (TODOs only)
  ci/                   in-cluster CI/CD (Argo Workflows): CronWorkflow meal-web-ci, WorkflowTemplate meal-web-release
  argocd/               Argo CD Applications: meal-web-uat (auto-sync), meal-web-ci (auto-sync),
                        meal-web-prod (manual, placeholder)
```

## Architecture (UAT)

```
browser ──https──> 192.168.1.69  company reverse proxy: http -> https redirect, TLS ends here
                     │
                     ├─ pnjp-datcom-uat.pnj.com.vn      ──http──> 192.168.5.28:8010  Service meal-web-public (externalIPs)
                     │                                              └─> pod meal-web: nginx :8080
                     │                                                    ├─ /      -> Next.js 127.0.0.1:3000 (same pod)
                     │                                                    └─ /api/  -> meal-api-service:3001
                     │
                     └─ pnjp-datcom-api-uat.pnj.com.vn  ──http──> 192.168.5.28:8011  Service meal-api-public (meal-ordering-backend)
```

- **One pod, two containers**, like `docker-compose.yml`: `web` (this repository's image, Next.js
  standalone on 3000) and `nginx` (`nginx:1.27-alpine`, port 8080). Only nginx is in the Service.
  nginx sends `/api/` to the API with the prefix kept, `client_max_body_size 10m`,
  `proxy_read_timeout 60s`.
- **The browser only calls the same-origin `/api`** (`src/lib/api.ts`); Next.js calls the API
  server-side at `API_INTERNAL_URL=http://meal-api-service:3001` (`src/lib/server-api.ts`).
- **One image for every environment.** There are no `NEXT_PUBLIC_*` variables; `API_INTERNAL_URL`
  and nginx's `API_UPSTREAM` come from the overlay's ConfigMap `meal-web-config` at runtime.
  (`next.config.ts` also has a `/api` rewrite to `API_INTERNAL_URL`, fixed at build time; it is for
  `pnpm dev` only, since nginx answers `/api/` before Next.js sees it.)
- **No TLS in the cluster.** TLS ends at the company proxy. nginx passes the proxy's
  `X-Forwarded-Proto` and `X-Forwarded-Host` on to the API (falling back to its own `$scheme` and
  `$host` when they are absent, as with Docker Compose), so the API knows the browser used https.
- **Non-root**: Next.js runs as `node` (1000), nginx as `nginx` (101) on port 8080, both with a
  read-only root filesystem and `emptyDir`s for the paths they write.

## First-time setup (UAT)

Follow meal-ordering-backend's `k8s/README.md` (Argo Workflows, the Secret `meal-ci-git`, namespace
`meal-uat`, Secrets, the API's Argo CD apps). Then for the web:

1. In Argo CD, create the app from `k8s/argocd/meal-web-ci.yaml`. Its first run (within 3 minutes)
   pushes `meal-web:uat-<sha7>` and writes it into `k8s/overlays/uat` on main.
2. In Argo CD, connect this repository and create the app from `k8s/argocd/meal-web-uat.yaml`.
   Create it after meal-api-uat: nginx resolves `meal-api-service` when it starts and restarts until
   that Service exists.
3. Check: https://pnjp-datcom-uat.pnj.com.vn shows the sign-in page and
   https://pnjp-datcom-uat.pnj.com.vn/api/health answers `{"status":"ok"}` (through nginx).

The web needs no Secret.

## CI/CD in the cluster

There is no GitHub Actions. The web's pipeline runs in the UAT cluster with Argo Workflows, exactly
like the API's (meal-ordering-backend's `k8s/README.md`, "CI/CD in the cluster", has the setup, the
day-to-day commands and how to move the source to another Git host):

```
CronWorkflow meal-web-ci (every 3 minutes, namespace meal-ci) -> WorkflowTemplate meal-web-release
  plan    newest commit of main that changes the image (k8s/, docs/, *.md, .github ignored);
          is 192.168.5.28:5000/meal-web:uat-<sha7> there?  does k8s/overlays/uat name it?
  test    pnpm install --frozen-lockfile, typecheck, lint, test (node:22, pnpm from Corepack)
  build   BuildKit rootless: build + push uat-<sha7>
  deploy  newTag in k8s/overlays/uat, commit "chore(deploy): meal-web uat -> uat-<sha7> [skip ci]",
          push to main ─> Argo CD meal-web-uat syncs ─> rolling update
```

Settings (Git URL, registry, image) are in the ConfigMap of `k8s/ci/kustomization.yaml`; pnpm's
downloads are kept in the PVC `meal-web-ci-cache`. There are no pull-request checks any more: run
`pnpm typecheck && pnpm lint && pnpm test` before merging.

A change to `docker/nginx.conf` changes the generated ConfigMap's name, so Argo CD rolls the pod. It
also builds a new image (only `k8s/`, `docs/`, Markdown and `.github` are ignored), which is harmless.

## Local cluster (kind)

See meal-ordering-backend's `k8s/README.md` for the whole sequence (API and PostgreSQL first). For
the web alone:

```bash
docker build -t meal-web:local .
kind load docker-image meal-web:local --name plc
kubectl --context kind-plc apply -k k8s/overlays/local
```

Then open http://meal.localhost:8082 (HTTPRoute on Gateway `traefik-gateway` in namespace `traefik`).

## Open questions

See "Open questions for the platform team" in meal-ordering-backend's `k8s/README.md`. Specific to
the web: whether the proxy at 192.168.1.69 sends `X-Forwarded-Proto: https` and `X-Forwarded-Host`
when it forwards to 192.168.5.28:8010.
