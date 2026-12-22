# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Sharing the link finally looks like the game (#278)**: Posting the game URL into a chat or feed now shows a real neon preview — the cyan and pink paddles facing off over a glowing ball trail — instead of an empty card. The social-share metadata used to point at an image that didn't exist.
- **Getting lost looks better now (#279)**: The 404 page greets you with an abandoned neon arcade cabinet, its screen still flickering static — instead of bare text. Fits the arcade theme in both English and German.
- **See the arena before you pick it (#280)**: Choosing a map theme when creating a room now shows a real top-down preview of each arena — the icy hockey rink, the chalk-drawn playground, the starry space field — instead of three abstract color dots. Each thumbnail is painted in the exact colors the game canvas uses.

### Changed
- **The marquee strip is part of the first screen now (#286)**: The scrolling feature ticker closes the start view flush with the bottom edge instead of hiding just below the fold — you see it without scrolling.
- **The landing page features section became an arcade row (#285)**: The generic feature cards were rebuilt as arcade cabinets — each with a backlit marquee title, a scanline CRT screen and a control-panel caption. The screens show only real things: the seven actual arena artworks, a classic high-score board with the real top 3 (linked to the leaderboard), a live players-online status, the mode select and the power-up shelf with translated names. No more invented room counts or fake player names.
- **The polygon waiting room got a proper home (#282)**: While waiting for players, the room info, polygon preview, color picker and start button now sit in a compact neon card instead of floating tiny in a huge empty game area. The arena appears the moment the countdown starts.
- **The start page opens on a full arcade screen (#283)**: The hero now fills the browser window exactly to the fold — no more next section peeking in at the bottom and no dead gap under the play button. The self-playing match behind the title got the whole screen to itself.
- **Choosing a quick-match mode looks like a menu now (#284)**: "Play now" opens a proper neon panel with four big mode tiles — 1v1, vs AI, 2v2 and Polygon, each with its own icon — instead of a cramped row of tiny buttons. The pulsing glow now stays on the play button and no longer squeezes the open menu.
- **A proper arcade sign-off (#277)**: The bottom of the start page now earns its place — an animated coin drops into a glowing coin slot above "Insert coin to continue", and the footer became a real credits screen with the PONG wordmark, play/project link columns, who's-online status and version badge. The navbar picked up a matching neon hairline.
- **A landing page that plays Pong with itself (#276)**: The start page is now a real arcade attract mode — a self-playing match with glowing paddles, ball trail and pixel scoreboards runs behind the title, complete with blinking "PRESS START", a scrolling marquee of everything the game offers, and a bento-style feature grid where every card carries its own neon accent. Motion pauses for players who prefer reduced motion.
- **Polygon bots are easier to tell apart (#274)**: AI players now get their own paddle color and a numbered name (e.g. "Bot 3 (Medium)"). Two white bot paddles meeting at a polygon corner used to look like one bent paddle.

### Security
- **Guest identities can no longer be taken over**: The player ID that everyone in a room can see used to be the guest's secret session cookie as well, so anyone could copy it and continue as that guest. The two are now separate. Existing guest sessions are renewed once.

### Fixed
- **Quick-match rooms can actually start now (#281)**: "Start with 4 bots" in a polygon quick-match room did nothing — the room could never begin and gave no feedback. 2v2 quick-match games silently started with empty paddle slots after the 15-second wait, and two players searching a 1v1 quick match could never meet — each always ended up against the AI. Starting with bots now always works, the start button shows a pending state, and if starting fails you see a clear translated message instead of a dead button.
- **You now know when you're out (#275)**: Getting eliminated in polygon mode shows a clear "You're out — spectating" banner with a way back to the lobby, and elimination announcements are translated. The "my paddle" highlight also no longer jumps onto a bot after the polygon reshapes — your side is tracked live from the game state.
- **The ball now bounces where the paddle actually is (#273)**: With Wide Paddle or Shrink power-ups active, the server's hitbox stayed at the base paddle size while the screen showed the modified one — balls flew straight through a visually grown paddle edge or bounced off invisible space. Collision and deflection angle now follow the real paddle height in every mode.
- **Your paddle listens again after switching games (#272)**: If you left a match by simply navigating away and then started a new game, your paddle inputs were silently swallowed — the server still routed them to the old, dying room. Especially visible in polygon mode, which felt completely broken. Joining a game now always detaches you from any previous room first.

## [3.0.0] — 2026-07-30

### Added
- **Match replays (#271)**: Watch finished 1v1 and 2v2 matches again — play, pause, 0.5×/1×/2× speed and scrubbing, in the match's original arena theme. Open replays from your profile's match history; recordings are kept for 30 days.
- **Tournaments (#270)**: Create single-elimination tournaments for 4 or 8 players (guests welcome) from the new Tournaments page in the lobby. Players join open tournaments, the creator starts once full, and everyone is automatically taken to their bracket match. Winners advance automatically, no-shows are resolved by walkover after 60 seconds, and the live bracket shows every round up to the champion. Tournament 1v1s between registered players count towards your ELO rating.

### Fixed
- **Right messages to the right tab (#268)**: Every page used to open multiple WebSocket connections, and personal messages (rating changes, achievements, tournament invites) could land on the wrong one. Each tab now shares a single connection.

## [2.8.0] — 2026-07-29

### Added
- **Two new power-ups (#265)**: 🔀 Invert Controls flips your opponent's steering for a few seconds (mouse targets are mirrored too), and 🌀 Curve Ball makes the ball fly in an arc while keeping its speed. Both spawn in Advanced Mode games.
- **Space arena (#265)**: A seventh map theme — twinkling starfield, nebula glows and a comet-style ball. Available when creating rooms, in quick-match rotation and in polygon mode.
- **Achievements (#264)**: Unlock 11 achievements as a registered player — from your first win to a 5-win streak, shutout wins, comebacks after trailing 0:3, and polygon crowns. New unlocks pop up as a toast right after the match and live permanently on your profile.
- **ELO skill rating (#263)**: Registered players now earn a skill rating in 1v1 matches against other registered players (classic ELO, start 1200). See your current and peak rating on your profile, rating changes per match in your history and on the game-over screen, and sort the leaderboard by rating.

### Fixed
- **Games no longer hang on "Waiting to join…" (#266)**: A hidden duplicate WebSocket per page silently ate the per-IP connection budget; with a few open tabs, new game pages could not connect at all.
- **Rematch votes count again (#267)**: Finished rooms were destroyed after 5 seconds while the rematch vote window is 15 — any vote after 5s hit a dead room and was ignored. The room now lives through the full voting window.

## [2.7.0] — 2026-07-29

### Fixed
- **Polygon endgame no longer crashes the server (#257)**: Reaching the final two players in a polygon match threw inside a timer and killed the whole game server. The final duel is now played on the smallest polygon with the eliminated side as a bouncing wall.
- **Polygon rematch works again (#249)**: Rematch rooms were destroyed 5 seconds after game end while players still had 15 seconds to vote. Voting for a polygon rematch now reliably starts a new game.
- **Game server stability (#250, #251, #254)**: A single dropped connection could crash the entire server; sockets closing during login could permanently lock an IP out of the game; shutdown could hang until Docker force-killed the container. All three paths are hardened, with error handlers and a shutdown force-exit guard.
- **Health check tells the truth (#253)**: `/api/health` now actually probes PostgreSQL and Redis (2s timeouts) and reports 503 with per-component status when something is down — before it always returned "ok".
- **Match results can no longer vanish silently (#255)**: Failures while saving a finished match are now logged instead of swallowed.
- **Dev server port conflict fails loudly (#261)**: When port 3000 is taken, `npm run dev` no longer lets Next.js silently steal the WebSocket port.
- **Flaky WebSocket E2E test stabilized (#248)**.

### Changed
- **Local dev database/Redis moved to host ports 5433/6380 (#246)** to avoid clashes with other local projects. Production is unaffected.

### Security
- **Full dependency update pass (#247)**: Next.js 16.2.12, next-auth beta.32, Prisma 7.9.1, Vitest 4.1, Playwright 1.62 and more — npm audit down from 46 vulnerabilities (4 critical) to 21 dev-tooling-only findings; runtime dependencies have 0 critical/high.
- **Password-reset links no longer logged (#256)**: The forgot-password endpoint logged the live reset URL and unmasked email through the production logger. Emails are now masked and the URL appears only in the dev console banner.

### Documentation
- **ADR-0014**: WS auth limitation in dev across different hostnames (localhost vs 127.0.0.1) — documented accepted limitation, known since Sprint 19.
- **ADR-0010 addendum**: Rematch voting extracted into a shared module after the two game-room copies diverged (#260).

## [2.6.1] — 2026-03-15

### Fixed
- **Mobile audit fixes (#228–#234)**: The waiting room got a mobile-first redesign so the start button is always visible (#233) and scrollable overlays no longer hide it (#232); the landing-page play button now falls back to the lobby when the WebSocket is not connected instead of being disabled (#231); leaderboard sort buttons fit 320px screens (#229); remaining touch targets meet the 44px minimum (#228); the privacy page is fully translated DE/EN (#230); anonymous sessions are established before the WebSocket connects (#234).

## [2.6.0] — 2026-03-13

### Added
- **Architecture documentation (Sprint 20)**: C4 context and container diagrams, ER model, and auth sequence diagrams in `docs/architecture/` — Mermaid-based, easy to maintain.
- **6 retroactive ADRs (Sprint 20)**: ADR-0008 through ADR-0013 documenting decisions from Sprint 11-18 (dark-mode-only, procedural audio, polygon module, next-intl, quick match, client-side prediction).
- **Lighthouse CI gate (Sprint 20)**: Automated Lighthouse scoring in CI pipeline — performance ≥ 0.8, accessibility ≥ 0.9, best practices ≥ 0.9, SEO ≥ 0.9. Results uploaded as artifacts.
- **Enhanced a11y audit (Sprint 20)**: `npm run a11y:audit` now scans 8 pages at 3 viewports (320px, 768px, 1440px) and generates a dark-themed HTML report in `coverage/a11y-report.html`.
- **21 new helper unit tests (Sprint 20)**: Tests for extracted game-room and polygon-game-room pure helper functions (slot allocation, DTO mapping, finish data, redistribution).

### Changed
- **God-files refactored (Sprint 20)**: `game-room.ts` (775→707 lines), `polygon-game-room.ts` (810→725 lines), `game-canvas.tsx` and `polygon-canvas.tsx` split into renderer modules. Tick logic, types, and pure helpers extracted into separate files — no behavior changes.
- **Theme colors centralized (Sprint 20)**: 150+ hardcoded hex color values in canvas renderers replaced with a shared token system (`src/shared/canvas-theme-tokens.ts`). Theme-specific colors now flow from one source.
- **Shared constants and utilities (Sprint 20)**: Extracted `safeLocalStorage` helper and consolidated shared constants (paddle colors, game modes) into `src/shared/` — DRY cleanup across 12 files.

### Fixed
- **Console.log removed from production (Sprint 20)**: All remaining unguarded `console.log` and `console.error` calls in production code now check `NODE_ENV === 'development'`.

### Security
- **Dependencies updated (Sprint 20)**: Transitive dependency vulnerabilities resolved via `npm update`. Dependabot PRs triaged and merged.

### Documentation
- **API contract verified (Sprint 20)**: OpenAPI spec in `docs/contracts/api-v1.yaml` verified against actual route handlers — removed ghost endpoints (#220).
- **WS contract updated (Sprint 20)**: Polygon mode messages added to WebSocket contract (#218).
- **Empty docs directories (Sprint 20)**: Replaced `.gitkeep` files with README stubs explaining each directory's purpose (#222).

## [2.5.0] — 2026-03-13

### Added
- **E2E game-play tests (Sprint 19e)**: 3 tests for waiting room features (paddle color, share link, leave-to-lobby) plus connection latency badge and Quick Match AI navigation.
- **E2E quick-match + polygon + power-ups tests (Sprint 19e)**: 10 tests covering Quick Match mode selector, 1v1 search/cancel, AI mode navigation, polygon room creation with SVG preview, power-ups room toggle, and lobby room list.
- **E2E mobile responsive + i18n tests (Sprint 19e)**: 13 tests for 320px layout (no horizontal scroll on 4 pages), hamburger menu navigation, 44px touch targets, EN/DE language switching with RSC refresh, and game canvas viewport fit.
- **E2E F5 room duplication regression test (Sprint 19e)**: 2 tests preventing orphaned rooms via navigation and F5 refresh duplicate room creation.
- **API integration tests auto-run (Sprint 19e)**: Integration tests now load `.env.local` automatically — run with DB when available, skip gracefully without it.

### Fixed
- **Button touch target compliance**: Default button size (`md`) increased from 40px to 44px to meet WCAG minimum touch target requirements.
- **Email validation UX**: Registration now trims whitespace before email validation, accepting inputs like `" user@example.com "`.
- **Stale E2E selectors**: Removed 4 references to deleted "vs AI" mode button and fixed "Tennis" selector ambiguity across existing tests.

## [2.4.0] — 2026-03-13

### Added
- **Audio synthesis unit tests (Sprint 19d)**: 13 tests verifying all 11 sound types create correct Web Audio node graphs — oscillator types, noise bursts, LFO connections, speed-dependent parameterization.
- **MCP server evaluation ADR (Sprint 19d)**: ADR-0007 documents evaluation of sequential-thinking and image generation MCP servers — both skipped (redundant/not fitting).

### Changed
- **Mobile game chat (Sprint 19d)**: Chat panel now uses full width on mobile (was fixed 320px). Toggle and close buttons are 44px touch targets.
- **Mobile match summary (Sprint 19d)**: Stats grid uses responsive padding and text sizes. Rematch and leave buttons meet 44px minimum. Round duration hidden on mobile to prevent overflow.

### Security
- **Mobile security audit passed (Sprint 19d)**: All 5 areas (touch events, viewport, canvas, server validation, WS origin) passed audit. No code changes required.

## [2.3.0] — 2026-03-13

### Added
- **A11y audit script (Sprint 19c)**: `npm run a11y:audit` scans all pages at mobile and desktop viewports using axe-core. Reports violations by severity, saves JSON report, and gates on critical/serious findings.
- **Performance smoke test (Sprint 19c)**: `npm run perf:smoke` measures FCP/LCP for landing, lobby, and leaderboard with budget enforcement (FCP ≤ 1800ms, LCP ≤ 2500ms).
- **Bundle size budget (Sprint 19c)**: `npm run size` enforces a 150 kB gzip budget for client JS via size-limit.
- **E2E mobile flows (Sprint 19c)**: 5 critical user journeys (anonymous play, register/login, room creation, hamburger navigation, leaderboard) tested at 375×812 iPhone viewport.

### Changed
- **Auth layout unified (Sprint 19c)**: Login and register pages now share an `AuthLayout` component — consistent visual treatment and reduced code duplication.
- **Waiting room components extracted (Sprint 19c)**: PaddleColorPicker, ShareRoomLink, and LeaveRoomButton are now shared components used by both standard and polygon waiting rooms.

### Fixed
- **Claude Code hooks (Sprint 19c)**: PostToolUse hook auto-runs `eslint --fix` on edited TypeScript files — lint errors are caught immediately instead of at commit time.

## [2.2.0] — 2026-03-13

### Added
- **Polygon mode on landing page (Sprint 19b)**: Landing page modes benefit card now shows "Polygon" as a fourth mode badge. Description text (EN/DE) mentions free-for-all Polygon with up to 8 players.
- **Visual baseline system (Sprint 19b)**: `npm run visual:baseline` captures screenshots of all pages at 320/768/1440px. `npm run visual:diff` compares against baselines with pixel diff and reports changes. Programmatic checks detect horizontal scroll and undersized touch targets.
- **Bug-pattern memory (Sprint 19b)**: Structured `memory/bug-patterns.md` with 17 documented patterns (symptom, root cause, fix, prevention) migrated from unstructured lessons learned.

### Changed
- **Error messages follow PatternFly format (Sprint 19b)**: Login, register, rate limit, and game errors now explain what happened, why, and what to do — in both EN and DE.
- **Empty states have guidance and CTAs (Sprint 19b)**: Lobby ("use Quick Match"), leaderboard ("play a match"), disconnected state ("attempting to reconnect") all provide actionable next steps.
- **Button labels more specific (Sprint 19b)**: "Load More" → "Load More Matches" for context.

### Fixed
- **Room error feedback (Sprint 19b)**: Navigating to an invalid or full room now shows a toast message before redirecting to lobby — instead of silently redirecting.
- **Spectator ROOM_FULL handling (Sprint 19b)**: Spectator client now handles ROOM_FULL error (previously only handled ROOM_NOT_FOUND).

### Security
- **Dependencies updated (Sprint 19b)**: @prisma/client updated to 7.5.0. Remaining npm audit findings (9 vulnerabilities) are all in transitive Prisma dependencies and don't affect Pong directly.

## [2.1.0] — 2026-03-12

### Added
- **Auth-state awareness (Sprint 19a)**: Logged-in users see "Go to Lobby" on the landing page instead of "Create Account". Visiting `/login` or `/register` while authenticated redirects to `/lobby` automatically.
- **Custom 404 page (Sprint 19a)**: Invalid URLs now show a styled "Page not found" page in Neon Arcade design with links back to Lobby and Home — instead of the default Next.js 404.
- **Profile auth guard (Sprint 19a)**: Anonymous users visiting `/profile` see a friendly "Sign in to view your profile" card with Register and Sign In CTAs instead of a loading spinner → redirect loop.
- **Pre-commit hooks (Sprint 19a)**: Husky + lint-staged run `eslint --fix` on all staged TypeScript files before every commit — broken code can no longer be committed.

### Fixed
- **Security: SQL injection in Leaderboard API (Sprint 19a)**: Replaced `$queryRawUnsafe` with Prisma's `$queryRaw` tagged template literals — mode filter is now properly parameterized instead of string-interpolated
- **Security: PII leak in password reset logs (Sprint 19a)**: `console.log` of email + reset token URL is now guarded by `NODE_ENV === 'development'` — no PII in production logs
- **Stability: Polygon canvas error boundary (Sprint 19a)**: Polygon game canvas is now wrapped in `GameErrorBoundary` — rendering errors show a user-friendly fallback instead of crashing the page
- **Code quality: console.error in production (Sprint 19a)**: All `console.error` calls in landing page, profile, and game error boundary are now guarded by `NODE_ENV === 'development'`
- **Power-Up HUD timer (Sprint 19a)**: Fixed `useState(Date.now)` bug — timer progress bar now correctly shows remaining power-up duration instead of always displaying 0%

## [2.0.0] — 2026-03-08

### Fixed
- **Mobile: no more horizontal scroll (Sprint 18)**: The mobile nav drawer no longer causes the page to scroll horizontally on 320px / 375px viewports — fixed with `overflow-x: hidden` on root element
- **Mobile: touch targets ≥ 44px (Sprint 18)**: Hamburger menu button (40→44px), paddle color swatches in Waiting Room (28→44px), leaderboard sort buttons (28→44px) and mode filter tabs all meet the 44px minimum
- **Mobile: game canvas scales to viewport (Sprint 18)**: The game canvas (1v1, 2v2, AI, Polygon) now scales to fill the available width on mobile instead of rendering at a fixed 800px and overflowing the screen
- **Mobile: leaderboard sort bar scrollable (Sprint 18)**: The "Gesamtpunktzahl" sort button was cut off at 320px — the sort row is now horizontally scrollable and mode filter tabs stack on a separate row

### Added
- **Quick Match (Sprint 17)**: One-click matchmaking from landing page and lobby — choose 1v1, AI, 2v2, or Polygon mode and get matched instantly. Auto AI fallback after 15 seconds of searching. Searching state shows elapsed time and a cancel option.
- **Game Juice & Visual Feedback (Sprint 17)**: Ball squash/stretch animation at speed, paddle flash on hit, screen shake on goals. Score digits animate at 1.5× scale on goal. Side-specific red edge flash on scored side. Speed-dependent paddle hit pitch, ±10% pitch/volume variation, dramatic bass-heavy goal sound with reverb tails, wall bounce volume proportional to ball speed.
- **Navigation Redesign (Sprint 15)**: Navbar restructured with logical grouping and separator between game actions and account controls — cleaner visual hierarchy
- **Polygon Waiting Room Layout (Sprint 15)**: Two-column layout on medium+ screens — SVG polygon preview is significantly larger (up to 400px), player list on the right uses available space properly
- **Larger Game Canvas (Sprint 15)**: Canvas maximum size increased from 700→900px — better use of 1080p screens; Top Bar and Chat now follow canvas width dynamically instead of a hardcoded value
- **Everyone vs Everyone — Polygon Mode (Sprint 14)**: New game mode where 3-8 players compete inside a regular polygon
  - Each player controls a paddle on one polygon side — polygon shrinks when a player is eliminated
  - Elimination: concede X goals (configurable threshold: 1, 3, or 5) and you're out, your side becomes a wall
  - Polygon reshapes dynamically (8-gon → 7-gon → ... → 3-gon → winner)
  - AI fills empty slots — polygon-specific AI with edge trajectory prediction
  - Dedicated square canvas renderer with polygon geometry, paddle rendering on edges, and ball physics
  - Mouse input: cursor projected onto player's polygon edge for intuitive paddle control
  - Keyboard input: arrow keys move paddle along edge, spacebar for sprint
  - Polygon waiting room with SVG polygon preview showing player positions
  - Match summary with elimination-order standings and placement
  - Create Room: polygon mode option with max players slider (3-8) and elimination threshold selector
  - Lobby room cards show polygon player count and mode label
  - Leaderboard: polygon mode filter added
  - Full i18n support (EN + DE) for all polygon UI
- **Multilingual support (DE/EN)**: Full German and English translations with next-intl. Switch language via the EN/DE toggle in the navbar — every page, component, error message, and UI label is translated.
- **Humanized AI movement**: AI paddles now move with human-like imperfections — micro-pauses, overshoot, speed variation, and idle drift. Each AI instance has a unique movement pattern so multiple bots don't sync up.
- **Landing page "Retro Soul, Modern Engine" card**: New 6th benefit card highlighting 60fps gameplay, procedural synth audio, and neon glow effects.

### Fixed
- **LocaleSwitcher touch target (Sprint 15)**: Increased padding on EN/DE toggle buttons for better mobile tap accuracy
- **Landing page copy (Sprint 15)**: Removed incorrect "Kostenlos. Für immer." tagline; corrected German translation for "Partien gespielt"
- **Lobby reconnect UX (Sprint 15)**: Lobby now shows a "Connection failed" state with a retry button after max reconnect attempts instead of silently failing
- **Rematch room cleanup (Sprint 15)**: Room cleanup timer is now cancelled when a rematch is accepted — prevents premature game loop destruction
- **Spectator chat (Sprint 15)**: Spectators now correctly receive and can send chat messages during a match
- **Polygon canvas (Sprint 15)**: Guard added against empty vertex arrays in the polygon canvas renderer — prevents crash when transitioning between polygon sizes
- **Leaderboard crash**: Added missing `SessionProvider` to root layout — `useSession()` no longer throws `TypeError` on the leaderboard page.
- **Power-up hitbox mismatch**: Introduced separate `POWERUP_COLLISION_RADIUS` (0.035) so the pickup zone matches the visual glow effect. Previously the hitbox (0.025) was smaller than the visible glow, causing "near-miss" frustration.
- **Landing page grid alignment**: 5 benefit cards in a 3-column grid caused uncentered last row. Now 6 cards for a perfect 3×2 layout.

### Changed
- **Create Room redesign**: Cleaner dropdown panel instead of modal, button anchored top-right
  - Merged "1v1" and "vs AI" into single "1v1" mode — start with AI if no opponent joins
  - AI Difficulty now visible for all modes (below Field Size)
  - Streamlined field order: Mode → Theme → Power-Ups → Score → Field Size → AI Difficulty

- **Neon Arcade Redesign (Sprint 11a)**: Complete visual identity overhaul
  - New neon color palette: Cyan + Hot Pink on Arcade Black (OKLCH colors)
  - Dual-font typography: Press Start 2P (pixel font for headings) + Space Grotesk (body text)
  - Dark-mode-only — light mode removed (brand decision)
  - Neon glow effects on buttons, cards, and badges with layered box-shadows
  - Navbar redesign: pixel "PONG" logo, permanent PLAY CTA, mobile hamburger menu
  - Footer redesign: neon gradient separator, pulsing online counter, compact layout
  - CRT scanline overlay utility for retro arcade feel
  - 5 neon badge color variants (cyan, pink, purple, yellow, green)

- **Polish & QA (Sprint 11e)**: Auth, profile, leaderboard restyle + accessibility
  - Auth pages: neon-bordered cards, arcade-dark background, "Play as Guest" as primary button
  - Profile page: "YOUR STATS" pixel heading, neon-green wins, neon-pink losses, pixel-font scores
  - Leaderboard: "HIGH SCORES" heading, top 3 gold/silver/bronze glow, neon W/L colors, current user highlight
  - Accessibility: aria-label on leaderboard table, aria-pressed on filter buttons, aria-label on swap buttons

- **Canvas & Audio Polish (Sprint 11d)**: Visual effects and sound overhaul
  - Neon paddle glow: each paddle glows in chosen color with subtle pulse
  - Ball trail: ghost positions behind ball for all themes (replaces Party-only trail)
  - Classic theme transformed into "Neon Arcade": Tron grid, cyan glow net, glowing ball
  - Countdown animation: zoom-in with neon glow (3, 2, 1, GO!)
  - Scoring effects: screen flash on goal, score number scale-up animation
  - Pool-based particle system: sparks on paddle hits, goal bursts, power-up collect
  - SFX overhaul: deeper bass hits, metallic wall bounce, coin-insert power-up collect, new roomJoin and rematchVote sounds
  - Music overhaul: all themes upgraded to 4-bar loops with bass + lead/arp layers, synthwave character
  - All effects respect prefers-reduced-motion

- **Game UX Redesign (Sprint 11c)**: Waiting room, lobby, and power-up improvements
  - Waiting room: room info bar, paddle color preview, share link, leave button
  - 2v2 mini-field diagram showing paddle positions (full-range + split-zone)
  - Lobby room cards: status dots, compact badges, clearer info hierarchy
  - Create room dialog: theme color previews, game mode icons, neon styling
  - Power-up effects moved from canvas to HTML overlay with progress bars

- **Landing Page Redesign (Sprint 11b)**: New content, live preview, and arcade CTA
  - "Play Pong. Win Glory." hero with live AI-vs-AI canvas animation
  - Ambient particle background with reduced-motion support
  - 5 benefit blocks with visual elements (theme swatches, mode badges, power-up icons, mini leaderboard)
  - "INSERT COIN TO CONTINUE" CTA section with glow-pulse animation
  - Social proof: live match count from database
  - SEO: sitemap, robots.txt, web manifest, JSON-LD structured data, OG/Twitter cards
  - Per-page meta descriptions for lobby and leaderboard
  - Auth/game/profile pages set to noindex

### Added
- **Audio System**: Procedural SFX and background music using Web Audio API — no audio files needed
  - 9 sound effects: paddle hit, wall bounce, score, scored-on, match start/end, power-up spawn/collect, shield block
  - 6 theme-specific background music loops (classic, tennis, hockey, table-tennis, playground, party)
  - Floating audio controls with separate SFX and music volume sliders
  - Volume and mute preferences persisted in localStorage
- **Power-Ups (Advanced Mode)**: Toggleable power-up system combinable with any game mode
  - 6 power-ups: Wide Paddle, Shrink Opponent, Speed Ball, Slow Ball, Shield, Multi-Ball
  - Server-authoritative spawning, collision detection, effect application and expiration
  - Canvas rendering with procedural icons, floating animation, glow effects
  - Active effects HUD with duration bars near paddles
  - Shield visualization on goal lines
  - Multi-ball support with distinct visual rendering
  - "Power-Ups" toggle in Create Room dialog and badge in lobby room list
- **Table Tennis Theme**: New map theme with blue table surface, orange ball, white boundary lines, and textured net
- **Enhanced Theme Visuals**: All map themes now have distinct visual elements beyond color changes
  - Tennis: court lines, service boxes, mesh net, ball shadow
  - Hockey: rink markings, face-off circles, goal creases, blue lines, board edges, ice texture
  - Playground: colorful boundary lines, corner circles, fence-style net, bouncy ball outline
  - Party: disco grid, pulsing neon net, ball trail effect, neon paddle glow
- **Password Reset**: Complete password reset flow (dev mode: reset link logged to server console)
  - Token-based reset with 1-hour expiry, single-use, previous tokens invalidated
  - Rate-limited endpoints (5 requests/hour)
  - "Forgot password?" link on login page

### Fixed
- **Room creation silent failure**: Create Room dialog now waits for server confirmation before closing — previously closed immediately, silently dropping the message if WebSocket was disconnected
  - `send()` returns boolean to indicate success/failure
  - Loading state on Create button during creation
  - Error message displayed in dialog on failure or 5-second timeout
  - 6 new E2E tests covering all game modes + WS disconnect scenario

## Sprint 8 — Post-MVP Features

### Added
- **Leaderboard**: Sortable player rankings (wins, win rate, total matches, total score) with game mode filter
- **Rematch System**: Post-game rematch voting with 15-second timeout, AI auto-accept
- **Team Side Swap**: Players can move to empty slots in 2v2 waiting room
- **New Map Themes**: Playground (warm sandy tones) and Party (neon purple/cyan)
- **GameRoom unit tests**: 46 tests for player management, 2v2 slots, swap, rematch, spectators
- **WS validation tests**: 15 new tests for rematch, swap, paddle color, map theme schemas

### Changed
- Leaderboard API rewritten with raw SQL aggregation (was loading all records into memory)
- Waiting room UI overhauled: removed duplicate score, improved color picker, better structure
- Match Info Bar shows "First to N" only during active play
- Canvas cursor visible in waiting room (only hidden during gameplay)
- Enhanced Tennis and Hockey theme colors

### Fixed
- AI ball prediction loop guard (max 100 iterations)
- Leaderboard page `force-dynamic` for SSG build
- `resetBall()` uses `BALL_INITIAL_SPEED` constant instead of hardcoded `0.5`
- Extracted `FINISHED_ROOM_CLEANUP_DELAY_MS` named constant
- Added missing `mapTheme` type to lobby `handleCreateRoom` callback
- Removed redundant email DB index, added composite `(userId, isWinner)` index
- Fixed lint warnings: unused imports and variables

## Sprint 7 — UX Polish & Quick Wins

### Added
- **Player Names**: Display names shown on paddles and in game HUD
- **Match HUD**: Score display with game info overlay during matches
- **Paddle Colors**: Custom paddle color selection in waiting room
- **Split-Zone Fix**: Corrected 2v2 split-zone paddle positioning

## Sprint 6 — Bugs & UX Polish

### Added
- **Map Themes**: Classic (dark), Tennis (green court), Hockey (ice blue) — visual-only color overrides
- **Flexible 2v2 Teams**: 1-4 humans per room, empty slots auto-filled with AI on "Start Game"
- **Force Start**: Room creator can start 2v2 with any number of players (AI fills the rest)
- **Color-Coded Ping**: Green (<50ms), yellow (50-100ms), orange (100-150ms), red (>150ms)
- **Optional Room Names**: Leave empty for a randomly generated room name
- **Position Intro**: Countdown shows player position label with pulsing paddle highlight

### Changed
- Split-zone 2v2: paddles now stacked vertically at same X (top/bottom halves)
- Full-range 2v2: teammates positioned closer together for better coordination
- Position labels: "Back"/"Front" for full-range, "Top"/"Bottom" for split-zone
- Speed indicator: removed loading bar, kept numeric value overlay and border glow
- Red color gradient aligned with crimson design tokens (hue 18)

### Fixed
- Split-zone paddles rendered at wrong X positions (now share same X as 1v1 paddles)
- 2v2 rooms required exactly 4 humans or rigid AI setup (now flexible)

## Sprint 5 — Feature Extensions

### Added
- **2v2 Team Mode**: Full-range (front/back) and split-zone (top/bottom) variants
- **AI Opponents**: Easy, medium, hard difficulty with predictive tracking
- **Spectator Mode**: Watch live matches with real-time state sync
- **Rally Counter**: Tracks rallies per round during gameplay
- **Match Summary**: Round-by-round breakdown with stats after game over
- **Ball Speed Indicator**: Visual border glow based on ball speed
- **60Hz Server Tick Rate**: Upgraded from 30Hz for smoother gameplay
- **Mouse Control**: Direct paddle targeting with throttled network sends
- **Sprint Boost**: Spacebar for 1.8x paddle speed

## Sprint 1-4 — MVP

### Added
- Initial project setup with 11-skill engineering system
- GitHub Issues tracking with labels and milestones
