# Formiq architecture (V1.1)

This document describes how the V1.1 "advanced prompt intelligence" release is put together, what is enforced where, and what is deliberately not built yet. V1.0 behaviour is unchanged unless stated.

## Principles

1. **Local first.** Projects, library, templates and contexts live in the browser (IndexedDB). Nothing is synced anywhere in this phase.
2. **Deterministic by default.** Question selection, conflict detection, completeness, prompt composition and the rule-based quality score are pure functions. Only four steps call an AI model (`analyze`, `questions`, `blueprint`, `refine`) plus the optional AI quality review (`quality`).
3. **Additive data.** Every V1.1 schema field is optional or defaulted, so V1.0 projects and backups stay valid. `migrateProject` fills the new shape on read and on import, is idempotent, never removes user text and never changes `updatedAt`.
4. **Entitlements are data.** No component checks a plan name. Everything asks `can(feature)` or `limit(key)` against one definition (`src/entitlements/plans.ts`).
5. **Never overwrite the user's work.** Prompt edits, restores and duplicates add versions. When history is full the app asks before deleting anything.

## Module map

```
src/entitlements/   plans.ts (features, Free/Pro, FORMIQ_PLAN_CONFIG), server.ts (plan for a request), client.tsx (provider + hooks)
src/usage/          costs.ts (credit weights), store.ts (UsageStore, in-memory), meter.ts (check, then charge after success), abuse.ts
src/server/         handler.ts (guard -> validate -> plan gate -> abuse -> allowance -> provider -> charge), tasks.ts, identity.ts
src/storage/        db.ts (v2 stores), migrate.ts, projects.ts, library.ts, backup.ts (backup v2, reads v1)
src/discovery/      engine.ts (adaptive priority, follow-ups, depths incl. custom), question-bank.ts (topics, explanations)
src/blueprint/      build, edit, conflicts, completeness, diff, assumptions, seed, templates, context
src/prompt-generator/  profiles.ts (registry), styles.ts, variations.ts, compose.ts, diff.ts, versions.ts
src/quality/        score.ts (rules v2.0, layer 1), ai.ts + service.ts (layer 2)
src/library/        rows, filters, export/import
```

## Plans, entitlements and where they are enforced

| Capability | Free | Pro | Enforced |
|---|---|---|---|
| Quick and Balanced discovery | yes | yes | n/a |
| Thorough and Custom discovery | no | yes | **server** (`questions` task gate) and UI |
| AI quality review (layer 2) | no | yes | **server** (`quality` task requires `quality_ai`) and UI |
| Blueprint priorities, groups, dependencies, conflicts, assumption review, compare, domain blocks | no | yes | UI only (local feature) |
| Coding assistant / website builder profiles, Comprehensive style | no | yes | UI only (local feature) |
| Prompt variations and comparison | no | yes | UI only (local feature) |
| Premium templates, saved contexts | no | yes | UI only (local feature) |
| Daily AI credits, versions per project, saved templates, snapshots | 25 / 10 / 3 / 5 | 300 / 100 / 100 / 30 | credits: **server**; others: UI |

**Honest limitation.** Features that run entirely in the browser cannot be protected from a determined user who edits their own local code or storage. They are gated in the UI so the product behaves correctly, but the server cannot see them. What *costs money* (AI inference) is enforced on the server and is the part that matters commercially. When accounts ship, the plan will come from a verified session instead of configuration, and nothing about the gating call sites changes.

`resolvePlanId` (src/entitlements/server.ts) is the single place that decides a request's plan. Today it returns `FORMIQ_DEFAULT_PLAN`. The `x-formiq-plan` header is honoured only when `FORMIQ_ALLOW_PLAN_HEADER=true`, which exists for the Playwright suite and must never be set in production.

## Usage and credits

- Only **live** provider calls are metered. The labelled mock provider and every local operation (editing, quality rules, exports, comparison) are free, unless `FORMIQ_METER_MOCK=true` is set to test limits.
- Order in the handler: guard, task lookup, provider, parse, plan gate, abuse check, allowance check, run, **charge after success**. A failed or timed-out call costs nothing.
- Weights per step come from `FORMIQ_CREDIT_WEIGHTS` (defaults: analyze 1, questions 1, blueprint 3, refine 2, quality 3). The window is the UTC day.
- Responses carry `meta.usage` (cost, remaining, allowance). Limit errors are `429 usage_limit` with `resetsAt`; plan errors are `402 plan_required` with the `feature`; abuse is `429 abuse_suspected`.
- The `UsageStore` interface is the seam for persistence. The current store is in memory, so counts are **per server instance and reset on cold start**. That is acceptable for guarding spend in this phase and is not a billing ledger. Phase B/C replace it with a database.
- The browser keeps a private usage log (step, time, credits, never text) for the Usage page.

## Data model changes (schema version 2)

Project: `schemaVersion`, `blueprintHistory` (approved snapshots, trimmed to the plan limit), `aiQuality`, `templateId`, `customDiscovery`. Blueprint: `revision`, `industry`, `extensions`, `dismissedConflicts`, item `priority`/`group`/`dependsOn`. Prompt version: `kind`, `name`, `notes`, `pinned`, `originalText`, `blueprintRevision`, `settings`, `parentId`, `quality`, `aiQuality`. New stores: `blueprintTemplates`, `contexts`, `collections`, `libraryMeta`, `libraryItems`, `usage`. `targetFormat` is now an open string validated by a pattern, so profiles can be added without a schema change. Backups are version 2 and still read version 1.

## Extending

- **New prompt profile:** call `registerProfile({...})` in `src/prompt-generator/profiles.ts`. It is data (renderer, section titles, order, role style); the composer never mentions a model.
- **New plan feature:** add it to `FEATURES` and `FEATURE_INFO`, put it in the plans that include it, and gate the call site with `can()` or, for an AI task, `requires`/`gate` in `tasks.ts`.
- **New AI step:** add a task to `tasks.ts`, a weight in `costs.ts`, and a mock response in `providers/mock.ts`.

## Not built yet

- **Accounts and cloud sync (Phase B).** Planned on Supabase with email auth, explicit consent before any project content leaves the device, local-first writes and a conflict policy that never discards local data.
- **Payments (Phase C).** Planned behind a provider interface (Stripe first; Razorpay for India behind the same interface, enabled only with the owner's own keys). Prices and availability must be read from the provider, never hard-coded. Webhooks and secrets stay server-side.

Until then the Plans page states plainly that checkout is not switched on and shows no prices.
