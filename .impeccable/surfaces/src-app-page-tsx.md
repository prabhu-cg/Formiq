---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: []
---

# Surface brief: Formiq app (all routes)

Scope and mode: Operate. Whole app: Workspace, project flow (understand, discovery, blueprint, prompt), My Projects, Prompt Library, Templates, Settings, Upgrade placeholder. Code-led build (Operate is always code-led).

Audience, job, task: a non-expert with a vague idea who must end with a complete prompt they trust. Frequent task: answer one question, review what the system understood, edit a blueprint, copy a prompt.

Constraints: user-pinned look (modern professional SaaS, minimalist, neutral foundation, subtle accent, no gradients, no generic AI styling, small radius, Manrope with Inter fallback, light and dark, WCAG 2.2 AA). Every visible control works; mock results are labelled; no fabricated customers, prices or claims.

## Direction contract

THESIS: The product is a worksheet that fills in as you answer, not a chat. One question at a time sits beside a live ledger of what the system understood, and every line in that ledger declares its provenance: you said it, it was inferred, or it was assumed. Refuses the category default of chat bubbles, sparkle icons, and a grid of same-size template cards.

OWN-WORLD: Cool slate-tinted paper-white canvas (never cream), a slightly deeper neutral for sidebar and panels, one deep teal accent reserved for the primary action, current selection and "you said it" markers. Manrope throughout, Inter as fallback, a 1.2 scale, mono only for the prompt text itself. 1px hairline rules instead of shadows, 7px radius, ledger rows separated by rules rather than boxed cards. Provenance markers are a fixed vocabulary: check = you said, dashed circle = inferred, amber question circle = assumed. Dark theme is ink slate with the same teal lifted for contrast.

STORY: A first-time visitor understands within seconds that they can just type their idea. They trust the result because the ledger separates what is theirs from what was guessed. They finish by copying or exporting a prompt and can reopen it later from My Projects or the Library.

FIRST VIEWPORT: Desktop 1440x900. Left sidebar 240px: wordmark, five nav items, Upgrade to Pro and local-storage status at the bottom. Main column max 720px: heading "What are you trying to get done?", then the large idea textarea (min 176px) with the specified placeholder; under it on one row the character count, Paste and Clear on the left, depth selector and the primary button "Understand my idea" on the right. Below: examples as plain text rows, then category shortcuts as a chip row. "How Formiq works" is a compact dismissible panel in the right rail (after the examples on narrow screens). A 320px right rail from xl holds Recent projects or the empty state. Tablet: sidebar becomes a 64px icon rail. Mobile: single column, bottom tab bar, composer first.

FORM: seed: none (pinned). Pinned by the user's brief in their words: "Modern professional SaaS", "Minimalist, clean and intuitive", "Neutral visual foundation. Subtle accent colour", "No excessive gradients", "Avoid excessive rounded cards", "Manrope preferred, Inter fallback". The first-surface experience is pinned by the brief's Home / Workspace spec: "Prominent idea input", "Clear primary action", "Example descriptions", "Optional category shortcuts", "Recent projects", "Empty state", primary CTA "Understand my idea", and "Do not require users to select a category before describing their idea".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
