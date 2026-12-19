import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { SafetyMark } from "./safety-art";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-3">
      <SafetyMark className="h-11 w-11" />
      {!compact && (
        <span>
          <span className="block text-sm font-semibold tracking-wide">SafeWork</span>
          <span className="block text-xs text-muted">ХАБ зөвлөгөө</span>
        </span>
      )}
    </Link>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-accent text-accent-ink hover:brightness-105",
    ghost: "border border-line bg-transparent text-ink hover:bg-soft",
    danger: "bg-danger text-white hover:brightness-105",
  }[variant];

  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center rounded-2xl px-4 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <input
        className="min-h-12 w-full rounded-2xl border border-line bg-bg px-4 text-ink outline-none ring-accent/40 placeholder:text-muted focus:ring-2"
        {...props}
      />
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function TextArea({
  label,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <textarea
        className="min-h-28 w-full rounded-2xl border border-line bg-bg px-4 py-3 text-ink outline-none ring-accent/40 placeholder:text-muted focus:ring-2"
        {...props}
      />
    </label>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-line bg-elevated/90 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.18)] ${className}`}>{children}</section>;
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "ok" | "warn" | "danger";
}) {
  const styles = {
    neutral: "bg-soft text-muted",
    accent: "bg-accent/15 text-accent",
    ok: "bg-ok/15 text-ok",
    warn: "bg-warn/15 text-warn",
    danger: "bg-danger/15 text-danger",
  }[tone];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>{children}</span>;
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <Card className="text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted">{text}</p>
    </Card>
  );
}

export function statusTone(status: string) {
  if (status === "published") return "ok" as const;
  if (status === "needs_retake" || status === "failed") return "danger" as const;
  if (status === "pending_review" || status === "analyzing") return "warn" as const;
  return "neutral" as const;
}

export function riskTone(risk: string | null | undefined) {
  if (risk === "low") return "ok" as const;
  if (risk === "medium") return "warn" as const;
  if (risk === "high" || risk === "critical") return "danger" as const;
  return "neutral" as const;
}
