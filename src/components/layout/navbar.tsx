import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/user-menu";
import { MobileNav } from "@/components/layout/mobile-nav";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";

export async function Navbar() {
  const [session, t] = await Promise.all([auth(), getTranslations("nav")]);

  return (
    <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-lg">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Pixel Logo */}
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center font-[family-name:var(--font-pixel)] text-sm tracking-wider text-primary transition-[text-shadow] duration-[var(--duration-fast)] hover:drop-shadow-[0_0_8px_var(--glow-cyan)]"
        >
          {t("logo")}
        </Link>

        {/* Desktop Nav */}
        <div className="hidden items-center gap-4 md:flex">
          {/* Nav Links */}
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/lobby">{t("lobby")}</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/leaderboard">{t("rankings")}</Link>
            </Button>
          </div>

          {/* Separator */}
          <div className="h-4 w-px bg-border" aria-hidden="true" />

          {/* Actions */}
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            {session?.user ? (
              <UserMenu name={session.user.name ?? "Player"} />
            ) : (
              <Button variant="ghost" size="sm" asChild>
                <Link href="/login">{t("signIn")}</Link>
              </Button>
            )}
            <Button size="sm" asChild>
              <Link href="/lobby">{t("play")}</Link>
            </Button>
          </div>
        </div>

        {/* Mobile Nav */}
        <MobileNav>
          {session?.user ? (
            <UserMenu name={session.user.name ?? "Player"} />
          ) : (
            <Button variant="ghost" size="md" asChild className="justify-start">
              <Link href="/login">{t("signIn")}</Link>
            </Button>
          )}
        </MobileNav>
      </nav>

      {/* Neon hairline — mirrors the footer separator, at lower intensity */}
      <div
        className="h-px opacity-40"
        style={{
          background:
            "linear-gradient(90deg, transparent, var(--neon-cyan) 30%, var(--neon-pink) 70%, transparent)",
        }}
        aria-hidden="true"
      />
    </header>
  );
}
