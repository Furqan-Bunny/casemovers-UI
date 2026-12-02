import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Inline loader for buttons and small spots. Size it like an icon (h-4 w-4);
 * it takes the current text colour. Drop-in replacement for a spinning icon.
 */
export function Loader({ className, style, label = 'Loading' }: { className?: string; style?: React.CSSProperties; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn('cm-dots h-4 w-4', className)} style={style}>
      <span />
      <span />
      <span />
    </span>
  );
}

/**
 * Brand loader: the CaseMovers mark assembles itself. The teal folder and the navy
 * speech bubble slide together, the white cross pops in, then they part and repeat.
 * Use for page, panel and section loading.
 */
export function BrandLoader({
  label = 'Loading',
  hint,
  size = 'md',
  tone = 'light',
  className,
}: {
  label?: string | null;
  hint?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const px = size === 'sm' ? 32 : size === 'lg' ? 64 : 48;
  return (
    <div role="status" aria-live="polite" className={cn('cm-loader', tone === 'dark' && 'on-dark', className)}>
      <svg className="cm-mark" viewBox="0 0 100 120" style={{ ['--cm-size' as string]: `${px}px` }} aria-hidden>
        <path className="folder" d="M18 10H52V6Q52 2 56 2H82Q86 2 86 6V92H18Z" />
        <path className="bubble" d="M2 24H68V104H30L10 120V104H2Z" />
        <path className="cross" d="M36 26H58V46H80V68H58V88H36V68H14V46H36Z" />
      </svg>
      {label && <p className="cm-loader-label">{label}</p>}
      {hint && <div className="-mt-2 text-xs text-muted-foreground">{hint}</div>}
      {!label && <span className="sr-only">Loading</span>}
    </div>
  );
}

/** Centred brand loader that fills a panel or the page body. */
export function LoaderPanel({ label, hint, className, minHeight = '50vh' }: { label?: string; hint?: React.ReactNode; className?: string; minHeight?: string }) {
  return (
    <div className={cn('flex w-full items-center justify-center', className)} style={{ minHeight }}>
      <BrandLoader label={label} hint={hint} />
    </div>
  );
}

/** Full-screen loader (auth checks, first app load). */
export function FullScreenLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      <BrandLoader label={label} size="lg" />
    </div>
  );
}
