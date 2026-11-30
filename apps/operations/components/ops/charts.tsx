'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Locale } from '@kora/api-client';
import { number } from './ui';

export type FlowDay = { date: string; in: number; out: number };

function niceMax(value: number) {
  if (value <= 0) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  const ratio = value / step;
  return (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 4 ? 4 : ratio <= 5 ? 5 : 10) * step;
}

/** Monotone cubic interpolation: smooth like the reference, never overshoots below zero. */
function smooth(points: [number, number][]) {
  if (points.length < 2) return points.length ? `M${points[0][0]},${points[0][1]}` : '';
  const n = points.length,
    dx: number[] = [],
    slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push((points[i + 1][1] - points[i][1]) / dx[i]);
  }
  const t = [slope[0]];
  for (let i = 1; i < n - 1; i++)
    t.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  t.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / slope[i],
      b = t[i + 1] / slope[i],
      h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * slope[i];
      t[i + 1] = k * b * slope[i];
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i],
      [x1, y1] = points[i + 1],
      h = dx[i] / 3;
    d += `C${x0 + h},${y0 + t[i] * h} ${x1 - h},${y1 - t[i + 1] * h} ${x1},${y1}`;
  }
  return d;
}

function shortDate(date: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));
}

export function FlowChart({ days, locale }: { days: FlowDay[]; locale: Locale }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640),
    [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, entry.contentRect.width)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const fr = locale === 'fr';
  const height = 250,
    left = 44,
    right = 28,
    top = 14,
    bottom = 30;
  const plotW = width - left - right,
    plotH = height - top - bottom;
  const max = niceMax(Math.max(0, ...days.map((d) => Math.max(d.in, d.out))));
  const x = (i: number) => left + (days.length < 2 ? plotW / 2 : (i / (days.length - 1)) * plotW);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const series = (key: 'in' | 'out') => days.map((d, i) => [x(i), y(d[key])] as [number, number]);
  const line = (key: 'in' | 'out') => smooth(series(key));
  const area = (key: 'in' | 'out') =>
    line(key) + `L${x(days.length - 1)},${top + plotH}L${x(0)},${top + plotH}Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(plotW / 90))));
  function pick(event: PointerEvent<SVGRectElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHover(Math.min(days.length - 1, Math.max(0, Math.round(ratio * (days.length - 1)))));
  }
  function key(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const current = hover ?? days.length - 1;
    setHover(
      Math.min(days.length - 1, Math.max(0, current + (event.key === 'ArrowRight' ? 1 : -1))),
    );
  }
  const active = hover == null ? null : days[hover];
  const tipLeft = hover == null ? 0 : Math.min(Math.max(x(hover) - 80, 0), width - 168);
  return (
    <div className="bo-chart" ref={box}>
      <svg
        width={width}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={
          fr
            ? 'Entrées et sorties de stock par jour. Flèches gauche et droite pour parcourir les jours.'
            : 'Stock in and out per day. Use left and right arrows to browse days.'
        }
        onKeyDown={key}
        onBlur={() => setHover(null)}
      >
        <defs>
          <linearGradient id="bo-fill-in" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--viz-in)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--viz-in)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bo-fill-out" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--viz-out)" stopOpacity="0.12" />
            <stop offset="1" stopColor="var(--viz-out)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} className="bo-grid" />
            <text x={left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="bo-axis">
              {t >= 1000 ? number(t / 1000, locale) + 'k' : number(t, locale)}
            </text>
          </g>
        ))}
        {days.map((d, i) =>
          (days.length - 1 - i) % every === 0 ? (
            <text key={d.date} x={x(i)} y={height - 8} textAnchor="middle" className="bo-axis">
              {shortDate(d.date, locale)}
            </text>
          ) : null,
        )}
        <path d={area('in')} fill="url(#bo-fill-in)" />
        <path d={area('out')} fill="url(#bo-fill-out)" />
        <path d={line('in')} className="bo-line is-in" />
        <path d={line('out')} className="bo-line is-out" />
        {active && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={top} y2={top + plotH} className="bo-crosshair" />
            <circle cx={x(hover)} cy={y(active.in)} r="5" className="bo-dot is-in" />
            <circle cx={x(hover)} cy={y(active.out)} r="5" className="bo-dot is-out" />
          </g>
        )}
        <rect
          x={left}
          y={top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={pick}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {active && hover != null && (
        <div className="bo-tooltip" style={{ left: tipLeft, top: 6 }} role="status">
          <p>{shortDate(active.date, locale)}</p>
          <p>
            <span className="bo-key is-in" /> {fr ? 'Entrées' : 'In'}
            <strong>{number(active.in, locale)}</strong>
          </p>
          <p>
            <span className="bo-key is-out" /> {fr ? 'Sorties' : 'Out'}
            <strong>{number(active.out, locale)}</strong>
          </p>
        </div>
      )}
    </div>
  );
}

export type Slice = { label: string; count: number };

export function Donut({
  slices,
  total,
  caption,
  locale,
}: {
  slices: Slice[];
  total: number;
  caption: string;
  locale: Locale;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const size = 188,
    stroke = 30,
    r = (size - stroke) / 2,
    c = 2 * Math.PI * r,
    gap = slices.length > 1 ? 3 : 0;
  let offset = 0;
  const sum = slices.reduce((s, x) => s + x.count, 0) || 1;
  const pct = (count: number) => Math.round((count / sum) * 100);
  return (
    <div className="bo-donut">
      <div className="bo-donut-figure">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={caption}
        >
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {slices.map((slice, i) => {
              const length = (slice.count / sum) * c;
              const dash = Math.max(0, length - gap);
              const el = (
                <circle
                  key={slice.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  strokeWidth={hover === i ? stroke + 4 : stroke}
                  stroke={`var(--viz-${i < 4 ? i + 1 : 'other'})`}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                />
              );
              offset += length;
              return el;
            })}
          </g>
        </svg>
        <div className="bo-donut-center">
          {hover == null ? (
            <>
              <strong>{number(total, locale)}</strong>
              <span>{caption}</span>
            </>
          ) : (
            <>
              <strong>{pct(slices[hover].count)} %</strong>
              <span>{slices[hover].label}</span>
            </>
          )}
        </div>
      </div>
      <ul className="bo-legend">
        {slices.map((slice, i) => (
          <li
            key={slice.label}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            data-active={hover === i || undefined}
          >
            <span
              className="bo-swatch"
              style={{ background: `var(--viz-${i < 4 ? i + 1 : 'other'})` }}
            />
            <span className="bo-legend-label">{slice.label}</span>
            <strong>{pct(slice.count)} %</strong>
            <span className="bo-muted">({number(slice.count, locale)})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
