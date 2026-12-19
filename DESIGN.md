---
name: Formiq
description: White paper on a butter desk. A worksheet that fills in as you answer, every line marked You said, Inferred or Assumed.
colors:
  paper: "#ffffff"
  desk: "#fcfaf3"
  sand: "#f8f4e4"
  ink: "#4d4a4d"
  charcoal: "#353335"
  muted-ink: "#6b6b6b"
  hairline: "#ece5cc"
  hairline-strong: "#dccfa6"
  field-edge: "#8a7f6e"
  amber: "#e8b923"
  ochre: "#826400"
  logo-amber: "#D4A615"
  amber-wash: "#faf4df"
  success: "#146c43"
  success-wash: "#e8f3ec"
  info: "#1f5f9e"
  info-wash: "#e8f0f8"
  warning: "#8a5a00"
  warning-wash: "#fbf1da"
  destructive: "#b3261e"
  destructive-wash: "#fbeceb"
  dark-paper: "#1c1b19"
  dark-desk: "#181716"
  dark-page: "#141312"
  dark-ink: "#e6e2da"
  dark-charcoal: "#faf8f2"
  dark-ochre: "#f0c94a"
typography:
  display:
    fontFamily: "Newsreader, Iowan Old Style, Georgia, serif"
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Newsreader, Iowan Old Style, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.37
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  caption:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.38
  label:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  card: "20px"
  pill: "9999px"
spacing:
  header: "56px"
  marketing-header: "64px"
  sidebar: "240px"
  rail: "68px"
  measure: "68ch"
components:
  button-primary:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 16px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 16px"
  button-destructive:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.destructive}"
    rounded: "{rounded.pill}"
    height: "40px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "8px 12px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "24px"
  provenance-confirmed:
    backgroundColor: "{colors.success-wash}"
    textColor: "{colors.success}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 6px"
  provenance-inferred:
    backgroundColor: "{colors.info-wash}"
    textColor: "{colors.info}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 6px"
  provenance-assumed:
    backgroundColor: "{colors.warning-wash}"
    textColor: "{colors.warning}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 6px"
  nav-item-current:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.pill}"
    height: "36px"
---

# Design System: Formiq

## Overview

**Creative North Star: "White Paper on a Butter Desk"**

Work happens on white paper; everything around the work is a pale butter desk. The sidebar, dialog footers, page wash and site footer are desk (#fcfaf3); the sheets you read and write on (cards, inputs, popovers, the blueprint) are paper (#ffffff) with warm hairlines. One amber voice marks the single thing to do next. The system is adopted whole from Ordo's design system and carries no second accent, no gradients and no decorative shadow.

Density is calm and ruled, like a form. Pages are stacks of ledger rows divided by hairlines rather than grids of equal cards. Type is a quiet serif for the few headings and a compact sans for everything you operate. Formiq's own contribution on top of the pinned world is the Provenance Marker: every line of a blueprint is marked You said, Inferred or Assumed, drawn with the status tones.

The marketing site (Persuade) and the app (Operate) share these tokens exactly. The site differs only in scale: Newsreader headlines run far larger than the app's fixed ramp, and one white sheet with the page's only soft shadow fills in line by line in the hero.

**Key Characteristics:**
- Paper on desk: white work surfaces, butter chrome, warm hairlines (#ece5cc).
- One amber pill per view; charcoal text on it, never white; amber is a fill, never small text.
- Newsreader 500 for h1/h2 only; DM Sans for all UI.
- Flat at rest; shadow only for what leaves the page plane (menus, dialogs, the marketing sheet).
- Provenance (You said / Inferred / Assumed) is the signature and the only place status colors carry meaning in the main flow.
- Light or dark by user choice; no system option.

## Colors

A warm paper-and-butter neutral field with one amber accent and a ochre text twin, plus four status tones used for meaning only.

### Primary
- **Signal Amber** (#e8b923): the only filled action color: primary pill buttons, the brand mark square, focus-adjacent selection borders (selected option border). Text on it is Charcoal. Same value in dark.
- **Ochre Ink** (#826400): accent text and links, the focus ring, checked-control fills, input caret. Amber is never used for small text; ochre is. Dark theme uses Lamplight Ochre (#f0c94a).
- **Amber Wash** (#faf4df): selected row, current nav item, text selection, selected option ground. Dark: #2a2410.

### Neutral
- **White Paper** (#ffffff): background, cards, popovers, inputs. Dark: Night Paper (#1c1b19) for cards and popovers, page #141312.
- **Butter Desk** (#fcfaf3): body background, sidebar, site footer, dialog footers. Dark: #181716.
- **Sand** (#f8f4e4): hover, disabled, skeleton and muted grounds. Dark: #262420.
- **Body Ink** (#4d4a4d): default body text. Dark: #e6e2da.
- **Charcoal** (#353335): headings, labels, text on amber. Dark: #faf8f2.
- **Quiet Gray** (#6b6b6b): secondary and caption text. Dark: #a8a399.
- **Hairline** (#ece5cc): every divider and card edge. **Strong Hairline** (#dccfa6): outline buttons, menus, dialogs. **Field Edge** (#8a7f6e): input outlines, kept at 3:1.

### Status (each with a soft ground)
- **Success** (#146c43 on #e8f3ec), **Info** (#1f5f9e on #e8f0f8), **Warning** (#8a5a00 on #fbf1da), **Destructive** (#b3261e on #fbeceb). Dark values are lighter tints on deep grounds (see sidecar).
- Provenance maps onto them: You said = Success, Inferred = Info, Assumed = Warning.

### Named Rules
**The One Voice Rule.** Amber fills exactly one action per view. A second amber fill is a defect.
**The Ochre Text Rule.** Amber never carries text; text that needs the accent is Ochre (#826400), and text on amber is Charcoal.
**The Meaning-Only Rule.** Status tones appear for provenance, state and validation, never as decoration.

**The Alternating Sheets Rule.** Marketing sections alternate desk cream (bg-surface) and white paper (bg-background): hero cream, then white, cream, white, cream, white, cream, white (closing CTA), then a cream footer whose closing line "Formiq V1.0. No accounts, no analytics, no ads." is centred. Inside a cream section cards and example sheets are white (bg-card); inside a white section they are cream (bg-surface). The sticky header is white. Insert or remove a section only in a way that keeps the alternation.

**The Marketing Motion Extension Rule.** The user explicitly asked for animation on the marketing site and its navbar anchor links, so marketing deliberately goes beyond Ordo's feedback-only motion. This is a scoped, declared extension; the app stays feedback only (140-220ms). All marketing motion uses `--ease-out`, animates only opacity and 14-16px of vertical travel, and is additive: content is visible without it.
- **Hero entrance** (`.hero-in`): h1, lede and form ease up 14px and fade in over 420ms, staggered 110ms; the hero sheet rows still settle one by one (220ms, 150ms stagger).
- **Scroll reveal** (`<Reveal>`): blocks that start below the fold are hidden, then ease in once (opacity plus 16px, 420ms, optional stagger). Visible by default: no-JS, already-on-screen blocks and reduced motion are never hidden (`data-reveal`, overridden by a reduced-motion rule).
- **In-page links:** html `scroll-behavior: smooth`; `<AnchorBehavior>` handles same-page hash clicks (smooth scrollIntoView, header-aware via scroll-mt-20, history.pushState) and flashes the landed heading with a 1.4s amber underline (`.anchor-flash`) that fades out.
- **Scroll-spy:** the How it works and FAQ header links take an Amber Wash pill and `aria-current="location"` for the section being read; Privacy takes `aria-current="page"` on /privacy.
- **FAQ:** answers glide open and closed via a `::details-content` block-size transition (`interpolate-size: allow-keywords`), as progressive enhancement.
- **Reduced motion:** scroll-behavior auto, reveals and flash disabled.

## Typography

**Display Font:** Newsreader 500 (with Iowan Old Style, Georgia, serif)
**Body Font:** DM Sans (with ui-sans-serif, system-ui)
**Mono:** system monospace, used only for the prompt text itself (13px / 1.65).

**Character:** An editorial serif speaks the few headings and the idea sheet; a plain humanist sans does the operating. Bold resolves to 600; there is no heavier voice.

### Hierarchy
- **Display** (Newsreader 500, 36/41.6px, -0.02em): app page headlines. Enforced by one unlayered rule on h1, h2 and `.font-display`.
- **Marketing display** (Newsreader 500, -0.02em): the declared marketing extension of the fixed ramp, stepped by breakpoint rather than fluid: 44/47.5px (text-4xl, base), 56/58.8px (text-5xl, from sm), 76/77.5px (text-6xl, from lg). The landing h1 uses 44, 56, 76; section h2s run 28-36-44 or 36-44-56 across the same breakpoints.
- **Headline** (Newsreader 500, 28/35px, -0.02em): section and stage headings, idea and question text on sheets (24px/leading-snug in examples).
- **Title** (DM Sans 600, 15/20.6px; h3 and h4 at 600): card and row titles.
- **Body** (DM Sans 400, 14/20px; 15/20.6px for reading copy and marketing body): UI and prose. Reading measure 68ch.
- **Caption** (DM Sans 13/18px, Quiet Gray): helper text, figcaptions.
- **Label** (DM Sans 12/16px, 700 on provenance badges): badges, legends, overlines of data (not decorative eyebrows).

### Named Rules
**The Fixed Ramp Rule.** The scale is fixed (12, 13, 14, 15, 19, 23, 28, 36px) with marketing-only steps at 44, 56 and 76px switched at sm and lg. There is no clamp() or fluid type anywhere.
**The Two-Voice Rule.** Serif for headings and the user's idea; sans for everything else. Never serif on buttons or controls.

## Layout

A single-column working surface in a desk frame. App shell: the `<main>` area is white paper (bg-background) while the 240px sidebar, top bar and bottom tabs are desk. The sidebar collapses to a 68px icon rail below the lg breakpoint and to bottom tabs on mobile, a 56px header, content on paper cards over the desk wash. Marketing: a sticky 64px header (`sticky top-0 z-30`, white paper with a hairline; anchored sections use scroll-mt-20, privacy headings scroll-mt-24; sticky sidebars that must clear it, the privacy "On this page" rail and the "Everything stays in your hands" heading, sit at top-24), content wrapped to a centered container, hero as a grid of a 34rem text column plus a 1fr column in which the tilted sheet fills about 560px, then ruled sections alternating cream and white (see The Alternating Sheets Rule). A visible "Mock AI" disclosure line sits under the hero action. "Private by default" is a lead sentence plus a ruled definition list with no icons; the privacy page adds a sticky "On this page" rail.

Rhythm is hairline-ruled rows (`ledger`: 1px top border between children) with 12px row padding, cards padded 20-32px, and gaps in a 4/8 base. Reading text is capped at 68ch. Sticky action bars reserve scroll padding (9.5rem mobile, 6rem from md) so focus is never covered.

Breakpoints: sm 640px, md 768px, lg 1024px, xl 1280px (marketing display steps switch at sm and lg). Tap targets are at least 36px (40px default button; 44px option rows).

## Elevation & Depth

Tonal layering, not shadow. Depth is paper over desk with a 1px hairline. Shadow belongs only to what leaves the page plane.

### Shadow Vocabulary
- **Overlay** (`0 14px 36px -10px rgb(53 51 53 / 0.24), 0 2px 6px rgb(53 51 53 / 0.08)`): menus, popovers, dialogs, toasts.
- **Sheet** (`0 36px 70px -28px rgb(77 74 77 / 0.38), 0 2px 8px rgb(77 74 77 / 0.08)`): the marketing hero sheet only, as the world's device-mockup exception.

### Named Rules
**The Flat-On-The-Page Rule.** Anything resting in the page plane has a hairline and no shadow. Hover and active are tints (foreground at 5% and 9%), not lifts.

## Shapes

Soft and pill-shaped: buttons, nav items, badges and tabs are full pills; inputs are 8px (a 6px-8px band for small controls); menus and submenus 12px (strong hairline, overlay shadow); cards, dialogs, drawers and sheets 20px. Borders are 1px warm hairlines; strong hairline for controls that must read as controls. Icons are Lucide at 16px (14px in small buttons) with a 2px stroke, 2.6 inside badges.

## Components

### Buttons
- **Shape:** full pill (9999px); 40px high default, 36px sm, 48px lg, 28px xs; icon variants are square sizes.
- **Primary:** Signal Amber with Charcoal 600-weight text, 16px side padding. Hover mixes 8% charcoal into the amber. One per view.
- **Outline / Secondary / Ghost:** paper with strong hairline; sand fill; text-only with sand hover. Destructive is an outline with red text and a 45% red border, never a solid red block. Link variant is Ochre with underline on hover.
- **States:** 140ms exponential ease-out on color and transform; pressed scales to 0.98; disabled at 50% opacity.

### Inputs / Fields
- **Style:** paper ground, 1px Field Edge outline, 8px radius, 40px high; textarea minimum 176px with 14-16px padding. Caret is Ochre.
- **Focus:** the global ring (below). **Error:** destructive border. **Disabled:** sand ground, 50% opacity.

### Cards / Containers
- **Corner Style:** 20px; paper ground; 1px hairline; no shadow. Dialogs use the strong hairline, overlay shadow, and a desk-tinted footer strip.
- **Internal Padding:** 20px, 24px from sm, 32px for the hero sheet.

### Navigation
The app sidebar sits on desk; the sticky marketing header sits on white paper. Items are 36px pills in Body Ink at 600 weight; the current item takes Amber Wash; hover is a 5% charcoal tint. Mobile uses bottom tabs with a 48x24px pill behind the active icon.

### Provenance Marker (signature)
A 20px pill with an icon and a label: You said (check, Success on its wash), Inferred (dashed circle, Info), Assumed (help circle, Warning); Unknown is a muted minus. Always icon plus word, never color alone. Appears on every blueprint line and on the marketing sheet. Mock AI results carry a separate warning-tone chip labelled "Mock AI". A tally ("3 you said · 2 inferred · 1 assumed") and a legend reuse it, and an Open question uses a dashed outlined pill.

### Pro marker and gate (V1.1)
A small outlined pill with a lock and the word "Pro" (`ProBadge`, 20px tall, `bg-primary-soft`, `border-border-strong`, text in `foreground`). It marks a locked control in place and never replaces it, so the control can still be read and explained. `ProGate` is the full-width version: a dashed-border note saying what the feature is and linking to the Plans page. Locked choices explain themselves in a toast with a "See plans" action instead of failing silently. Pro is never signalled by colour alone and nothing about it is amber, because amber is reserved for the single action on a surface.

### Review tools and panels (V1.1)
Blueprint review tools (completeness, conflicts, items to review, comparison, templates), the variations comparison and the version list are quiet ledger panels: rounded-2xl card, hairline header with a segmented tab switch, rows separated by `ledger` rules, no nested cards. Severity uses icon plus words ("Fix this", "Worth fixing", "Note") with the existing status colours. Per-item advanced controls (priority, group, depends on) open inline below the item on a `bg-surface` tray, so the list never reflows into a modal. The two quality layers are separated by a rule and each starts with a small uppercase label ("Layer 1 · Rule-based", "Layer 2 · AI-assisted"); their scores are never combined.

### Wordmark
The user-supplied Formiq logo: an "F" built from two swooshes (111x128, shown 24px high), inlined from `public/formiq-logo.svg`. The dark swoosh takes the theme foreground so it stays visible in dark mode; the amber swoosh is a fixed brand asset (#D4A615), intentionally not the #e8b923 UI action amber and never reused for UI fills. Beside it, "Formiq" in Newsreader at 20px. Formiq's own mark, not Ordo's.

Icons derive from the logo: `icon.svg` (dark swoosh switches to #faf8f2 under prefers-color-scheme: dark), `favicon.ico` (32px), `apple-icon.png` (180px on the desk colour) and `opengraph-image.png` (1200x630: logo, Newsreader "Formiq" and the tagline on the desk colour).

## Do's and Don'ts

### Do:
- **Do** put work on paper (#ffffff, 20px radius, hairline) and chrome on desk (#fcfaf3).
- **Do** use one amber pill (#e8b923, charcoal text) for the next action per view.
- **Do** use Ochre (#826400) for accent text, links and the focus ring.
- **Do** mark every inferred or defaulted line with a Provenance Marker; keep icon plus text.
- **Do** keep focus visible: 2px solid ring color, 2px offset, full strength (>=3:1 on paper and desk).
- **Do** keep app motion to feedback: 140ms menus, 180ms dialogs, 220ms drawers and the ledger-in row, all on `cubic-bezier(0.16, 1, 0.3, 1)`; reduced motion collapses all durations to near zero.
- **Do** confine larger motion to the marketing site (see The Marketing Motion Extension Rule), keep content visible by default, and let reduced motion switch it off.
- **Do** alternate marketing sections cream and white, and flip card ground against the section (white cards on cream, cream cards on white).
- **Do** caption every illustrative mockup "Example".

### Don't:
- **Don't** use gradients, a second accent, or solid red buttons.
- **Don't** put white text on amber, or amber as small text.
- **Don't** use the logo's amber (#D4A615) as a UI fill or text color.
- **Don't** add shadow to anything resting on the page plane.
- **Don't** set UI controls in Newsreader or use weights above 600.
- **Don't** invent testimonials, stats, prices or logos; none exist.
- **Don't** offer a system theme option; light or dark is the user's choice.

## Known Deviations and Drift

- **Focus ring is stronger than Ordo's.** Ordo specifies 3px at 40% opacity; Formiq ships a 2px full-strength ochre outline with 2px offset to keep 3:1 contrast. Deliberate.
- The sheet's `lg:rotate-[1.6deg]` tilt is a marketing-only device, not a component rule. No other drift found: Badge ring, dialog duration (now 180ms), submenu radius and tab shadow were corrected in the build.
