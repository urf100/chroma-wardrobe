/** Kleine, wiederverwendbare Bausteine der Oberfläche. */
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, X, Check, Copy } from 'lucide-react';
import { t } from '@/i18n';
import type { FitRating } from '@/domain/color';
import { readableOn } from '@/domain/color';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink/90',
  accent: 'bg-accent text-accent-ink hover:brightness-95',
  secondary: 'bg-card text-ink ring-1 ring-line hover:bg-sand',
  ghost: 'text-ink hover:bg-ink/5',
};

export function Button({
  variant = 'primary', size = 'md', className, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'h-9 px-4 text-sm' : size === 'lg' ? 'h-14 px-7 text-base' : 'h-11 px-5 text-[15px]',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function ButtonLink({ to, variant = 'primary', size = 'md', className, children }: { to: string; variant?: Variant; size?: 'sm' | 'md' | 'lg'; className?: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.98]',
        size === 'sm' ? 'h-9 px-4 text-sm' : size === 'lg' ? 'h-14 px-7 text-base' : 'h-11 px-5 text-[15px]',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx('grid size-11 place-items-center rounded-full transition hover:bg-ink/5 active:scale-95', className)}
    >
      {children}
    </button>
  );
}

export function Card({ className, children, as: As = 'div' }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' }) {
  return <As className={cx('rounded-card bg-card shadow-card', className)}>{children}</As>;
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main id="main" className={cx('mx-auto w-full max-w-2xl px-5 pb-32 pt-4 animate-rise', className)}>{children}</main>;
}

export function PageHeader({ title, kicker, back, actions, children }: { title: ReactNode; kicker?: ReactNode; back?: boolean | string; actions?: ReactNode; children?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="mb-6">
      <div className="flex min-h-11 items-center justify-between gap-2">
        {back ? (
          <IconButton label={t('nav.back')} className="-ml-3" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}>
            <ChevronLeft className="size-6" />
          </IconButton>
        ) : <span />}
        <div className="flex items-center gap-1">{actions}</div>
      </div>
      {kicker && <p className="mt-2 text-sm font-medium text-muted">{kicker}</p>}
      <h1 className="mt-1 text-[2.4rem] font-medium sm:text-5xl">{title}</h1>
      {children && <div className="mt-3 text-[15px] leading-relaxed text-muted">{children}</div>}
    </header>
  );
}

export function Section({ title, action, children, className, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={cx('mt-10', className)} aria-labelledby={id}>
      {(title || action) && (
        <div className="mb-4 flex items-end justify-between gap-4">
          {title && <h2 id={id} className="text-2xl font-medium">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Chip({ active, onClick, children, className, ...rest }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      {...rest}
      className={cx(
        'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition active:scale-95',
        active ? 'bg-ink text-white' : 'bg-card text-ink ring-1 ring-line hover:bg-sand',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-full bg-sand p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('h-9 whitespace-nowrap rounded-full px-4 text-sm font-medium transition', value === o.value ? 'bg-card text-ink shadow-card' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Farbfeld mit Name und Hex-Wert (auch für farbenblinde Menschen lesbar). */
export function Swatch({ hex, name, size = 'md', copy, className }: { hex: string; name: string; size?: 'sm' | 'md' | 'lg'; copy?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const dim = size === 'sm' ? 'h-14' : size === 'lg' ? 'h-28' : 'h-20';
  const content = (
    <>
      <span className={cx('block w-full rounded-2xl ring-1 ring-inset ring-black/5', dim)} style={{ background: hex }} />
      <span className="mt-2 block truncate text-[13px] font-medium leading-tight">{name}</span>
      <span className="flex items-center gap-1 font-mono text-[11px] uppercase text-muted">
        {hex}
        {copy && (copied ? <Check className="size-3" aria-hidden /> : <Copy className="size-3 opacity-50" aria-hidden />)}
      </span>
    </>
  );
  if (!copy) return <div className={cx('min-w-0', className)}>{content}</div>;
  return (
    <button
      type="button"
      className={cx('min-w-0 text-left', className)}
      aria-label={`${name}, ${hex}. ${t('common.copy')}`}
      onClick={() => {
        navigator.clipboard?.writeText(hex).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      {content}
    </button>
  );
}

/** Kleiner Farbpunkt mit Text daneben. */
export function ColorDot({ hex, name, className }: { hex: string; name?: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <span className="size-4 shrink-0 rounded-full ring-1 ring-inset ring-black/10" style={{ background: hex }} aria-hidden />
      {name && <span>{name} <span className="font-mono text-[11px] text-muted">{hex}</span></span>}
    </span>
  );
}

export function FitBadge({ rating, className }: { rating: FitRating; className?: string }) {
  const style = rating === 'perfect' ? 'bg-good-soft text-good' : rating === 'ok' ? 'bg-okay-soft text-okay' : 'bg-bad-soft text-bad';
  const icon = rating === 'perfect' ? '●' : rating === 'ok' ? '◐' : '○';
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', style, className)}>
      <span aria-hidden>{icon}</span>
      {t(`fit.${rating}`)}
    </span>
  );
}

/** Bottom-Sheet auf Basis von <dialog> (Fokus und Escape-Taste inklusive). */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className={cx(
        'm-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[2rem] bg-paper p-0 text-ink backdrop:bg-ink/40 backdrop:backdrop-blur-sm sm:m-auto sm:rounded-[2rem]',
        wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
      )}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col animate-rise">
          <div className="flex items-center justify-between gap-4 px-5 pb-2 pt-4">
            <h2 className="text-2xl font-medium">{title}</h2>
            <IconButton label={t('nav.close')} onClick={onClose} className="-mr-2">
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="overflow-y-auto px-5 pb-8 safe-bottom">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-sand">{icon}</div>}
      <p className="font-display text-xl">{title}</p>
      {text && <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} className="h-1.5 w-full overflow-hidden rounded-full bg-sand">
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  );
}

export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('rounded-2xl bg-sand px-4 py-3 text-[13px] leading-relaxed text-muted', className)}>{children}</p>;
}

/** Fließender Farbverlauf aus Palettenfarben (dekorativ). */
export function ColorMesh({ colors, className, animated }: { colors: string[]; className?: string; animated?: boolean }) {
  const c = [...colors, ...colors, ...colors].slice(0, 5);
  return (
    <div aria-hidden className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute inset-0" style={{ background: c[4] }} />
      {c.slice(0, 4).map((col, i) => (
        <div
          key={i}
          className={cx('absolute size-[70%] rounded-full blur-3xl', animated && 'animate-float')}
          style={{
            background: col,
            left: ['-15%', '45%', '-10%', '40%'][i],
            top: ['-20%', '-15%', '45%', '40%'][i],
            animationDelay: `${i * -3.5}s`,
            opacity: 0.9,
          }}
        />
      ))}
    </div>
  );
}

export function TextOn({ bg, children, className }: { bg: string; children: ReactNode; className?: string }) {
  return <span className={className} style={{ color: readableOn(bg) }}>{children}</span>;
}
