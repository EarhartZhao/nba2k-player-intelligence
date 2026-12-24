import type { Meta } from '../types';
import { IconArrowDown, IconArrowUp } from '../icons';

export function nameHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export function initialsOf(name: string): string {
  const tokens = name.replace(/[.'’\-]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length) return '?';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
}

export function Monogram({ name, size = 34, className = '' }: { name: string; size?: number; className?: string }) {
  const hue = nameHue(name);
  return (
    <span
      className={`monogram ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.34),
        background: `linear-gradient(140deg, hsl(${hue} 62% 46%), hsl(${(hue + 42) % 360} 58% 26%))`,
      }}
      aria-hidden
    >
      {initialsOf(name)}
    </span>
  );
}

export function DeltaTag({ delta, compact = false }: { delta: number | null; compact?: boolean }) {
  if (delta == null) return null;
  if (delta === 0) return compact ? null : <span className="delta-tag delta-flat">持平</span>;
  const up = delta > 0;
  return (
    <span className={`delta-tag ${up ? 'delta-up' : 'delta-down'}`} title={`最新评分变化 ${up ? '+' : ''}${delta}`}>
      {up ? <IconArrowUp size={11} /> : <IconArrowDown size={11} />}
      {Math.abs(delta)}
    </span>
  );
}

export function ovrTier(v: number | null): string {
  if (v == null) return 'na';
  if (v >= 95) return 'elite';
  if (v >= 90) return 'great';
  if (v >= 85) return 'good';
  if (v >= 80) return 'solid';
  return 'base';
}

export function OvrChip({ value, delta, size = 'md' }: { value: number | null; delta?: number | null; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`ovr-wrap ovr-${size}`}>
      <span className={`ovr-chip ovr-${ovrTier(value)}`}>{value ?? '—'}</span>
      {delta != null && <DeltaTag delta={delta} compact />}
    </span>
  );
}

export function TierPill({ rank, meta, short = false }: { rank: number; meta: Meta; short?: boolean }) {
  const tier = meta.tiers.find((t) => t.rank === rank);
  if (!tier) return null;
  return (
    <span className="tier-pill" style={{ ['--tier-color' as string]: tier.color }}>
      <i />
      {short ? tier.zh : `${tier.zh} · ${tier.en}`}
    </span>
  );
}

export function CategoryPill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'accent' | 'teal' }) {
  return <span className={`cat-pill cat-${tone}`}>{children}</span>;
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-orbit">
        <span />
        <span />
        <span />
      </div>
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
