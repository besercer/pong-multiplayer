import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { AttractMode } from "@/components/landing/attract-mode";
import { HexGridBackground } from "@/components/landing/hex-grid-background";
import { QuickMatchHero } from "@/components/landing/quick-match-hero";
import { LobbyLivePill } from "@/components/landing/lobby-live-pill";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getLeaderboard, type LeaderboardEntry } from "@/lib/leaderboard";
import { THEME_PREVIEWS } from "@/lib/theme-previews";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://pong.example.com";

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Pong Multiplayer",
  url: APP_URL,
  description:
    "Fast-paced multiplayer Pong in your browser. Play 1v1, 2v2, vs AI, or free-for-all Polygon with up to 8 players.",
  applicationCategory: "GameApplication",
  operatingSystem: "Any",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

/** Power-up icons; names come from the in-game HUD translations (game.powerupHud). */
const POWER_UPS = [
  { icon: "🛡️", key: "shield" },
  { icon: "⚡", key: "speed" },
  { icon: "🐢", key: "slow" },
  { icon: "📏", key: "wide" },
  { icon: "🔻", key: "shrink" },
  { icon: "🔮", key: "multi" },
  { icon: "🔀", key: "invert" },
  { icon: "🌀", key: "curve" },
] as const;

const QUICK_MATCH_MODES = ["1v1", "ai", "2v2", "polygon"] as const;

/**
 * Arcade cabinet row: each feature is a machine with a backlit marquee
 * (title), a CRT screen (live content) and a control panel (copy).
 */
const CABINETS = [
  {
    key: "themes",
    accent: "var(--neon-purple)",
    span: "sm:col-span-2 lg:col-span-4",
    titleKey: "cabThemes",
    descKey: "themesDesc",
  },
  {
    key: "leaderboard",
    accent: "var(--neon-yellow)",
    span: "lg:col-span-2",
    titleKey: "cabScores",
    descKey: "leaderboardDesc",
  },
  {
    key: "instant",
    accent: "var(--neon-cyan)",
    span: "lg:col-span-2",
    titleKey: "cabInstant",
    descKey: "instantDesc",
  },
  {
    key: "modes",
    accent: "var(--neon-green)",
    span: "lg:col-span-2",
    titleKey: "cabModes",
    descKey: "modesDesc",
  },
  {
    key: "powerups",
    accent: "var(--neon-pink)",
    span: "lg:col-span-2",
    titleKey: "cabPowerups",
    descKey: "powerupsDesc",
  },
] as const;

async function getMatchCount(): Promise<number> {
  try {
    return await prisma.match.count({
      where: { status: "FINISHED" },
    });
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.error("[Landing] Failed to fetch match count:", err);
    }
    return 0;
  }
}

async function getTopPlayers(): Promise<LeaderboardEntry[]> {
  try {
    const { data } = await getLeaderboard({ sort: "wins", limit: 3 });
    return data;
  } catch (err) {
    if (process.env.NODE_ENV === "development") {
      console.error("[Landing] Failed to fetch top players:", err);
    }
    return [];
  }
}

/** What each cabinet shows on its CRT screen — real content only. */
function CabinetScreen({
  type,
  t,
  tThemes,
  tModes,
  tPowerups,
  topPlayers,
}: {
  type: (typeof CABINETS)[number]["key"];
  t: (key: string) => string;
  tThemes: (key: string) => string;
  tModes: (key: string) => string;
  tPowerups: (key: string) => string;
  topPlayers: LeaderboardEntry[];
}) {
  switch (type) {
    case "instant":
      return (
        <div className="flex min-h-20 items-center justify-center">
          <LobbyLivePill />
        </div>
      );
    case "themes":
      return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEME_PREVIEWS.map((theme) => (
            <figure key={theme.value} className="flex flex-col gap-1">
              <div className="relative aspect-[5/3] overflow-hidden rounded border border-border/60">
                <Image
                  src={`/themes/${theme.value}.png`}
                  alt=""
                  width={400}
                  height={240}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </div>
              <figcaption className="text-center text-[10px] text-muted-foreground">
                {tThemes(theme.labelKey)}
              </figcaption>
            </figure>
          ))}
        </div>
      );
    case "modes":
      return (
        <ul className="flex flex-col gap-2 font-pixel text-[10px]">
          {QUICK_MATCH_MODES.map((mode) => (
            <li key={mode} className="flex items-center gap-2.5 text-foreground/80">
              <span aria-hidden="true" className="text-neon-green">
                ▸
              </span>
              <span className="uppercase tracking-[0.15em]">{tModes(`mode.${mode}`)}</span>
            </li>
          ))}
        </ul>
      );
    case "powerups":
      return (
        <div className="grid grid-cols-4 gap-2">
          {POWER_UPS.map((p) => (
            <span
              key={p.key}
              role="img"
              aria-label={tPowerups(p.key)}
              title={tPowerups(p.key)}
              className="inline-flex h-10 items-center justify-center rounded border border-border/60 bg-arcade-dark/80 text-base"
            >
              {p.icon}
            </span>
          ))}
        </div>
      );
    case "leaderboard": {
      if (topPlayers.length === 0) {
        return (
          <p className="text-xs leading-relaxed text-muted-foreground">{t("leaderboardEmpty")}</p>
        );
      }
      return (
        <Link
          href="/leaderboard"
          className="flex h-full flex-col justify-center gap-3 font-pixel text-[10px] transition-opacity duration-[var(--duration-fast)] hover:opacity-80"
        >
          {[0, 1, 2].map((i) => {
            const player = topPlayers[i];
            return (
              <span
                key={i}
                className={`flex min-w-0 items-baseline gap-2 ${i === 0 ? "text-neon-yellow" : "text-foreground/70"}`}
              >
                <span aria-hidden="true">{i + 1}.</span>
                <span className="truncate uppercase">{player ? player.displayName : "———"}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {player ? `${player.winRate}%` : ""}
                </span>
              </span>
            );
          })}
        </Link>
      );
    }
  }
}

export default async function HomePage() {
  const [matchCount, topPlayers, t, tLobbyCreate, tQuickMatch, tPowerupHud, session] =
    await Promise.all([
      getMatchCount(),
      getTopPlayers(),
      getTranslations("landing"),
      getTranslations("lobby.create"),
      getTranslations("quickMatch"),
      getTranslations("game.powerupHud"),
      auth(),
    ]);
  const isLoggedIn = !!session?.user;

  return (
    <div className="arcade-bg flex flex-col">
      <HexGridBackground />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      {/* Hero — attract mode: the game plays itself behind the title */}
      <section data-testid="hero-section" className="relative">
        <AttractMode>
          {/* First view = navbar (4rem + hairline) + hero + marquee (3rem incl. borders), flush with the fold */}
          <div className="mx-auto flex min-h-[calc(100svh-7rem-2px)] w-full max-w-4xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
            <p className="arcade-blink mb-6 font-pixel text-[10px] tracking-[0.3em] text-primary sm:text-xs">
              {t("hero.pressStart")}
            </p>

            <h1 className="mb-5 [text-shadow:0_0_30px_var(--glow-cyan)]">
              {t("hero.title")}{" "}
              <span className="text-primary">{t("hero.titleAccent")}</span>
            </h1>

            <p className="mx-auto mb-10 max-w-xl text-lg text-muted-foreground">
              {t("hero.subtitle")}
            </p>

            <div className="flex flex-col items-center gap-4">
              <QuickMatchHero />
              {isLoggedIn ? (
                <Button variant="outline" size="md" asChild>
                  <Link href="/lobby">{t("hero.goToLobby")}</Link>
                </Button>
              ) : (
                <Button variant="outline" size="md" asChild>
                  <Link href="/register">{t("hero.createAccount")}</Link>
                </Button>
              )}
            </div>

            {matchCount > 0 && (
              <p className="mx-auto mt-8 text-center text-sm text-muted-foreground">
                {t("hero.matchesPlayed", { count: matchCount.toLocaleString() })}
              </p>
            )}
          </div>
        </AttractMode>
      </section>

      {/* Marquee — arcade cabinet light strip closing the first view (fixed 3rem for the hero calc) */}
      <section aria-hidden="true" className="flex h-12 items-center border-y border-border/60 bg-arcade-dark/50">
        <div className="marquee w-full">
          <div className="marquee-track font-pixel text-[10px] tracking-[0.25em] text-muted-foreground sm:text-xs">
            <span className="whitespace-nowrap px-4">{t("marquee")}&nbsp;&nbsp;◆&nbsp;&nbsp;</span>
            <span className="whitespace-nowrap px-4">{t("marquee")}&nbsp;&nbsp;◆&nbsp;&nbsp;</span>
          </div>
        </div>
      </section>

      {/* Benefits — bento grid, one neon hue per card */}
      <section
        data-testid="features-section"
        className="mx-auto w-full max-w-6xl px-4 pb-24 pt-20 sm:px-6"
      >
        <div className="mb-12 text-center">
          <h2>{t("benefits.headline")}</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
            {t("benefits.subtitle")}
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {CABINETS.map((cab) => (
            <article
              key={cab.key}
              className={`arcade-cab ${cab.span}`}
              style={{ "--cab-accent": cab.accent } as React.CSSProperties}
            >
              <h3 className="arcade-cab__marquee">{t(`benefits.${cab.titleKey}`)}</h3>
              <div className="arcade-cab__screen crt-overlay">
                {CabinetScreen({
                  type: cab.key,
                  t: (key: string) => t(`benefits.${key}`),
                  tThemes: (key: string) => tLobbyCreate(key),
                  tModes: (key: string) => tQuickMatch(key),
                  tPowerups: (key: string) => tPowerupHud(key),
                  topPlayers,
                })}
              </div>
              <p className="arcade-cab__panel text-sm leading-relaxed text-muted-foreground">
                {t(`benefits.${cab.descKey}`)}
              </p>
            </article>
          ))}

          {/* Sound & engine — slim full-width cabinet closing the row */}
          <article
            className="arcade-cab sm:col-span-2 lg:col-span-6"
            style={{ "--cab-accent": "var(--neon-cyan)" } as React.CSSProperties}
          >
            <h3 className="arcade-cab__marquee">{t("benefits.cabRetro")}</h3>
            <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <p className="min-w-0 text-sm leading-relaxed text-muted-foreground">
                {t("benefits.retroDesc")}
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-3 font-pixel text-[9px] text-muted-foreground sm:ml-auto">
                <span className="rounded border border-neon-cyan/25 bg-arcade-black/60 px-2 py-1.5">60 FPS</span>
                <span className="rounded border border-neon-pink/25 bg-arcade-black/60 px-2 py-1.5">SYNTH SFX</span>
                <span className="rounded border border-neon-purple/25 bg-arcade-black/60 px-2 py-1.5">NEON GLOW</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Insert Coin CTA */}
      <section className="crt-overlay relative flex flex-col items-center overflow-hidden border-t border-border bg-card/50 px-4 py-24 text-center sm:px-6">
        {/* Yellow ambient bloom behind the coin slot */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.07]"
          style={{ background: "radial-gradient(ellipse at center, var(--neon-yellow), transparent 70%)" }}
          aria-hidden="true"
        />

        <div className="coin-slot mb-8" aria-hidden="true">
          <div className="coin-slot__coin" />
          <div className="coin-slot__panel">
            <div className="coin-slot__slit" />
          </div>
        </div>

        <p
          className="arcade-blink mb-3 font-pixel text-xs tracking-widest text-neon-yellow sm:text-sm"
          aria-label={t("cta.insertCoin")}
        >
          {t("cta.insertCoin")}
        </p>
        <p className="mb-8 text-sm text-muted-foreground">{t("cta.noCoinsNeeded")}</p>

        <QuickMatchHero />
      </section>
    </div>
  );
}
