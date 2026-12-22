"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("notFound");

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-8 text-center">
      <Image
        src="/404-arcade.png"
        alt={t("imageAlt")}
        width={800}
        height={800}
        priority
        className="mb-2 h-auto w-44 select-none [mask-image:radial-gradient(closest-side,black_55%,transparent_98%)] sm:w-60"
      />

      {/* Large 404 in pixel font */}
      <h1
        className="mb-4 font-[family-name:var(--font-pixel)] text-6xl text-primary sm:text-8xl"
        aria-label={t("title")}
      >
        404
      </h1>

      {/* Decorative divider */}
      <div className="mb-6 h-1 w-24 rounded-full bg-gradient-to-r from-cyan-400 to-pink-500" />

      <p className="mb-2 font-[family-name:var(--font-pixel)] text-sm tracking-wide text-muted-foreground sm:text-base">
        {t("heading")}
      </p>

      <p className="mb-8 max-w-md text-sm text-muted-foreground">
        {t("description")}
      </p>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild>
          <Link href="/lobby">{t("goToLobby")}</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">{t("goHome")}</Link>
        </Button>
      </div>
    </div>
  );
}
