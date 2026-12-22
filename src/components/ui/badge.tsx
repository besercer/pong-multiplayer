import { type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const VARIANT_STYLES = {
  default: "bg-primary/15 text-neon-cyan border border-primary/30",
  secondary: "bg-secondary text-secondary-foreground",
  outline: "border border-border text-foreground",
  destructive: "bg-destructive/15 text-neon-pink border border-destructive/30",
  success: "bg-success/15 text-neon-green border border-success/30",
  warning: "bg-warning/15 text-neon-yellow border border-warning/30",
  cyan: "bg-neon-cyan/15 text-neon-cyan border border-neon-cyan/30",
  pink: "bg-neon-pink/15 text-neon-pink border border-neon-pink/30",
  purple: "bg-neon-purple/15 text-neon-purple border border-neon-purple/30",
  yellow: "bg-neon-yellow/15 text-neon-yellow border border-neon-yellow/30",
  green: "bg-neon-green/15 text-neon-green border border-neon-green/30",
} as const;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof VARIANT_STYLES;
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium",
        "transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)]",
        VARIANT_STYLES[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Badge, type BadgeProps };
