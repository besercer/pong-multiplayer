import { Gamepad2 } from "lucide-react";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-xl border border-primary/30 bg-arcade-dark p-6 shadow-neon-sm sm:p-8">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 shadow-glow-sm">
            <Gamepad2 className="h-6 w-6 text-primary" aria-hidden="true" />
          </div>
          <h1>{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>

        {children}

        {footer}
      </div>
    </div>
  );
}
