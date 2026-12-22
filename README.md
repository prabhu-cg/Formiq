<img src="public/formiq-logo.svg" alt="Formiq logo" width="56" />

# Formiq

**Think clearly. Instruct intelligently.**

Live: **https://getformiq.vercel.app** (runs a labelled Mock AI; see Deploying).

Formiq turns a vague idea into a precise, structured AI prompt. Instead of handing you a template, it works out what you mean, asks only the questions that would change the result, builds an editable blueprint, and then writes the prompt from that blueprint.

1. Describe an idea in your own words.
2. Formiq identifies the intent, and what is stated, inferred, assumed or missing, then goes straight to the questions (no extra click).
3. It asks one contextual question at a time (skip, "I don't know", go back, edit any answer).
4. When the last question is answered it builds a structured blueprint and the prompt in one step. The blueprint stays open to review: every line is editable and marked **You said / Inferred / Assumed**. "Just give me the prompt" skips the questions and marks every gap as an assumption.
5. You get a complete prompt (General, ChatGPT, Claude, Gemini, coding-assistant or website-builder layouts, in four styles), plus a rule-based instruction-quality report.
6. Copy it, export Markdown or text, and find it again later in My Projects or the Prompt Library.

No account is needed. Projects live in your browser (IndexedDB). JSON backup and restore is built in.

### What V1.1 adds

- **Discovery:** adaptive follow-ups, "why this matters" for every question, a *Custom* depth (topics, count, importance), field-specific questions (healthcare, finance, legal and more), clearer contradiction and complexity reasoning.
- **Blueprint:** priorities, groups and dependencies (loops refused), conflict detection with one-click resolutions, a completeness report, an inferred/assumed review queue, snapshots with comparison, domain-specific blocks, curated and personal templates, saved contexts.
- **Prompts:** profile registry with coding-assistant and website-builder layouts, four styles, five structural variations with side-by-side comparison, full version history (name, note, pin, compare, restore, duplicate; nothing is overwritten).
- **Quality in two separate layers:** a deterministic rule-based score, and an optional AI review. Neither predicts how an AI will respond, and the UI says so.
- **Library:** favourites, tags, collections, archive, search and filters, JSON and Markdown export, validated import.
- **Free and Pro** entitlements configured in one place, a daily AI-credit allowance, a Usage page. Accounts, sync and checkout are **not** part of this release yet; see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Quick start

```bash
npm install
cp .env.example .env.local      # AI_PROVIDER=mock works out of the box
npm run dev                     # marketing site: http://localhost:3000  ·  app: http://localhost:3000/app
```

Requires Node 20.19+ (developed on Node 24).

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (uses the mock AI provider by default) |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit and integration tests (186) |
| `npm run test:coverage` | Same, with V8 coverage |
| `npm run test:e2e` | Playwright: builds the app, serves it with the mock provider, runs 66 browser tests including axe accessibility scans (first run: `npx playwright install chromium`) |

## Environment variables

See [`.env.example`](.env.example). All are server-only; none are exposed to the browser.

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `mock`, `openai-compatible` or `anthropic`. **In production there is no default**: unset means the API returns `503 not_configured`. Mock results are never served silently. |
| `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` | Provider credentials and model. Validated at request time with Zod; error messages never echo secrets. |
| `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_JSON_MODE` | Timeout, retry count and JSON-mode toggle |
| `RATE_LIMIT_PER_MIN` | Per-IP, per-instance limit (default 20) |
| `FORMIQ_ALLOWED_ORIGINS` | Extra origins allowed to call the API |
| `FORMIQ_LOG_USAGE` | Metadata-only usage log line per AI call |
| `FORMIQ_DEFAULT_PLAN` | `free` (default) or `pro`: the plan every visitor gets until accounts and billing exist |
| `FORMIQ_PLAN_CONFIG` | JSON override of plan features and limits |
| `FORMIQ_CREDIT_WEIGHTS` | JSON override of credits per AI step |
| `FORMIQ_METER_MOCK` | Meter the mock provider too (to test limits). Default `false` |
| `FORMIQ_ABUSE_BURST_MAX`, `FORMIQ_ABUSE_REPEAT_MAX`, `FORMIQ_ABUSE_COOLDOWN_SEC` | Abuse-detection thresholds |
| `FORMIQ_ADMIN_TOKEN` | Enables `GET /api/admin/usage` (bearer token, 16+ characters) |
| `FORMIQ_ALLOW_PLAN_HEADER` | **Automated tests only. Never set in production**: it lets a request pick its own plan |

## Architecture

```
src/
  schemas/           Zod schemas: the single source of truth for every data shape and API contract
  types/             Types inferred from the schemas
  intent/            Rule-based intent analysis (heuristics), prompt builder, client service
  discovery/         Question bank, discovery engine (queue, depth, back/edit, "more"), prompts, service
  blueprint/         Deterministic builder, immutable edit operations, section merge, prompts, service
  prompt-generator/  Profile registry, styles, variations, composer, version history, export (md/txt), optional AI refine
  quality/           Layer 1: deterministic rules v2.0 (10 weighted dimensions, every check listed). Layer 2: optional AI review
  entitlements/      Free/Pro definitions, server plan resolution, client provider
  usage/             Credit weights, usage store, metering, abuse detection
  library/           Library rows, filters, export and import
  storage/           IndexedDB wrapper, projects, templates, settings, backup/restore
  providers/         AI abstraction: mock, openai-compatible, anthropic; env validation; runner (timeout, retry, repair)
  server/            API handler, guard (origin + client header), rate limit, usage hooks, task registry
  components/        shell, common, workspace, project (stages), ui (shadcn/ui on Base UI)
  app/               Routes and design tokens (globals.css): (marketing)/ landing + privacy at /, app/ is the product under /app, api/ the AI routes
tests/               unit/, integration/, e2e/
```

**How AI is used.** Five server-side tasks: `analyze` (intent), `questions` (question plan), `blueprint`, `refine` (optional prompt tidy-up) and `quality` (optional AI review, Pro). Each returns JSON that is validated with Zod on the server *and* again in the browser; invalid output gets one repair attempt, then a clear error. Everything else is deterministic and testable: question prioritisation and stopping rules, blueprint editing, prompt composition and quality scoring. The prompt is composed from the approved blueprint, so it cannot contain requirements you did not state, confirm or accept.

**Provenance.** Intent items are `explicit | inferred | assumption | unknown`; blueprint lines are `confirmed | inferred | assumption`. Editing a line confirms it. "I don't know" records a labelled assumption; "Skip" records nothing.

**Quality, in two layers.** Layer 1 is an *instruction quality assessment*: fixed rules over the blueprint and prompt text (clarity, context, specificity, constraints, consistency, deliverables, output, ambiguity, contradictions, feasibility). The same blueprint always scores the same, and every check is visible. Layer 2 is an optional AI review, stored and shown separately and never blended into layer 1. Neither is a prediction of how any model will respond, and the UI says so.

**Prompt formats.** General, ChatGPT, Claude, Gemini, Coding assistant and AI website builder are *layout profiles* held in a registry (plain headings, Markdown, XML tags, labelled sections, checklists). Formiq has not validated model-specific performance and does not claim any. Styles (Concise, Balanced, Detailed, Comprehensive) and variations change structure, and every instruction a variation adds is listed.

**Plans.** See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for what is enforced on the server (AI features and credits) and what is gated only in the interface (local features), and why that distinction matters.

## Security and privacy

- API keys exist only in server environment variables and are used only in server routes. No `NEXT_PUBLIC_` variables.
- `/api/ai/*` requires same-origin requests (an `Origin` header is mandatory in production) plus an `x-formiq-client` header, caps body size (256 KB), validates every request with Zod and rate limits per IP.
- User text is wrapped as untrusted data in every AI prompt, delimiter tags are neutralised, and model output is schema-validated. Instruction-like text is flagged in the UI and never followed. Generated prompts are never executed.
- Server logs contain only task, provider, status, duration and token counts, never prompt or description text.
- Rendering uses React's escaping; nothing is injected as HTML. Imported backups are treated as untrusted (size cap, per-record validation, control characters stripped).
- Security headers (CSP, frame, referrer, permissions, nosniff) are set in `next.config.ts`.
- **External processing:** when a live provider is configured, a project's description, answers and blueprint are sent through the Formiq server to that provider (see the AI section of Settings, which states this to users). The provider's retention terms apply. Nothing else leaves the device.
- Users can export all data (Settings → Download backup) and delete everything (Settings → Delete all my data).

**Known limits.** The rate limiter, the abuse detector and the credit counter are in-memory, so they are per server instance and reset on cold start; on Vercel, add a [Firewall rate-limit rule](https://vercel.com/docs/vercel-firewall) for a hard cap. Data is stored per browser profile; clearing site data deletes projects unless you made a backup. There is no sync between devices yet.

## Deploying to Vercel

The repo includes `vercel.json` pinning `framework: nextjs` (projects created from the CLI default to the "Other" preset and would serve 404s). The current production project is `getformiq` and sets `AI_PROVIDER=mock` explicitly.

1. Push the repo and import it in Vercel (framework: Next.js; no build settings to change).
2. Add environment variables (Project → Settings → Environment Variables), for example for the AI Gateway:
   - `AI_PROVIDER=openai-compatible`
   - `AI_BASE_URL=https://ai-gateway.vercel.sh/v1` (confirm against the AI Gateway docs)
   - `AI_API_KEY=<your AI Gateway key>`
   - `AI_MODEL=<a model id from the AI Gateway model list>`
3. Deploy. Open `/api/health` on the deployment: `configured: true` and a `kind` of `live` means AI is wired up. If it reports `configured: false`, the `problem` field says why (it never shows secrets).
4. Optional: add a Firewall rate-limit rule for `/api/ai/*`, and a usage hook (`registerUsageHook` in `src/server/usage.ts`) if you need metering.

Without AI environment variables a production deployment still serves the whole UI, but analysis returns a clear "AI isn't set up" message. It does not fall back to mock output. To preview with the mock provider, set `AI_PROVIDER=mock` explicitly (the UI labels everything "Mock AI").

## Accessibility

Built to WCAG 2.2 AA: full keyboard operation, visible focus, a skip link, labelled controls, state never conveyed by colour alone (provenance markers carry icon and text), reduced-motion support, light and dark themes with checked contrast. The Playwright suite runs axe-core (WCAG 2.0–2.2 A/AA rules) over every page and every project stage in both themes. Automated checks catch a subset of issues, so manual screen-reader testing is still recommended before a public launch.

## Design

Product and design context: [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md). The visual system is Ordo's "White Paper on a Butter Desk" (white paper work surfaces on a butter-cream desk, Newsreader + DM Sans, one amber action). Tokens (colour, type scale, spacing, radius, shadow, component states, breakpoints) live in `src/app/globals.css`. The logo is `public/formiq-logo.svg`; favicon, Apple icon and social card are generated from it (`src/app/icon.svg`, `favicon.ico`, `apple-icon.png`, `opengraph-image.png`).

## Scope

This is V1.1 phase A: advanced prompt intelligence, the library, Free/Pro entitlements and usage limits. There are still **no accounts, no cloud sync and no payments**; the Plans page is informational and shows no prices. Accounts with Supabase sync and billing (Stripe, with Razorpay behind the same interface) are the next phases. The live site runs the Free plan on a labelled Mock AI, so Pro features appear locked there. To preview them, run locally with `FORMIQ_DEFAULT_PLAN=pro`.
