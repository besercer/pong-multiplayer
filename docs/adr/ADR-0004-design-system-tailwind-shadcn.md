# ADR-0004: Design System — Tailwind CSS + shadcn/ui + OKLCH Custom Tokens

**Status:** Accepted
**Date:** 2026-02-25
**Deciders:** Software Architect, Frontend Designer
**Scope:** Epic #3 (Design System), Stories #22-#28

## Context

The game needs a distinctive visual identity — not a generic SaaS look. Requirements:
- Dark mode as primary theme (gaming context)
- Neon/accent glow effects for game feel
- Consistent design tokens across all components
- Accessible (WCAG AA), responsive, performant
- Fast to build — solo developer, no dedicated design team

## Decision

**Use Tailwind CSS v4 with CSS custom properties for design tokens, shadcn/ui for complex components, and OKLCH color space for perceptually uniform colors.**

### Token Architecture (3 Layers)
```
Layer 1: Primitives (raw values)
  CSS: --color-cyan-500, --spacing-4, --radius-md
  → Defined in globals.css as CSS custom properties

Layer 2: Semantics (meaning)
  CSS: --bg-primary, --text-primary, --accent-primary
  → Map to primitives, switch per theme (dark/light)

Layer 3: Components (specific)
  CSS: --button-bg, --card-border, --game-ball
  → Map to semantics, allow component-level overrides
```

### Color System (OKLCH)
- All colors defined in OKLCH (`oklch(L C H)`) for perceptual uniformity
- Hex fallbacks via `@supports` for older browsers
- Dark mode: separate designed palette (not mechanical inversion)
- Game-specific tokens: `--game-bg`, `--game-ball`, `--game-paddle`, `--game-score`

### Tailwind Integration
```
tailwind.config.ts:
  - Colors reference CSS custom properties: color-bg-primary → var(--bg-primary)
  - Spacing uses default Tailwind scale (4px base)
  - Custom additions: glow shadows, game-specific utilities
  - darkMode: 'class' (toggle via class on <html>)
```

### shadcn/ui Components
Used for complex, accessible components:
- Dialog (modals, room creation)
- Dropdown (settings, user menu)
- Toast (notifications, errors)
- Form components (Input, Label, Select)

Custom-built from scratch:
- Game Canvas (HTML5 Canvas, no library)
- Lobby room cards (game-specific design)
- Score display (custom typography)
- Chat panel (simple, game-specific)

### Font Strategy
- **Primary:** Geist Sans (variable font via `next/font`)
- **Mono:** Geist Mono (scores, counters, code)
- Loading: `display: swap`, preload main weights
- Fluid sizing: `clamp()` for responsive typography

## Alternatives Considered

### CSS Modules + Custom Design System
- **Pros:** Zero runtime, full control, no Tailwind learning curve
- **Cons:** More boilerplate, manual responsive utilities, no pre-built component library. Slower to build for solo developer
- **Rejected:** Tailwind utility-first is faster for rapid development

### Chakra UI
- **Pros:** Built-in design tokens, accessible, themeable
- **Cons:** Heavier runtime (~30kB), opinionated styles harder to customize for gaming aesthetic. Emotion CSS-in-JS adds overhead
- **Rejected:** Too opinionated, harder to achieve custom gaming look

### Styled Components / Emotion
- **Pros:** Dynamic styles, co-located, familiar API
- **Cons:** Runtime CSS-in-JS overhead, not compatible with React Server Components. Bundle size impact
- **Rejected:** Server Components incompatibility, performance overhead

### Radix UI + Custom Styling (no shadcn)
- **Pros:** Unstyled primitives, maximum control
- **Cons:** Must build all styling from scratch. shadcn/ui already wraps Radix with Tailwind styling
- **Rejected:** shadcn/ui is Radix + Tailwind + good defaults — exactly what we need

## Consequences

### Positive
- Design tokens as CSS custom properties — framework-agnostic, zero runtime
- OKLCH ensures perceptually uniform color scales (dark mode looks intentional)
- shadcn/ui components are copy-pasted, not npm dependencies — full control
- Tailwind JIT: only ships CSS that's actually used — minimal bundle
- Dark mode toggle is CSS-only (class swap), no JS re-render

### Negative
- OKLCH browser support: needs fallbacks for Safari < 15.4 (minimal impact, ~1% users)
- Three-layer token system adds initial setup complexity
- shadcn/ui components need Tailwind config alignment with custom tokens
- Geist font: variable font file is ~100kB (mitigated by `next/font` optimization)

### Design Rules (Enforced)
- No hardcoded color/spacing values in components — always tokens
- No `transition: all` — list properties explicitly
- `prefers-reduced-motion` respected on all animations
- Dark backgrounds: gray-950 (not pure black)
- Light text: gray-50 (not pure white)
- Contrast: WCAG AA minimum (4.5:1 normal text, 3:1 UI components)
