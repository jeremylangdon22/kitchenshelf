# Gourmise

Recipe management app. Next.js frontend, Fastify/tRPC API on Lambda, Snowflake and Postgres, deployed on Vercel + AWS.

---

## Daily dev

Open `go.html` in a browser — it has run commands, URLs, and deploy shortcuts for every service.

---

## First-time local setup

**1. Install dependencies**
```bash
pnpm install
```

**1a. Install ngrok** *(optional)*

`pnpm dev` starts an ngrok tunnel to the app (port 3001) automatically if ngrok is installed — useful for mobile testing and webhook development. If ngrok isn't installed, dev starts normally and prints a skip message.

```bash
brew install ngrok
ngrok config add-authtoken <your-token>   # from ngrok.com → Your Authtoken
```

**2. Start local Postgres**
```bash
# First time — create the container
docker run -d --name gourmise-local -p 5432:5432 \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres \
  postgres:16

docker exec -it gourmise-local psql -U postgres \
  -c "CREATE DATABASE gourmise_local;"

# Subsequent times — start the existing container
docker start gourmise-local
```

**3. Create `.env.local`** in the repo root:
```
DATABASE_URL=postgres://postgres:postgres@localhost:5432/gourmise_local
```
Add remaining vars (Clerk keys, etc.) — see `doc/SETUP.md` for the full list.

**4. Build shared libs**
```bash
pnpm --filter @gourmise/db --filter @gourmise/config --filter @gourmise/ingest build
```

**5. Run migrations**
```bash
./script/migrate_local.sh
```

---

## Tests

```bash
./script/test_local.sh
```

Requires the local Postgres container to be running.

---

## Deploy

**Staging** — auto-deploys on every push to `main`.

**Production** — cut a version tag:
```bash
git tag v1.2.3 && git push && git push origin v1.2.3
```

---

## Docs

| File | Contents |
|---|---|
| `doc/SYSTEM_ARCHITECTURE.md` | System overview — apps, services, data flow |
| `doc/CONVENTIONS.md` | Naming, patterns, tRPC conventions |
| `doc/ERD.md` | Entity relationship diagram |
| `doc/URL_ARCHITECTURE.md` | Domain and URL conventions |
| `doc/CICD_ARCHITECTURE.md` | Deploy pipeline, environments, rollback |
| `doc/TESTING_ARCHITECTURE.md` | Test layers, Cortex seam, fixture strategy |
| `doc/SETUP.md` | Full infrastructure setup (from scratch) |
| `doc/SEARCH_ARCHITECTURE.md` | Full-text search design |
| `doc/FACETS_ARCHITECTURE.md` | Food catalog and facets design |
| `doc/MERGE_FLOW_ARCHITECTURE.md` | Recipe merge flow |
| `doc/GROCERY_LIST_ARCHITECTURE.md` | Shop (grocery list) design |
| `doc/ACTIVITY_LOGGING.md` | Chef activity log — schema, admin view |
| `doc/MONITORING_ARCHITECTURE.md` | Monitoring and observability |
| `doc/SCALING_ARCHITECTURE.md` | Scaling decisions and future headroom |
| `doc/BACKLOG.md` | Feature backlog and active work |
| `doc/PRD*.md` | Product requirements by feature area |
| `memory/` | Workflow diagrams, project context |
