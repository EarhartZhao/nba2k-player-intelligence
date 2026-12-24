import type { Range } from '../types';

interface Props {
  min: number;
  max: number;
  step?: number;
  value: Range;
  onChange: (v: Range) => void;
  format?: (n: number) => string;
  label?: string;
  id?: string;
}

export default function RangeSlider({ min, max, step = 1, value, onChange, format = String, label }: Props) {
  const [lo, hi] = value;
  const span = Math.max(max - min, 1);
  const lp = ((lo - min) / span) * 100;
  const rp = ((hi - min) / span) * 100;
  const setLo = (v: number) => onChange([Math.min(v, hi), hi]);
  const setHi = (v: number) => onChange([lo, Math.max(v, lo)]);
  return (
    <div className="range-control" aria-label={label}>
      <div className="range-values">
        <span className="range-val">{format(lo)}</span>
        <span className="range-dash">—</span>
        <span className="range-val">{format(hi)}</span>
      </div>
      <div className="range-slider">
        <div className="range-rail" />
        <div className="range-fill" style={{ left: `${lp}%`, width: `${Math.max(rp - lp, 0)}%` }} />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={lo}
          aria-label={`${label ?? ''}最小值`}
          onChange={(e) => setLo(Number(e.target.value))}
          style={{ zIndex: lo === hi ? 4 : 3 }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={hi}
          aria-label={`${label ?? ''}最大值`}
          onChange={(e) => setHi(Number(e.target.value))}
          style={{ zIndex: 5 }}
        />
      </div>
    </div>
  );
}
