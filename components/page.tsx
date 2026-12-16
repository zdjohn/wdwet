import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  aside,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow === undefined ? null : <p className="text-sm text-muted-foreground">{eyebrow}</p>}
        <h1 className="text-3xl leading-tight font-bold sm:text-4xl">{title}</h1>
        {subtitle === undefined ? null : (
          <p className="text-base text-muted-foreground sm:text-lg">{subtitle}</p>
        )}
      </div>
      {aside}
    </header>
  );
}

export function Panel({
  title,
  hint,
  children,
  className,
  id,
  tone = "plain",
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  id?: string;
  tone?: "plain" | "accent";
}) {
  return (
    <section
      id={id}
      aria-label={title}
      className={cn(
        "flex scroll-mt-6 flex-col gap-4 rounded-2xl p-5 sm:p-6",
        tone === "accent" ? "bg-accent" : "border bg-card",
        className,
      )}
    >
      {title === undefined ? null : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className={cn("text-xl font-bold", tone === "accent" && "text-accent-foreground")}>{title}</h2>
          {hint === undefined ? null : <span className="text-sm text-muted-foreground">{hint}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Chip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warning" | "accent" | "highlight";
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-sm",
        tone === "neutral" && "bg-muted text-foreground",
        tone === "warning" && "bg-destructive-soft font-semibold text-destructive",
        tone === "accent" && "bg-accent font-semibold text-accent-foreground",
        tone === "highlight" && "bg-highlight font-semibold text-highlight-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function StepBadge({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-muted px-3 py-1.5 text-sm text-foreground">{children}</span>;
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed bg-card p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="flex flex-col gap-3 text-muted-foreground">{children}</div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <div className="h-10 w-2/3 max-w-sm rounded-lg bg-muted" />
      <div className="h-40 rounded-2xl border bg-card" />
      <div className="h-56 rounded-2xl border bg-card" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
