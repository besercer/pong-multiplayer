import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { AuthLayout } from "@/components/auth/auth-layout";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Register",
  robots: { index: false },
};

export default async function RegisterPage() {
  const [session, t] = await Promise.all([
    auth(),
    getTranslations("auth.register"),
  ]);

  if (session?.user) {
    redirect("/lobby");
  }

  return (
    <AuthLayout
      title={t("title")}
      subtitle={t("subtitle")}
      footer={
        <div className="mt-6 text-center text-sm text-muted-foreground">
          {t("hasAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline"
          >
            {t("signIn")}
          </Link>
        </div>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}
