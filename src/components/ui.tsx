import type { ButtonHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { useEffect } from 'react';
import { IconCheck } from './icons';

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------- Button ------------------------------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'dark' | 'danger' | 'soft';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-[0_6px_16px_-8px_rgba(26,100,224,0.9)]',
  secondary: 'bg-white text-ink-700 border border-line hover:border-brand-300 hover:text-brand-700',
  ghost: 'text-ink-500 hover:bg-brand-50 hover:text-brand-700',
  dark: 'bg-brand-950 text-white hover:bg-brand-900',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
};

const SIZE: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm rounded-xl gap-1.5',
  md: 'h-11 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-6 text-base rounded-xl gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* -------------------------------- Card -------------------------------- */

export function Card({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card', className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  desc,
  right,
}: {
  eyebrow?: string;
  title: string;
  desc?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        {eyebrow && (
          <div className="mb-1.5 text-xs font-medium uppercase tracking-[0.14em] text-brand-500">
            {eyebrow}
          </div>
        )}
        <h2 className="text-xl font-semibold tracking-tight text-ink-900 sm:text-[22px]">{title}</h2>
        {desc && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-500">{desc}</p>}
      </div>
      {right}
    </div>
  );
}

/* -------------------------------- Badge ------------------------------- */

type Tone = 'good' | 'warn' | 'bad' | 'muted' | 'info';

const TONE: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warn: 'bg-amber-50 text-amber-700 border-amber-200',
  bad: 'bg-rose-50 text-rose-700 border-rose-200',
  muted: 'bg-slate-50 text-slate-500 border-slate-200',
  info: 'bg-brand-50 text-brand-700 border-brand-200',
};

export function Badge({ tone = 'muted', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------- Callout ------------------------------ */

export function Callout({
  tone = 'info',
  title,
  children,
  icon,
  className,
  ...rest
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'children'>) {
  const bg =
    tone === 'warn'
      ? 'bg-amber-50/70 border-amber-200/80'
      : tone === 'bad'
        ? 'bg-rose-50/70 border-rose-200/80'
        : tone === 'good'
          ? 'bg-emerald-50/70 border-emerald-200/80'
          : 'bg-brand-50/70 border-brand-200/70';
  return (
    <div className={cn('rounded-xl border px-4 py-3 text-sm leading-relaxed', bg, className)} {...rest}>
      {(title || icon) && (
        <div className="mb-1 flex items-center gap-2 font-medium text-ink-800">
          {icon}
          {title}
        </div>
      )}
      <div className="text-ink-600">{children}</div>
    </div>
  );
}

/* -------------------------------- Field ------------------------------- */

export function Field({
  label,
  hint,
  htmlFor,
  children,
  required,
  right,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
  right?: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <label className="label" htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-1 text-rose-500">*</span>}
        </label>
        {right}
      </div>
      {children}
      {hint && <p className="mt-1.5 hint">{hint}</p>}
    </div>
  );
}

export function TextArea({
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full resize-y rounded-xl border border-line bg-white px-3.5 py-3 text-sm leading-relaxed text-ink-800 placeholder:text-ink-500/60',
        'transition-colors focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100',
        className,
      )}
      {...rest}
    />
  );
}

/* -------------------------------- Modal ------------------------------- */

export function Modal({
  open,
  title,
  children,
  onClose,
  footer,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-950/30 p-0 backdrop-blur-[2px] sm:items-center sm:p-6">
      <div className="w-full max-w-lg animate-fade-up rounded-t-2xl bg-white p-6 shadow-lift sm:rounded-2xl">
        <h3 className="text-lg font-semibold text-ink-900">{title}</h3>
        <div className="mt-3 text-sm leading-relaxed text-ink-600">{children}</div>
        <div className="mt-6 flex justify-end gap-2">{footer}</div>
      </div>
    </div>
  );
}

/* ------------------------------- Progress ----------------------------- */

export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-brand-100/80', className)}>
      <div
        className="h-full rounded-full bg-brand-500 transition-[width] duration-500"
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

/* -------------------------------- Misc -------------------------------- */

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600',
        className,
      )}
    />
  );
}

export function CheckItem({ children, done }: { children: ReactNode; done?: boolean }) {
  return (
    <div className="flex gap-2 text-sm text-ink-600">
      <span
        className={cn(
          'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
          done ? 'border-emerald-300 bg-emerald-50 text-emerald-600' : 'border-line bg-white text-transparent',
        )}
      >
        <IconCheck width={11} height={11} strokeWidth={3} />
      </span>
      <span>{children}</span>
    </div>
  );
}

export function Stat({
  label,
  value,
  suffix,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  suffix?: string;
  tone?: 'default' | 'over' | 'under' | 'even';
}) {
  const color =
    tone === 'over' ? 'text-rose-600' : tone === 'under' ? 'text-amber-600' : tone === 'even' ? 'text-emerald-600' : 'text-ink-900';
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3">
      <div className="text-xs text-ink-500">{label}</div>
      <div className={cn('mt-1 flex items-baseline gap-1 text-2xl font-semibold tracking-tight', color)}>
        {value}
        {suffix && <span className="text-xs font-normal text-ink-500">{suffix}</span>}
      </div>
    </div>
  );
}