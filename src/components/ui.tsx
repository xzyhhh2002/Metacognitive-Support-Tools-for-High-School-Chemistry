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
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800',
  secondary: 'bg-transparent text-ink-900 border border-ink-900 hover:bg-ink-900 hover:text-paper',
  ghost: 'text-ink-600 hover:text-brand-700 hover:underline underline-offset-4',
  dark: 'bg-ink-900 text-paper hover:bg-ink-800',
  danger: 'bg-transparent text-red-800 border border-red-300 hover:bg-red-50',
  soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
};

const SIZE: Record<Size, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2',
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
        'inline-flex items-center justify-center font-sans font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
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
          <div className="kicker mb-2">{eyebrow}</div>
        )}
        <h2 className="font-serif text-[26px] leading-tight text-ink-900 sm:text-[30px]">{title}</h2>
        {desc && <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-ink-500">{desc}</p>}
      </div>
      {right}
    </div>
  );
}

/* -------------------------------- Badge ------------------------------- */

type Tone = 'good' | 'warn' | 'bad' | 'muted' | 'info';

const TONE: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  warn: 'bg-amber-50 text-amber-900 border-amber-300',
  bad: 'bg-rose-50 text-rose-800 border-rose-300',
  muted: 'bg-transparent text-ink-500 border-line',
  info: 'bg-brand-50 text-brand-800 border-brand-200',
};

export function Badge({ tone = 'muted', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border px-2 py-0.5 font-sans text-[11.5px] font-medium whitespace-nowrap',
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
    <div className={cn('border-l-2 px-4 py-3 text-[13.5px] leading-relaxed', bg, className)} {...rest}>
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
        'w-full resize-y border border-line bg-[#FCFAF5] px-3.5 py-3 font-serif text-[15px] leading-relaxed text-ink-900 placeholder:font-sans placeholder:text-[13px] placeholder:text-ink-400',
        'transition-colors focus:border-brand-600 focus:outline-none',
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
      <div className="w-full max-w-lg animate-fade-up border border-line bg-[#FCFAF5] p-6">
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