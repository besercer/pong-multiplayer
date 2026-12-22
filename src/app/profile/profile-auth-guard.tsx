"use client";

import Link from "next/link";
import { LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function ProfileAuthGuard() {
  const t = useTranslations("profile");

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <Card className="border-primary/20">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <LogIn className="h-7 w-7 text-primary" aria-hidden="true" />
          </div>
          <div>
            <h2 className="mb-2 text-primary">{t("signInRequired")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("signInDescription")}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild>
              <Link href="/register">{t("createAccount")}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/login">{t("signIn")}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
