"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Globe } from "lucide-react";
import { locales, type Locale } from "@/i18n/config";

const LOCALE_LABELS: Record<Locale, string> = {
  en: "EN",
  de: "DE",
};

function setLocaleCookie(locale: string) {
  document.cookie = `locale=${locale};path=/;max-age=31536000;SameSite=Lax`;
}

export function LocaleSwitcher() {
  const currentLocale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleChange(newLocale: string) {
    setLocaleCookie(newLocale);
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-0.5">
      <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          onClick={() => handleChange(locale)}
          disabled={isPending}
          className={`min-h-[44px] min-w-[44px] rounded px-2 py-1 text-xs font-medium transition-colors ${
            currentLocale === locale
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:text-foreground"
          } ${isPending ? "opacity-50" : ""}`}
          aria-label={LOCALE_LABELS[locale]}
          aria-current={currentLocale === locale ? "true" : undefined}
        >
          {LOCALE_LABELS[locale]}
        </button>
      ))}
    </div>
  );
}
