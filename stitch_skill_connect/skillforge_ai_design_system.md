---
name: "SkillForge AI — Neural Horizon"
description: "Dark-first, futuristic technology design system for SkillForge AI, built on deep midnight navy surfaces, electric violet and cyan accents, and geometric typography."
---

## Overview

SkillForge AI is an AI-powered student skill discovery, reciprocal learning, proof-of-work, and collaboration ecosystem built by Team Fusion Beasts. The interface feels like a flagship developer and creator platform—never a generic college portal or legacy LMS.

- **Brand Personality:** Futuristic, intelligent, high-craft, student-friendly, and technology-focused.
- **Target Audience:** Ambitious university and college students building real projects, exchanging skills, and verifying proof-of-work, alongside university program administrators.
- **Design Style:** Dark-first **Tonal Modernism** with crisp hairline borders, restrained atmospheric gradients, and high-contrast geometric typography.

## Colors

The palette is anchored in deep obsidian slate (`#0A0E16`) and elevated carbon slate (`#111622`) to eliminate harsh pure-black halation while keeping data, code, and network visuals crisp.

- **Background & Surfaces:** `background` (`#0A0E16`) forms the deepest canvas; `surface` (`#111622`) and `surface-container` (`#1A202F`) step outward in tonal elevation.
- **Brand Accents:** Cobalt Sapphire (`#2563EB` / `#3B82F6`) and Emerald Mint (`#45DFA4`) carry brand identity, network connections, and AI highlights. `primary` (`#2563EB`) pairs with `on-primary` (`#FFFFFF`), and `secondary` (`#45DFA4`) pairs with `on-secondary` (`#003825`).
- **Semantic Status:** Reserved strictly for state communication (`success`, `warning`, `error`), never used decoratively.

```yaml
colors:
  background: "#0A0E16"
  on-background: "#F8FAFC"
  surface: "#111622"
  surface-container-low: "#141926"
  surface-container: "#1A202F"
  surface-container-high: "#222A3D"
  surface-container-highest: "#2B354D"
  on-surface: "#F8FAFC"
  on-surface-variant: "#9BA7C2"
  primary: "#2563EB"
  on-primary: "#FFFFFF"
  primary-container: "#142654"
  on-primary-container: "#DBE1FF"
  electric-violet: "#3B82F6"
  secondary: "#45DFA4"
  on-secondary: "#003825"
  secondary-container: "#083326"
  on-secondary-container: "#BEFFDC"
  cyan: "#45DFA4"
  outline: "#525C75"
  outline-variant: "#273047"
  success: "#22C55E"
  on-success: "#052E16"
  warning: "#F59E0B"
  on-warning: "#451A03"
  error: "#EF4444"
  on-error: "#1C1C1C"
  error-container: "#450A0A"
  on-error-container: "#FECACA"
  inverse-surface: "#F8FAFC"
  inverse-on-surface: "#0A0E16"
```

## Typography

A dual-sans + monospace hierarchy balances futuristic display character with effortless dashboard legibility: **Space Grotesk** for display and section headings, **Inter** for UI controls, body copy, and dense data tables, and **Space Mono** for proof-of-work hashes, skill match scores, and technical metadata.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 62px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  display-md:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.8px
  display-md-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "Space Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

SkillForge AI uses a **12-column Fluid Grid** on marketing and auth pages (bounded to `1280px` max-width on desktop) and a **Persistent Sidebar + Fluid Workspace Grid** for the Student and Admin dashboards. A strict `4px` base unit (`8px` primary rhythm) keeps cards, form controls, and data tables aligned.

- **Desktop (`>= 1024px`):** 260px fixed sidebar on dashboards; 24px–32px section gutters.
- **Tablet (`768px–1023px`):** Collapsible drawer sidebar; 2-column dashboard grids.
- **Mobile (`< 768px`):** Compact top bar with slide-over navigation drawer; single-column stacked cards; `-mobile` display typography tokens.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is communicated through **Tonal Layering** and **Crisp Hairline Outlines** (`outline-variant`) rather than heavy drop shadows or excessive neon bloom.

- **Surface Tiers:** `background` (`#090D1B`) → `surface` (`#11182B`) → `surface-container` (`#171F36`) → `surface-container-high` (`#1E2844`).
- **Translucent Sticky Chrome:** Navigation bars use `surface` with subtle translucency and a 1px `outline-variant` bottom border.
- **Active Selection:** Selected cards and active navigation items use a 1px `electric-violet` or `cyan` border highlight with a soft, restrained tinted surface (`primary-container` or `secondary-container`), never an overpowering glow.

## Shapes

A crisp, modern geometric radius scale gives the interface a precision-engineered feel.

- **Buttons & Inputs:** `rounded-md` (`10px`) for primary controls, `rounded-full` for skill tags and status pills.
- **Cards & Panels:** `rounded-lg` (`16px`) for dashboard widgets and feature cards, `rounded-xl` (`24px`) for hero showcases and auth containers.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is purposeful, crisp, and `prefers-reduced-motion`-friendly. Only `transform`, `opacity`, and `color` are animated.

- **Hover Lift:** Cards lift `-2px` on hover with a `150ms` ease-out border transition.
- **Hero Network & Counters:** Subtle ambient node drift and smooth entrance reveals (`320ms` decelerating curve) that pause automatically when reduced motion is preferred.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  card-lift:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 300ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Encouraging, clear, and technical without academic stiffness. Write like a sharp product team speaking to builders ("Start Building", "Verify Proof of Work", "Request Skill Exchange").
- **Capitalisation:** Sentence case for headings, labels, and navigation; Title Case only for proper product modules (`SkillForge AI`, `TeamForge`, `Proof-of-Work Ledger`).
- **Action Labels:** Always verb-first (`Create Event`, `Publish Project`, `Export Participant CSV`), never generic (`Submit`, `OK`).
- **Data Realism:** Clearly label sample metrics on the public landing page as demonstration data; use realistic student names, university departments, and project titles across dashboards.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
