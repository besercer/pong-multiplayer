"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";

interface MobileNavProps {
  children: React.ReactNode;
}

export function MobileNav({ children }: MobileNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const t = useTranslations("nav");

  // Close on ESC key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen]);

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? t("closeMenu") : t("openMenu")}
        aria-expanded={isOpen}
        className="h-11 w-11"
      >
        {isOpen ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Menu className="h-5 w-5" aria-hidden="true" />
        )}
      </Button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 top-16 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-in panel */}
      <div
        className={`fixed right-0 top-16 z-50 h-[calc(100dvh-4rem)] w-64 border-l border-border bg-card transition-transform duration-[var(--duration-normal)] ease-[var(--ease-out)] ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <nav className="flex flex-col gap-2 p-4" onClick={() => setIsOpen(false)}>
          <Button variant="ghost" size="md" asChild className="justify-start">
            <Link href="/lobby">{t("lobby")}</Link>
          </Button>
          <Button variant="ghost" size="md" asChild className="justify-start">
            <Link href="/leaderboard">{t("rankings")}</Link>
          </Button>
          <div className="my-2 border-t border-border" />
          {children}
          <div className="my-2 border-t border-border" />
          <div onClick={(e) => e.stopPropagation()}>
            <LocaleSwitcher />
          </div>
          <div className="my-2 border-t border-border" />
          <Button size="md" asChild>
            <Link href="/lobby">{t("play")}</Link>
          </Button>
        </nav>
      </div>
    </div>
  );
}
