import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** Карточка в стиле брендбука: radius 12px, мягкая тень, воздух. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-card border border-border bg-card p-4 shadow-soft transition-colors",
        className,
      )}
      {...props}
    />
  );
}

interface SectionTitleProps {
  children: ReactNode;
  action?: ReactNode;
}

export function SectionTitle({ children, action }: SectionTitleProps) {
  return (
    <div className="mb-3 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
        {children}
      </h2>
      {action}
    </div>
  );
}
