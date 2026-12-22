# ADR-0007: MCP Server Evaluation — sequential-thinking, Image Generation

**Status:** Accepted
**Date:** 2026-03-13
**Deciders:** Project Lead, DevOps Engineer
**Scope:** Sprint 19d (#188)

## Context

The project uses Claude Code with MCP (Model Context Protocol) servers. Currently only **Playwright MCP** is configured (`.mcp.json`). Two additional MCP servers were evaluated for potential benefit:

1. **sequential-thinking** — structured step-by-step reasoning for complex analyses
2. **Image Generation (DALL-E / Stable Diffusion)** — generate OG images, favicons, placeholder graphics

Other servers (filesystem, puppeteer, github, memory, fetch, brave-search) were explicitly out of scope — they are redundant with Claude Code's built-in tools.

## Decision

### sequential-thinking — SKIP

**Rationale:**
- Claude Code already handles multi-step reasoning natively via its agent system and planning mode
- The `/challenge` skill (Devil's Advocate) already provides structured analysis workflows
- Adding another reasoning layer introduces indirection without measurable benefit
- The MCP server would add startup latency to every session

### Image Generation — SKIP

**Rationale:**
- The project uses a dark-mode-only Neon Arcade design with procedural rendering (Canvas 2D, SVG)
- OG images use `next/og` with programmatic generation — no raster asset pipeline needed
- Favicons and icons are simple geometric shapes that are better as SVGs
- Adding DALL-E/SD would require API keys, quota management, and asset review workflows
- Generated images would need manual design review to match the project's specific visual identity

### Context7 — ALREADY RECOMMENDED

Context7 is already documented as recommended. It fetches current library docs to prevent stale API usage. No action needed.

## Consequences

- **No new MCP servers** added at this time
- `.mcp.json` remains unchanged (Playwright only)
- Re-evaluate if the project adds a visual content pipeline or requires complex multi-model reasoning
- Context7 can be added per-session by contributors who want it
