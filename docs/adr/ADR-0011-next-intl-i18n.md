# ADR-0011: next-intl for Internationalization

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 13)
**Deciders:** Project Lead, Frontend Engineer
**Scope:** Epic #104-107 (Internationalization)

## Context

The application needs to support German (DE) and English (EN). Requirements:
- All user-facing strings externalized to translation files
- Server Components and Client Components both need translation access
- Locale switching without page reload
- ICU MessageFormat for pluralization
- No URL-based locale routing (single-language URL structure)

## Decision

**Use `next-intl`** with cookie-based locale detection.

- Translation files: `src/messages/en.json`, `src/messages/de.json` (~340 keys each)
- Key pattern: dot-notation, English, descriptive: `auth.login.button`, `game.score.limit`
- Server Components: `getTranslations()` async function
- Client Components: `useTranslations()` hook via `NextIntlClientProvider`
- Locale detection: cookie → Accept-Language header → default "en"
- Locale switch: EN/DE toggle in navbar sets cookie + `router.refresh()`
- Class components (e.g., `GameErrorBoundary`): pass translated strings as props

## Consequences

- **Positive:** Best Next.js App Router integration — native RSC support
- **Positive:** Type-safe translation keys (with `next-intl/plugin`)
- **Positive:** No URL changes — locale is a user preference, not a route
- **Negative:** ~340 keys to maintain in sync between DE and EN
- **Negative:** Class components can't use hooks — requires prop-drilling translated strings

## Alternatives Considered

1. **i18next + react-i18next** — rejected: larger ecosystem but weaker RSC integration
2. **Custom translator** — rejected: too much boilerplate for 340+ keys
3. **Paraglide.js** — rejected: compiler-based, less mature ecosystem
