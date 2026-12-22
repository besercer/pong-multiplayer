# ADR-0008: Dark-Mode-Only Design (No Light Mode)

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 11)
**Deciders:** Project Lead, Frontend Designer
**Scope:** Epic #64 (Neon Arcade Redesign)

## Context

During the Sprint 11 redesign, we established a new visual identity ("Neon Arcade"). The design uses a neon cyan + hot pink color palette on dark surfaces, inspired by arcade aesthetics. Supporting both light and dark modes would:

- Double the design token work (separate palettes, separate contrast testing)
- Dilute the visual identity (neon colors don't work on light backgrounds)
- Add complexity without clear user benefit (gaming UIs are conventionally dark)

## Decision

**Ship dark-mode-only.** No light mode toggle, no `prefers-color-scheme` media query support.

- Colors defined in OKLCH for perceptual uniformity
- `gray-950` backgrounds (not pure black), `gray-50` text (not pure white)
- All contrast ratios tested against dark surfaces only
- Tailwind `darkMode: 'class'` configured but `dark` class permanently set on `<html>`

## Consequences

- **Positive:** Faster design iteration, stronger visual identity, simpler CSS
- **Positive:** No contrast matrix duplication (one palette to verify)
- **Negative:** Users who prefer light mode cannot switch — acceptable for a game
- **Negative:** If light mode is ever needed, requires full palette design from scratch

## Alternatives Considered

1. **Light + Dark with toggle** — rejected: 2x design work, weak neon identity on light
2. **System preference only** — rejected: still requires both palettes, no user control
