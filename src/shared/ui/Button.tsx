import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-white hover:bg-primary-strong active:scale-[0.98]",
  secondary:
    "bg-card border border-border text-ink hover:border-primary hover:text-primary active:scale-[0.98]",
  ghost: "bg-transparent text-muted hover:text-ink",
  danger: "bg-danger/10 text-danger hover:bg-danger/20 active:scale-[0.98]",
};

export function Button({
  variant = "primary",
  block = false,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-card px-4 py-2.5 text-sm font-semibold",
        "transition-all duration-200 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        block && "w-full",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

interface BadgeProps {
  children: ReactNode;
  tone?: "primary" | "growth" | "warning" | "danger" | "muted";
  className?: string;
}

const tones: Record<NonNullable<BadgeProps["tone"]>, string> = {
  primary: "bg-primary/10 text-primary",
  growth: "bg-growth/10 text-growth-strong",
  warning: "bg-warning/15 text-warning",
  danger: "bg-danger/10 text-danger",
  muted: "bg-muted/10 text-muted",
};

export function Badge({ children, tone = "primary", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
