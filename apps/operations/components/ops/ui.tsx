'use client';
import type { ReactNode } from 'react';
import type { PageMeta } from '@kora/api-client';

const paths: Record<string, ReactNode> = {
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  box: (
    <>
      <path d="M21 8 12 3 3 8l9 5 9-5Z" />
      <path d="M3 8v8l9 5 9-5V8M12 13v8" />
    </>
  ),
  tag: (
    <>
      <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  store: (
    <>
      <path d="M4 9 5.5 4h13L20 9" />
      <path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9" />
      <path d="M5 11v9h14v-9M10 20v-5h4v5" />
    </>
  ),
  factory: (
    <>
      <path d="M3 21V10l6 4v-4l6 4V4h6v17H3Z" />
      <path d="M7 17h2M12 17h2M17 17h1" />
    </>
  ),
  warehouse: (
    <>
      <path d="M3 21V8l9-5 9 5v13" />
      <path d="M7 21v-9h10v9M7 15h10M7 18h10" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="20" r="1.3" />
      <circle cx="18" cy="20" r="1.3" />
      <path d="M2.5 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 7.5H6.3" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
    </>
  ),
  truck: (
    <>
      <path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5v3h-7" />
      <circle cx="6.5" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </>
  ),
  lifebuoy: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
    </>
  ),
  inbox: (
    <>
      <path d="M3 13h5l1.5 3h5L16 13h5" />
      <path d="M5.5 5h13L21 13v6H3v-6l2.5-8Z" />
    </>
  ),
  star: (
    <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m3.5 18 5-5 3.5 3.5 3-3 5.5 5" />
    </>
  ),
  handshake: (
    <>
      <path d="M8 4h8l4 4v12H4V4h4Z" />
      <path d="M8 11h8M8 15h5" />
    </>
  ),
  slides: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  home: (
    <>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5M10 20v-5h4v5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M10 8 6 12l4 4M6 12h10" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronLeft: <path d="m15 6-6 6 6 6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  edit: (
    <>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.3-4.6L4 8" />
      <path d="M4 4v4h4M4 13a8 8 0 0 0 14.3 4.6L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  filter: <path d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5Z" />,
  alert: (
    <>
      <path d="M12 3.5 21.5 20h-19L12 3.5Z" />
      <path d="M12 10v4.5M12 17.3v.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.8v.2" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11v3" />
      <path d="M16 13.5h.5" />
    </>
  ),
  arrowUp: <path d="M7 17 17 7M9 7h8v8" />,
  external: (
    <>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
};
export type IconName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="bo-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'violet' | 'gray' | 'orange';

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={'bo-badge tone-' + tone}>{children}</span>;
}

export function Kpi({
  icon,
  tone,
  label,
  value,
  note,
}: {
  icon: IconName;
  tone: Tone;
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <article className="bo-card bo-kpi">
      <span className={'bo-kpi-icon tone-' + tone}>
        <Icon name={icon} size={22} />
      </span>
      <div>
        <p className="bo-kpi-label">{label}</p>
        <p className="bo-kpi-value">{value}</p>
        {note && <p className="bo-kpi-note">{note}</p>}
      </div>
    </article>
  );
}

export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'bo-card bo-panel ' + className}>
      <header className="bo-panel-head">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="bo-tabs" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function pageWindow(page: number, last: number) {
  const pages = new Set([1, last, page - 1, page, page + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  list.forEach((p, i) => {
    if (i && p - list[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

export function Pager({
  meta,
  onPage,
  locale,
  shown,
  disabled,
}: {
  meta: PageMeta | null;
  onPage: (page: number) => void;
  locale: 'fr' | 'en';
  shown: number;
  disabled?: boolean;
}) {
  if (!meta || !meta.total) return null;
  const fr = locale === 'fr';
  const from = (meta.page - 1) * 24 + 1;
  return (
    <footer className="bo-pager">
      <p>
        {fr ? 'Affichage de ' : 'Showing '}
        {from} {fr ? 'à' : 'to'} {from + shown - 1} {fr ? 'sur' : 'of'}{' '}
        {meta.total.toLocaleString(fr ? 'fr-FR' : 'en-US')}
      </p>
      {meta.last_page > 1 && (
        <nav aria-label={fr ? 'Pagination' : 'Pagination'}>
          <button
            type="button"
            className="bo-page"
            disabled={disabled || meta.page === 1}
            aria-label={fr ? 'Page précédente' : 'Previous page'}
            onClick={() => onPage(meta.page - 1)}
          >
            <Icon name="chevronLeft" size={16} />
          </button>
          {pageWindow(meta.page, meta.last_page).map((p, i) =>
            p === 'gap' ? (
              <span key={'g' + i} className="bo-page-gap">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className="bo-page"
                aria-current={p === meta.page ? 'page' : undefined}
                disabled={disabled}
                onClick={() => onPage(p)}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            className="bo-page"
            disabled={disabled || meta.page === meta.last_page}
            aria-label={fr ? 'Page suivante' : 'Next page'}
            onClick={() => onPage(meta.page + 1)}
          >
            <Icon name="chevronRight" size={16} />
          </button>
        </nav>
      )}
    </footer>
  );
}

export function TableState({
  loading,
  empty,
  colSpan,
  locale,
  emptyText,
}: {
  loading: boolean;
  empty: boolean;
  colSpan: number;
  locale: 'fr' | 'en';
  emptyText?: string;
}) {
  if (!loading && !empty) return null;
  return (
    <tr>
      <td colSpan={colSpan} className="bo-table-state" role="status">
        {loading
          ? locale === 'fr'
            ? 'Chargement…'
            : 'Loading…'
          : (emptyText ??
            (locale === 'fr' ? 'Aucun élément pour ce filtre.' : 'Nothing here yet.'))}
      </td>
    </tr>
  );
}

export function number(value: number, locale: 'fr' | 'en') {
  return value.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US');
}

export function dateTime(value: string | null | undefined, locale: 'fr' | 'en', time = true) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-CM' : 'en-CM', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Africa/Douala',
  }).format(new Date(value));
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'K'
  );
}
