# Sawline

**Cutting plans, offcut stock and shop-floor tracking for panel shops.**

A panel shop gets a parts list for a kitchen. Sawline works out how to cut it from the fewest sheets. It uses leftover offcuts before opening a new sheet, prices the job, and prints a cutting plan and a QR label for every piece. While the job is on the saw, operators scan each label, and the plan shows in real time what has been cut.

```
parts list ──► optimize (queue) ──► cutting plan PDF + QR labels ──► scan on the shop floor ──► project done
                    │                                                         │
                    └── uses offcut stock first, saves new offcuts ◄──────────┘
```

**Demo account:** `demo@sawline.dev` / `Demo@12345` (owner) · `operator@sawline.dev` / `Demo@12345` (operator, shop floor only)

---

## What it does

| | |
|---|---|
| **Multi-material optimization** | Every material in a project is solved separately: thickness, sheet size, blade kerf, trim and grain direction. 45 strategies are tried per material and the best plan wins. Ranking order: nothing left unplaced, then fewest new sheets, then the biggest reusable leftover, then the fewest cuts. |
| **Offcut stock** | Leftovers above a size you set go back into stock automatically. The next plan fills stock offcuts (smallest first) before opening a new sheet, and the quote shows the money saved. |
| **Saw-ready cut sequence** | Cuts are recorded in an order a panel saw can actually make: guillotine cuts, each splitting a region created by an earlier cut. The web app replays them cut by cut, and the PDF numbers them. |
| **Quote** | New sheets, edge banding per metre (long and short edges per part) and cutting per metre. |
| **Shop floor** | Each physical piece gets an 8-character code and a QR label (3×8 A4 sheet). Operators scan with the phone camera, with a USB scanner, or by typing the code. Undo is supported. Project status moves through Quoted → In production → Done on its own. |
| **Live estimate** | While parts are being typed, the same optimizer runs in the browser to show sheets per material. The authoritative plan runs on the server, with the offcut stock. |
| **Teams** | Owners manage materials, projects and users. Operators only see the shop floor, materials and offcuts. |
| **i18n** | English, Spanish and Portuguese. |

## Architecture

```
packages/optimizer   Pure TypeScript, zero dependencies. Packing, cut sequencing, offcuts, quote, CSV.
                     Same code runs in the API worker and in the browser (live estimate, login hero).
apps/api             NestJS 10 · Prisma 5 / PostgreSQL · BullMQ / Redis · pdfkit · qrcode
apps/web             Vue 3 · Vue Router · Vite · no UI kit (hand-written CSS, self-hosted fonts)
```

**Optimization is a background job.** `POST /projects/:id/plans` returns immediately with a `QUEUED` plan. A BullMQ worker solves it, writing progress to the plan row, and the client polls. The job id is the plan id, so a plan is never queued twice. There are 3 attempts with exponential backoff.

**Offcut stock is concurrency-safe.** Two plans running at the same time could pick the same offcut. The worker claims offcuts inside a transaction with a conditional `updateMany … where consumedByPlanId is null`. If the count doesn't match, another plan took one; the job throws `StockChangedError`, and BullMQ retries it against the new stock.

**Plans follow the data:**
- Re-optimizing replaces the previous plan. Offcuts it consumed return to stock (FK `SET NULL`), and offcuts it produced but nobody used are deleted.
- Editing parts drops the stale plan.
- Once a single piece is cut, both are blocked with `409`, because you can't re-plan a sheet that's already been sawn.

### Security

- **Deny by default.** The global `JwtAuthGuard` protects every route, and public routes opt out with `@Public()`. `RolesGuard` enforces OWNER/OPERATOR, and the throttler runs before both.
- **Multi-tenant by construction.** The workshop id lives in the JWT (`wid`), and every query is scoped by it. Another workshop's resources answer `404`, not `403`, so ids can't be probed. Attaching another workshop's material to your project is rejected.
- **Refresh tokens rotate.** They are stored as SHA-256 hashes, not bcrypt, because bcrypt silently ignores input after 72 bytes and a JWT is longer than that. Logout revokes the token.
- **Input hardening.** `ValidationPipe` runs with `whitelist` + `forbidNonWhitelisted`, so a `role` field slipped into `/register` is a `400`. The API also uses Helmet and an explicit CORS origin.
- **Web app tokens.** The access token lives only in memory. The refresh token is kept in `localStorage` so a reload doesn't log you out. That's a deliberate trade-off: it allows the web app and the API to live on different hosts. A same-site deployment should switch to an `httpOnly` cookie. Concurrent 401s trigger a single refresh, not one per request.

### Tests

- **Optimizer:** unit tests plus a property/fuzz test. The fuzz test generates random part lists and replays every cut on a virtual saw. It checks that every cut runs edge to edge through an existing region, that no two pieces overlap (kerf included), and that every piece is inside the trimmed sheet.
- **API e2e** (real PostgreSQL + Redis):
  - Tenant isolation, operators blocked from owner routes, and role escalation through registration.
  - The full job: queue → plan → labels PDF → scan → second scan reports "already cut" → plan and parts locked → another workshop can't scan the labels.
- **CI:** GitHub Actions runs all of it with Postgres and Redis service containers, then the typecheck and the build.

## Run it locally

Requirements: Node 20+, pnpm 9 (`corepack enable`), Docker.

```bash
pnpm install                          # also builds the optimizer and generates the Prisma client
docker compose up -d                  # PostgreSQL on :55432, Redis on :56379
cp apps/api/.env.example apps/api/.env
pnpm db:setup                         # creates the schema and loads the demo workshop
pnpm dev                              # API on :3000, web on :5173
```

- Web app: http://localhost:5173. Click **Try the demo**.
- API docs (Swagger): http://localhost:3000/api/docs

Other commands: `pnpm test` (optimizer), `pnpm test:e2e` (API, needs Docker running), `pnpm typecheck`, `pnpm build`.

If ports 55432 or 56379 are taken, set `DB_PORT` / `REDIS_PORT` before `docker compose up`, and update `apps/api/.env` to match.

## Deploying

- **API:** `apps/api/Dockerfile` (build from the repo root: `docker build -f apps/api/Dockerfile .`). It runs `prisma migrate deploy` on start. It needs `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `WEB_ORIGIN`.
- **Web:** static build (`pnpm --filter @sawline/web build` → `apps/web/dist`). Set `VITE_API_URL` to the API origin, and configure SPA fallback to `index.html`.

## Decisions and trade-offs

- **Guillotine packing, not free-form nesting.** Panel saws only make edge-to-edge cuts. A layout that isn't guillotine-cuttable looks efficient on screen and is useless in the shop.
- **Many fast heuristics instead of one exact solver.** 45 strategies finish in milliseconds per material and are deterministic. An exact solver would be slower and harder to reason about for a few percent in rare cases.
- **Optimizer as a shared package.** The browser estimate and the server plan can't drift apart, because they run the same code.
- **Polling, not WebSockets, for job progress.** Jobs take a second or two, and polling needs no sticky sessions or extra infrastructure. It would be the first thing to change at scale.
- **One row per physical piece** (`PlanPiece`), not a quantity counter, so each label is individually traceable: who cut it and when.

---

Built by **Luciano Brito**, full-stack developer (TypeScript · NestJS · Vue). Also a woodworker, which is where the problem came from.
