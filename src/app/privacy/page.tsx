import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("pageTitle") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Button variant="ghost" size="md" className="mb-6" asChild>
        <Link href="/">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("back")}
        </Link>
      </Button>

      <article className="prose prose-invert max-w-none">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("pageTitle")}</h1>
        <p className="text-muted-foreground">{t("lastUpdated")}</p>

        <section className="mt-8 space-y-6">
          <div>
            <h2 className="text-xl font-semibold">{t("section1Title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              <strong>{t("section1Registered")}</strong> {t("section1RegisteredText")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              <strong>{t("section1Anonymous")}</strong> {t("section1AnonymousText")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              <strong>{t("section1Game")}</strong> {t("section1GameText")}
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section2Title")}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-6 text-sm text-muted-foreground">
              <li>{t("section2Item1")}</li>
              <li>{t("section2Item2")}</li>
              <li>{t("section2Item3")}</li>
            </ul>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("section2NoSell")}
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section3Title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("section3Text")}
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section4Title")}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-6 text-sm text-muted-foreground">
              <li>
                <strong>{t("section4Access")}</strong> {t("section4AccessText")}{" "}
                <Link href="/profile" className="text-primary underline">
                  {t("section4AccessLink")}
                </Link>
              </li>
              <li>
                <strong>{t("section4Deletion")}</strong> {t("section4DeletionText")}
              </li>
              <li>
                <strong>{t("section4Portability")}</strong> {t("section4PortabilityText")}
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section5Title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("section5Text")}
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section6Title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("section6Text")}
            </p>
          </div>

          <div>
            <h2 className="text-xl font-semibold">{t("section7Title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("section7Text")}{" "}
              <a
                href="https://github.com/besercer/pong-multiplayer"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                {t("section7Link")}
              </a>
              .
            </p>
          </div>
        </section>
      </article>
    </div>
  );
}
