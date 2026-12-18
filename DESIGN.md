---
name: Formiq
description: A worksheet that fills in as you answer; every line declares whether you said it, we inferred it, or we assumed it.
colors:
  canvas: "oklch(0.988 0.003 225)"
  ink: "oklch(0.21 0.018 235)"
  surface: "oklch(1 0 0)"
  panel: "oklch(0.964 0.006 225)"
  panel-ink: "oklch(0.3 0.02 235)"
  muted-ink: "oklch(0.46 0.018 235)"
  hairline: "oklch(0.905 0.007 225)"
  control-edge: "oklch(0.66 0.012 230)"
  primary: "oklch(0.45 0.085 192)"
  primary-ink: "oklch(0.99 0.005 190)"
  selected-tint: "oklch(0.94 0.03 192)"
  selected-ink: "oklch(0.32 0.07 195)"
  focus-ring: "oklch(0.55 0.11 195)"
  destructive: "oklch(0.5 0.19 27)"
  destructive-ink: "oklch(0.99 0.004 27)"
  ok: "oklch(0.45 0.1 155)"
  ok-bg: "oklch(0.955 0.04 155)"
  warn: "oklch(0.47 0.1 70)"
  warn-bg: "oklch(0.96 0.05 85)"
  info: "oklch(0.45 0.07 255)"
  info-bg: "oklch(0.955 0.02 255)"
  src-confirmed: "oklch(0.4 0.085 192)"
  src-confirmed-bg: "oklch(0.945 0.03 192)"
  src-inferred: "oklch(0.43 0.045 255)"
  src-inferred-bg: "oklch(0.95 0.015 255)"
  src-assumed: "oklch(0.45 0.1 70)"
  src-assumed-bg: "oklch(0.955 0.05 85)"
  dark-canvas: "oklch(0.175 0.012 235)"
  dark-surface: "oklch(0.215 0.013 235)"
  dark-panel: "oklch(0.205 0.012 235)"
  dark-ink: "oklch(0.95 0.006 225)"
  dark-primary: "oklch(0.8 0.1 190)"
typography:
  display:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.012em"
  headline:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.4375rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.012em"
  title:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
  ui:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
  marker:
    fontFamily: "Manrope, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1
  prompt:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.65
rounded:
  sm: "4px"
  md: "6px"
  lg: "7px"
  xl: "10px"
spacing:
  rail: "68px"
  sidebar: "240px"
  content-max: "736px"
  measure: "68ch"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.lg}"
    height: "36px"
    padding: "0 16px"
  button-outline:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "0 10px"
  button-ghost:
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "32px"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "4px 10px"
  provenance-confirmed:
    backgroundColor: "{colors.src-confirmed-bg}"
    textColor: "{colors.src-confirmed}"
    rounded: "{rounded.sm}"
    height: "20px"
    padding: "0 6px"
  provenance-inferred:
    backgroundColor: "{colors.src-inferred-bg}"
    textColor: "{colors.src-inferred}"
    rounded: "{rounded.sm}"
    height: "20px"
    padding: "0 6px"
  provenance-assumed:
    backgroundColor: "{colors.src-assumed-bg}"
    textColor: "{colors.src-assumed}"
    rounded: "{rounded.sm}"
    height: "20px"
    padding: "0 6px"
  nav-item:
    textColor: "{colors.panel-ink}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 10px"
  nav-item-active:
    backgroundColor: "{colors.selected-tint}"
    textColor: "{colors.selected-ink}"
  sidebar:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.panel-ink}"
    width: "240px"
---

# Design System: Formiq

## Overview

**Creative North Star: "The Annotated Worksheet"**

Formiq is a worksheet that fills in as the person answers, not a chat. One question sits beside a live ledger of what the system understood, and every ledger line carries its provenance. The visual system exists to make that separation legible: a quiet cool-slate field, hairline rules in place of boxes, and one deep teal that is spent only where the person acts or has spoken.

Density is calm and professional. Surfaces are flat, radius is small, text is mostly 13 to 15px Manrope. The interface never decorates; the only colour that carries meaning beyond the primary action is the three-part provenance vocabulary (teal, slate-blue, amber), which is the product's signature. Light and dark are both first-class: dark is ink slate with the same teal lifted for contrast.

**Key Characteristics:**
- Cool slate-tinted canvas (hue 225-235), never cream; one teal accent (hue 192).
- Ledger rows divided by 1px hairlines, not cards.
- Small 7px radius, hairline borders, shadows reserved for floating layers.
- Provenance markers (You said / Inferred / Assumed) as a fixed visual vocabulary.
- Fixed rem type scale, no fluid sizing; mono only for prompt text.

## Colors

A restrained slate palette with a single deep teal, plus three provenance hues and the usual semantic set. All values are OKLCH; the frontmatter is normative.

### Primary
- **Deep Teal** (`primary`): the primary action button, focus ring base, caret, link text, the Upgrade icon. Dark theme lifts it to `dark-primary`. Its rarity is the point; it is also the "you said it" hue.
- **Teal Wash** (`selected-tint`, text `selected-ink`): selected and active state: current nav item, selected rows, hover tint on accent surfaces.

### Neutral
- **Slate Paper** (`canvas`): the app background. **Raised White** (`surface`): cards, popovers, the pressed segment. **Panel Slate** (`panel`): sidebar, bottom tab bar, toolbars, wells; the second neutral layer.
- **Ink** (`ink`) for text, **Muted Ink** (`muted-ink`, 6.9:1 on canvas) for secondary text and metadata.
- **Hairline** (`hairline`) for decorative rules and ledger dividers; **Control Edge** (`control-edge`, at least 3:1) for input and control boundaries only.

### Provenance (signature)
- **You said** (`src-confirmed` on `src-confirmed-bg`): teal. Stated or confirmed by the person.
- **Inferred** (`src-inferred` on `src-inferred-bg`): slate-blue. Read between the lines; please check.
- **Assumed** (`src-assumed` on `src-assumed-bg`): amber. A default we chose; please check.
- Unknown uses muted text on `muted`.

### Semantic
- `ok`/`ok-bg`, `warn`/`warn-bg`, `info`/`info-bg`, `destructive` (paired with `destructive-ink` for solid destructive buttons). Used for status and validation only, never decoration.

### Named Rules
**The One Teal Rule.** Teal marks the primary action, the current selection, and "you said it". It is not a fill for decorative surfaces or a section tint.
**The Provenance Is Not Status Rule.** The three source hues describe where information came from. Do not reuse them to mean success, warning or error; use the semantic set.
**The Contrast Floor Rule.** Text tokens are tuned for AA or better on their paired background; control boundaries use `control-edge`, not `hairline`.

## Typography

**Display / Body Font:** Manrope (with Inter, then system sans, via next/font)
**Prompt Font:** system monospace, used only for the generated prompt text.

**Character:** Geometric, friendly, and steady. A single family does all the work; hierarchy comes from size and weight (700 headings, 600 labels, 400 to 500 body), not from a second face.

### Hierarchy
- **Display** (700, 2.125rem / 34px, 1.15): the Workspace question heading and page titles.
- **Headline** (700, 1.4375rem / 23px): stage and section headings.
- **Title** (700, 1.1875rem / 19px; 1.0625rem for dense titles): card and ledger group titles.
- **Body** (400, 0.9375rem / 15px, 1.55): running text; composer text is 1rem. Keep line length within 68ch.
- **UI** (500 to 600, 0.8125rem / 13px): the dominant size: buttons, nav, rows, inputs on desktop.
- **Label** (600, 0.75rem / 12px): metadata, hints, counts.
- **Marker** (700, 0.75rem / 12px): provenance badges and bottom-tab labels.
- **Prompt** (mono, 0.8125rem, 1.65): the prompt body only, tab-size 2.

### Named Rules
**The Fixed Scale Rule.** Sizes are fixed rem steps (ratio about 1.2); a product UI does not use fluid type.
**The Mono Is For Prompts Rule.** Monospace appears only on prompt text; never as a stylistic accent on labels or numbers (use tabular numerals for figures).

## Layout

Single content column of max 736px (46rem) beside persistent navigation, with line length capped at 68ch. From xl (80rem) a 320px right rail holds recent projects. Spacing follows Tailwind's 4px grid; rows are padded in 12 to 20px steps and separated by hairlines rather than gaps between boxes.

Breakpoints: sm 40rem, md 48rem, lg 64rem, xl 80rem. Below md, a sticky 48px top bar plus a fixed bottom tab bar with five items (grid of five, min 56px tall) replace the sidebar. From md the sidebar is a 68px icon rail (labels move to screen-reader text and tooltips). From lg it widens to 240px with labels, an Upgrade to Pro link and the local-storage status pinned at the bottom. Main content reserves space for each navigation form and adds bottom padding on mobile.

### Named Rules
**The Ledger Rule.** Lists of facts, projects, prompts and questions are rows divided by a 1px hairline (`.ledger`), not stacks of bordered cards. Reach for a container only when a region genuinely floats or is editable as a unit.

## Elevation & Depth

Flat by default. Depth comes from tonal layering (canvas, panel, raised white) and 1px hairlines, not shadows. Shadows exist for layers that float above the page.

### Shadow Vocabulary
- **Small** (`box-shadow: 0 1px 2px oklch(0.25 0.02 235 / 0.06)`): the pressed segment in a segmented control.
- **Medium** (`0 4px 14px -4px oklch(0.25 0.02 235 / 0.14), 0 1px 3px oklch(0.25 0.02 235 / 0.06)`): select menus and popovers.
- **Large** (`0 18px 40px -12px oklch(0.25 0.02 235 / 0.28), 0 2px 6px oklch(0.25 0.02 235 / 0.08)`): dropdown and dialog layers.
- Dark theme swaps these for pure black shadows at higher opacity.

### Named Rules
**The Flat Page Rule.** Nothing that sits in the page flow carries a shadow. If it floats, it may.

## Shapes

Small, consistent corners: 7px (`lg`) is the base for buttons, inputs, selects and containers; 6px (`md`) for nav items and segmented options; 4px (`sm`) for provenance badges and small chips; 10px (`xl`) is the ceiling for larger panels. Pill shapes appear only for the active bottom-tab indicator. Borders are 1px hairlines; control boundaries use the darker control edge.

## Components

### Buttons
- **Shape:** 7px radius, 32px tall by default, 36px for the primary page action, 28px small.
- **Primary:** Deep Teal fill with near-white text; hover dims to 80%. One per view.
- **Destructive:** solid `destructive` fill with `destructive-ink` text.
- **Outline / Secondary / Ghost:** outline uses a hairline on canvas; secondary a slate fill; ghost shows a muted wash on hover only.
- **Focus / Press:** 3px ring (`--ring` at 45 to 50%) plus a 2px outline on focus-visible; a 1px downward nudge on press; disabled at 50% opacity.

### Inputs / Fields
- **Style:** 1px `control-edge` border, transparent background, 7px radius, 32px tall (the idea textarea is min 176px with 1rem text).
- **Focus:** border shifts to ring colour with a 3px translucent ring. **Error:** destructive border and ring, message in destructive text with role alert.

### Navigation
- **Sidebar / rail:** Panel Slate with a right hairline. Items are 36px, 6px radius, 13px 600 text; active is Teal Wash with `aria-current="page"`. Hover is a 5% foreground wash.
- **Mobile:** fixed bottom bar on Panel Slate with a top hairline; icon over 12px label, active indicated by a Teal Wash pill behind the icon.

### Provenance Marker (signature component)
A 20px-tall badge, 4px radius, 12px bold text, a 12px stroked icon (2.6 stroke) and a label. You said: check on teal wash. Inferred: dashed circle on slate-blue wash. Assumed: question circle on amber wash. Unknown: minus on muted. The icon and the word always travel together, so meaning never rests on colour alone; icon-only use keeps the word as screen-reader text. A legend lists the three markers wherever a ledger appears, and a plain-word Tally ("N you said · N inferred · N assumed", 13px semibold, tabular) summarises the picture. Confidence bars were removed from Understand and Discovery; do not reintroduce them.

### Ledger Row
A list item in a `.ledger` list; new rows enter once with `animate-ledger-in` (200ms, cubic-bezier(0.22, 1, 0.36, 1)), disabled under reduced motion. label and value on the row, provenance badge at the end, a 1px hairline between rows, no background and no radius. Blueprint sections are collapsible and keep the ledger inside a hairline-topped body.

### Segmented Control
Muted 7px track with 2px inset; options 28px tall, 6px radius; the selected option rises to Raised White with Small shadow. Exposed as pressed-state buttons in a labelled group.

### Side Panel
The Discovery rail is a bordered `panel` surface (7px radius, 16 to 20px padding, 24rem wide) holding labelled provenance rows. The Quality panel leads with a verdict sentence and "How to improve it", with the scored dimensions behind a disclosure. "How Formiq works" is a compact panel in the xl right rail.

### Prompt Text
Monospace 13px at 1.65 line height on a quiet surface; the one place type leaves Manrope.

## Do's and Don'ts

### Do:
- **Do** attach a provenance marker (You said, Inferred or Assumed) to every system-held fact shown to the person.
- **Do** separate lists with 1px hairline rules (`.ledger`) instead of boxing each row.
- **Do** keep the primary action to one Deep Teal button per view.
- **Do** use 7px radius for controls and containers, 4px for badges.
- **Do** reserve shadows for floating layers (menus, popovers, dialogs) and the pressed segment.
- **Do** use fixed rem sizes from the scale; keep body at 15px and UI at 13px.
- **Do** keep motion to short ease-out entrances (200ms) and honour reduced motion.
- **Do** keep motion to short ease-out entrances (200ms) and honour reduced motion.
- **Do** keep layout adaptive: rail at md, sidebar at lg, bottom tab bar below md, right rail at xl.
- **Do** keep the dark theme as ink slate with a lifted teal, and verify AA contrast in both.
- **Do** resolve actions inline (expand, edit in place, toast) before reaching for a dialog.

### Don't:
- **Don't** use gradients, gradient text, or glow effects anywhere.
- **Don't** add kickers or eyebrow labels above headings.
- **Don't** use coloured side-stripe borders on cards, rows or callouts.
- **Don't** build grids of identical icon-and-title cards; templates and examples are plain rows.
- **Don't** use modals where an inline expansion, popover or page section works.
- **Don't** use chat bubbles, sparkle icons or other generic AI styling.
- **Don't** colour decoratively with teal, or reuse provenance hues as success/warning/error.
- **Don't** use monospace outside prompt text, and don't add a second typeface.
- **Don't** raise corner radius above 10px or use pill-shaped cards.
