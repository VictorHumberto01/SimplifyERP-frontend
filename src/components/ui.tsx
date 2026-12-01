import { Loader2 } from "lucide-react";

/** Campo sem largura definida — para usar com uma largura fixa (ex.: `w-36`). */
export const inputBaseClass =
  "rounded-xl bg-stone-950 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-stone-500 focus:outline-none focus:border-amber-500 transition-colors disabled:opacity-60";

export const inputClass = `w-full ${inputBaseClass}`;

export const labelClass = "block text-xs font-semibold uppercase tracking-wider text-stone-300 mb-1.5";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold",
  secondary: "bg-white/10 hover:bg-white/15 text-paper font-semibold",
  ghost: "text-stone-300 hover:text-paper hover:bg-white/5",
  danger: "bg-red-500/10 hover:bg-red-500/20 text-red-300 font-semibold",
};

export function Button({
  variant = "primary",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
      <div>
        <h1 className="font-display text-3xl mb-2">{title}</h1>
        {description && <p className="text-stone-400 text-sm max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-2xl bg-stone-900/90 border border-white/10 ${className}`}>{children}</div>;
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-red-400">
      {message}
    </p>
  );
}
