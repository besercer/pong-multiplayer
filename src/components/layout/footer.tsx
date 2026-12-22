import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { OnlineCounter } from "./online-counter";
import pkg from "../../../package.json";

const FOOTER_VERSION = `v${pkg.version}`;

export async function Footer() {
  const t = await getTranslations("footer");

  const linkClass =
    "inline-flex min-h-[44px] items-center text-sm text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:text-foreground";

  return (
    <footer className="mt-auto">
      {/* Neon gradient separator */}
      <div
        className="h-px"
        style={{
          background:
            "linear-gradient(90deg, transparent, var(--neon-cyan) 30%, var(--neon-pink) 70%, transparent)",
        }}
        aria-hidden="true"
      />

      <div className="bg-arcade-dark/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          {/* Brand */}
          <div className="flex flex-col items-start gap-3">
            <Link
              href="/"
              className="font-pixel text-sm tracking-wider text-primary transition-[filter] duration-[var(--duration-fast)] hover:drop-shadow-[0_0_8px_var(--glow-cyan)]"
            >
              PONG
            </Link>
            <p className="max-w-xs text-sm text-muted-foreground">{t("tagline")}</p>
            <OnlineCounter />
          </div>

          {/* Play links */}
          <nav aria-label={t("sectionPlay")} className="flex flex-col gap-1">
            <p className="mb-2 font-pixel text-[9px] tracking-[0.25em] text-muted-foreground/70">
              {t("sectionPlay").toUpperCase()}
            </p>
            <Link href="/lobby" className={linkClass}>
              {t("lobby")}
            </Link>
            <Link href="/leaderboard" className={linkClass}>
              {t("rankings")}
            </Link>
            <Link href="/tournaments" className={linkClass}>
              {t("tournaments")}
            </Link>
          </nav>

          {/* Project links */}
          <nav aria-label={t("sectionProject")} className="flex flex-col gap-1">
            <p className="mb-2 font-pixel text-[9px] tracking-[0.25em] text-muted-foreground/70">
              {t("sectionProject").toUpperCase()}
            </p>
            <Link href="/privacy" className={linkClass}>
              {t("privacy")}
            </Link>
            <a
              href="https://github.com/besercer/pong-multiplayer"
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              {t("github")}
            </a>
          </nav>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-border/50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 sm:px-6">
            <p className="text-xs text-muted-foreground/70">{t("madeWith")}</p>
            <p className="font-pixel text-[9px] tracking-[0.2em] text-muted-foreground/50">
              {FOOTER_VERSION}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
