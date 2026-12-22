import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { AuthLayout } from "@/components/auth/auth-layout";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Login",
  robots: { index: false },
};

export default async function LoginPage() {
  const [session, t] = await Promise.all([
    auth(),
    getTranslations("auth.login"),
  ]);

  if (session?.user) {
    redirect("/lobby");
  }

  return (
    <AuthLayout
      title={t("title")}
      subtitle={t("subtitle")}
      footer={
        <>
          <div className="mt-6 text-center text-sm text-muted-foreground">
            {t("noAccount")}{" "}
            <Link
              href="/register"
              className="font-medium text-primary hover:underline"
            >
              {t("register")}
            </Link>
          </div>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-arcade-dark px-2 text-muted-foreground">{t("or")}</span>
            </div>
          </div>

          <Link
            href="/lobby"
            className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-shadow duration-[var(--duration-fast)] hover:shadow-glow"
          >
            {t("playAsGuest")}
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthLayout>
  );
}
