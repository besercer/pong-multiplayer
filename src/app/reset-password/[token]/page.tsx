import type { Metadata } from "next";
import { Gamepad2 } from "lucide-react";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Reset Password",
  robots: { index: false },
};

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-xl border border-primary/30 bg-arcade-dark p-6 shadow-neon-sm sm:p-8">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 shadow-glow-sm">
            <Gamepad2 className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>
          <h1>Set new password</h1>
          <p className="text-sm text-muted-foreground">
            Enter your new password below
          </p>
        </div>

        <ResetPasswordForm token={token} />
      </div>
    </div>
  );
}
