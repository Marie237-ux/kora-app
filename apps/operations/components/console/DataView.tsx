'use client';
import { useState, type ReactNode } from 'react';
import type { Locale } from '@kora/api-client';
import { formatXaf } from '@kora/design-tokens';
import { Badge, dateTime } from '../ops/ui';
import { fieldLabel, statusKeys, valueLabel, valueTone } from './labels';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const isoDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const moneyKey =
  /(amount|total|price|cost|revenue|balance|fee|subtotal|discount|refunds?$|paid$|due$|debit|credit|contribution|budget|limit|value|subsidies|collected|outstanding)/i;
const notMoney =
  /(points|count|quantity|percent|basis_points|rate|days|version|_id$|^id$|limit_reached)/i;

export function isLocalized(value: unknown): value is { fr: string | null; en: string | null } {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    'fr' in value &&
    'en' in value
  );
}

export function scalar(key: string, value: Json | undefined, locale: Locale): ReactNode {
  const fr = locale === 'fr';
  if (value === null || value === undefined || value === '')
    return <span className="bo-muted">—</span>;
  if (typeof value === 'boolean') return value ? (fr ? 'Oui' : 'Yes') : fr ? 'Non' : 'No';
  if (isLocalized(value)) return value[locale] || value.fr || value.en || '—';
  if (typeof value === 'number') {
    if (moneyKey.test(key) && !notMoney.test(key))
      return <span className="bo-num">{formatXaf(value, locale)}</span>;
    return <span className="bo-num">{value.toLocaleString(fr ? 'fr-FR' : 'en-US')}</span>;
  }
  if (typeof value === 'string') {
    if (statusKeys.test(key) && /^[a-z_]+$/.test(value))
      return <Badge tone={valueTone(value)}>{valueLabel(value, locale)}</Badge>;
    if (isoDateTime.test(value))
      return <span className="bo-nowrap">{dateTime(value, locale)}</span>;
    if (isoDate.test(value))
      return <span className="bo-nowrap">{dateTime(value + 'T12:00:00Z', locale, false)}</span>;
    if (/^-?\d+$/.test(value) && moneyKey.test(key) && !notMoney.test(key))
      return <span className="bo-num">{formatXaf(value, locale)}</span>;
    if (uuid.test(value))
      return (
        <span className="bo-code" title={value}>
          {value.slice(0, 8)}
        </span>
      );
    if (value.startsWith('/api/v1/'))
      return (
        <a href={value} target="_blank" rel="noreferrer">
          {fr ? 'Ouvrir' : 'Open'}
        </a>
      );
    return value;
  }
  return null;
}

const primary = /^(number|reference|name|title|label|code|sku|public_name|order_number|product)$/;
const last = /^(status|state)$/;

/** Columns worth showing for a list of records: readable scalars first, statuses last. */
export function columnsFor(rows: Record<string, Json>[], max = 7) {
  const keys = new Map<string, number>();
  for (const row of rows.slice(0, 30))
    for (const [k, v] of Object.entries(row ?? {})) {
      const simple = v === null || typeof v !== 'object' || isLocalized(v);
      if (simple) keys.set(k, (keys.get(k) ?? 0) + (v === null || v === '' ? 0 : 1));
    }
  const hasReadable = [...keys.keys()].some((k) => primary.test(k));
  const candidates = [...keys.entries()]
    .filter(([k, filled]) => filled > 0 || primary.test(k))
    .map(([k]) => k)
    .filter((k) => k !== 'version' && !(k === 'id' && hasReadable))
    .filter((k) => !(k.endsWith('_id') && keys.size > 6));
  const rank = (k: string) => (primary.test(k) ? 0 : last.test(k) ? 3 : statusKeys.test(k) ? 2 : 1);
  return candidates.sort((a, b) => rank(a) - rank(b)).slice(0, max);
}

export function DataTable({
  rows,
  locale,
  onOpen,
  columns,
}: {
  rows: Record<string, Json>[];
  locale: Locale;
  onOpen?: (row: Record<string, Json>) => void;
  columns?: string[];
}) {
  const [open, setOpen] = useState<number | null>(null);
  const cols = columns ?? columnsFor(rows);
  if (!rows.length)
    return (
      <p className="bo-muted bo-empty-line">{locale === 'fr' ? 'Aucun élément.' : 'No items.'}</p>
    );
  return (
    <div className="bo-table-scroll">
      <table className="bo-table">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{fieldLabel(c, locale)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <Row
              key={(row.id as string) ?? i}
              row={row}
              cols={cols}
              locale={locale}
              expanded={open === i}
              onClick={() => (onOpen ? onOpen(row) : setOpen(open === i ? null : i))}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({
  row,
  cols,
  locale,
  expanded,
  onClick,
}: {
  row: Record<string, Json>;
  cols: string[];
  locale: Locale;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <>
      <tr
        className="bo-clickable"
        onClick={onClick}
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
      >
        {cols.map((c, i) => (
          <td key={c} className={i === 0 ? 'bo-strong-cell' : undefined}>
            {scalar(c, row[c], locale)}
          </td>
        ))}
      </tr>
      {expanded && (
        <tr className="bo-expanded">
          <td colSpan={cols.length}>
            <DataView value={row} locale={locale} />
          </td>
        </tr>
      )}
    </>
  );
}

export function DataView({
  value,
  locale,
  depth = 0,
}: {
  value: Json;
  locale: Locale;
  depth?: number;
}) {
  const fr = locale === 'fr';
  if (value === null || typeof value !== 'object' || isLocalized(value))
    return <>{scalar('', value, locale)}</>;
  if (Array.isArray(value)) {
    if (!value.length) return <span className="bo-muted">{fr ? 'Aucun élément' : 'None'}</span>;
    if (value.every((v) => v === null || typeof v !== 'object'))
      return <span>{value.map((v) => String(v)).join(', ')}</span>;
    return <DataTable rows={value as Record<string, Json>[]} locale={locale} />;
  }
  const entries = Object.entries(value);
  const simple = entries.filter(([, v]) => v === null || typeof v !== 'object' || isLocalized(v));
  const nested = entries.filter(([, v]) => v !== null && typeof v === 'object' && !isLocalized(v));
  return (
    <div className={'bo-dataview' + (depth ? ' is-nested' : '')}>
      {!!simple.length && (
        <dl className="bo-fields">
          {simple.map(([k, v]) => (
            <div key={k}>
              <dt>{fieldLabel(k, locale)}</dt>
              <dd>{scalar(k, v, locale)}</dd>
            </div>
          ))}
        </dl>
      )}
      {nested.map(([k, v]) =>
        depth > 3 ? null : (
          <section key={k} className="bo-subsection">
            <h3>
              {fieldLabel(k, locale)}
              {Array.isArray(v) && <span className="bo-count">{v.length}</span>}
            </h3>
            <DataView value={v} locale={locale} depth={depth + 1} />
          </section>
        ),
      )}
    </div>
  );
}

/** Every nested record id, so forms can offer them instead of asking for raw identifiers. */
export function nestedIds(value: Json, locale: Locale, path = ''): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  if (!value || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    value.forEach((v) => out.push(...nestedIds(v, locale, path)));
    return out;
  }
  const record = value as Record<string, Json>;
  if (typeof record.id === 'string' && path) {
    const name = ['number', 'reference', 'name', 'title', 'label', 'sku', 'product', 'code']
      .map((k) => record[k])
      .find((v) => typeof v === 'string' || isLocalized(v));
    const text = isLocalized(name) ? (name[locale] ?? name.fr) : (name as string | undefined);
    out.push({
      id: record.id,
      label: fieldLabel(path, locale) + ' · ' + (text ?? record.id.slice(0, 8)),
    });
  }
  for (const [k, v] of Object.entries(record))
    if (v && typeof v === 'object') out.push(...nestedIds(v, locale, k));
  return out;
}

export type { Json };
