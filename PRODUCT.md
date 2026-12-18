# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Next.js (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Lucide icons, Zod, IndexedDB, Vitest, Playwright. Deployed on Vercel. Specified by the user.

## Users
Primary: non-expert everyday users who have a vague or incomplete idea of what they want from an AI and no prompt-engineering knowledge. Trade-offs favour guidance, plain language and low cognitive load over density. Secondary (confirmed only as "general-purpose"): professionals who want control over the result, reached through depth settings and direct editing.

## Product Purpose
Formiq (tagline: "Think clearly. Instruct intelligently.") turns vague, incomplete or unstructured descriptions into precise, structured AI prompts. The flow: describe an idea → the system understands intent → identifies missing information → asks contextual follow-up questions one at a time → builds an editable structured blueprint → generates the final prompt → the user evaluates, copies and exports it. Success: a user with an incomplete idea ends with a complete, self-contained prompt they trust, and can see which parts they stated, which were inferred and which were assumed.

## Positioning
Intelligent requirements discovery before prompt generation. Not a prompt template marketplace. Explicit separation of explicit / inferred / assumed / unknown information, with visible confidence.

## Operating Context
Production runs the deterministic mock AI provider, set explicitly and labelled "Mock AI" everywhere it appears (user-confirmed for the first deployment at getformiq.vercel.app). Local-first: projects live in the user's browser (IndexedDB); no account required; JSON backup and restore. AI calls go through server-side routes only; a deterministic mock provider exists for development and tests and is always labelled as mock; production never silently falls back to mock. The quality score is a deterministic instruction-quality assessment, never a prediction of AI performance. Target prompt formats: general, ChatGPT-ready, Claude-ready, Gemini-ready (formatting profiles only; no performance claims).
Intended live provider: Vercel AI Gateway (openai-compatible provider type); not yet configured. User-confirmed.

## Capabilities and Constraints
Navigation: Home/Workspace, My Projects, Prompt Library, Templates, Settings, Upgrade to Pro (placeholder; no payments in V1.0). Discovery depth: Quick, Balanced (default), Thorough. Every question supports choices, free text, suggested answer, "I don't know", "Skip", back navigation and editing earlier answers. Blueprint sections: overview, context, requirements, execution instructions, quality criteria, output preferences; all editable. Templates are starting-point ideas for the description, not prompts. No mandatory registration, no paid infrastructure, no payment processing in V1.0.

## Brand Commitments
Name: Formiq. Tagline: "Think clearly. Instruct intelligently." Primary input placeholder: "Describe what you want to achieve. It doesn't have to be perfect." Primary CTA: "Understand my idea".

Visual world (user-pinned, replaces the earlier teal system): Ordo's design system, "White Paper on a Butter Desk", from https://github.com/prabhu-cg/Ordo/blob/main/DESIGN.md. Work happens on white paper; the chrome (sidebar, drawers, dialog headers, page wash) is a pale butter desk; a single amber voice marks the one thing to do next. Newsreader 500 for h1/h2, DM Sans for UI, pill buttons, hairline borders, no gradients, no second accent, no solid red buttons, no amber body text, no white text on amber. Light or dark chosen by the user, no system option. Formiq keeps its own wordmark and mark (the Ordo logo is not reused).

Surfaces: the app lives under /app; a marketing website (landing at / and a /privacy page) sits at the root of the same deployment. The landing page's lead structure was chosen by the user: "The Sheet That Fills In".

Home / Workspace spec words that pin the first surface: "Prominent idea input", "Clear primary action", "Example descriptions", "Optional category shortcuts", "Recent projects", "Empty state".

## Evidence on Hand
No logo, testimonials, customer names, pricing or benchmarks exist. None may be fabricated. Upgrade to Pro describes no committed features or prices.

## Product Principles
1. Ask only what materially improves the result; never repeat or force an answer.
2. Never invent requirements; always show where information came from (stated, inferred, assumed, unknown).
3. The user stays in control: every blueprint item is editable and nothing runs automatically.
4. Honest about limits: the quality score measures instructions, not AI output; mock results are labelled.
5. Private by default: data stays local; external AI processing is disclosed plainly.

## Accessibility & Inclusion
WCAG 2.2 AA where applicable; full keyboard operation; screen-reader-friendly controls; accessible contrast in light and dark; responsive desktop, tablet and mobile with sequential (not compressed) mobile workflows.
