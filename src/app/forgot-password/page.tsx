import type { Metadata } from "next";
import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false },
};

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth.forgotPassword");

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-xl border border-primary/30 bg-arcade-dark p-6 shadow-neon-sm sm:p-8">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 shadow-glow-sm">
            <Gamepad2 className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>
          <h1>{t("title")}</h1>
          <p className="text-center text-sm text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>

        <ForgotPasswordForm />

        <div className="mt-6 text-center text-sm text-muted-foreground">
          {t("rememberPassword")}{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            {t("signIn")}
          </Link>
        </div>
      </div>
    </div>
  );
}
