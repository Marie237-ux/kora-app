'use client';
import { useEffect, useMemo, useState } from 'react';
import { createApi, type Locale, type PageMeta, type Schemas, type User } from '@kora/api-client';
import { Donut, FlowChart, type FlowDay, type Slice } from './charts';
import { MovementsTable } from './StockPage';
import {
  allPages,
  productLabels,
  type Balance,
  type Movement,
  type ProductLabel,
} from './stock-data';
import { Icon, Kpi, Panel, initials, number, type IconName, type Tone } from './ui';

export type DashboardTarget =
  | 'orders'
  | 'preparations'
  | 'missions'
  | 'requests'
  | 'after-sales'
  | 'stock'
  | 'movements'
  | 'categories'
  | 'payables';

const dayMs = 86_400_000;
/** Grouped by product, the margin label is the order-line snapshot: { name, sku }. */
function productLabel(label: unknown): { name: string | null; sku: string | null } {
  if (label && typeof label === 'object') {
    const value = label as { name?: unknown; sku?: unknown };
    return {
      name: typeof value.name === 'string' ? value.name : null,
      sku: typeof value.sku === 'string' ? value.sku : null,
    };
  }
  return { name: typeof label === 'string' ? label : null, sku: null };
}
/** Douala is UTC+1 all year round: shifting by one hour gives the local calendar day. */
const localDay = (iso: string | number) =>
  new Date(new Date(iso).getTime() + 3_600_000).toISOString().slice(0, 10);

export function Dashboard({
  locale,
  user,
  go,
}: {
  locale: Locale;
  user: User;
  go: (target: DashboardTarget) => void;
}) {
  const api = createApi('', locale),
    fr = locale === 'fr',
    has = (p: string) => user.permissions.includes(p);
  const [totals, setTotals] = useState<Record<string, number | null>>({}),
    [range, setRange] = useState<7 | 30>(30),
    [movements, setMovements] = useState<Movement[]>([]),
    [movementsComplete, setMovementsComplete] = useState(true),
    [movementsLoading, setMovementsLoading] = useState(true),
    [balances, setBalances] = useState(new Map<string, Balance>()),
    [labels, setLabels] = useState(new Map<string, ProductLabel>()),
    [categories, setCategories] = useState<{ total: number; slices: Slice[] } | null>(null),
    [top, setTop] = useState<Schemas['ContributionMargin']['groups'] | null>(null);
  const count = (path: string) =>
    api
      .request<{ meta: PageMeta }>(path + (path.includes('?') ? '&' : '?') + 'page=1')
      .then((r) => r.meta.total)
      .catch(() => null);
  useEffect(() => {
    const queries: [string, string, string][] = [
      ['paid', 'orders.read', '/api/v1/operations/orders?status=paid'],
      ['awaiting', 'orders.read', '/api/v1/operations/orders?status=awaiting_payment'],
      ['toPrepare', 'stock.read', '/api/v1/operations/preparations?status=not_started'],
      ['preparing', 'stock.read', '/api/v1/operations/preparations?status=partial'],
      ['anomalies', 'stock.read', '/api/v1/operations/preparations?status=anomaly'],
      ['transit', 'delivery.read', '/api/v1/operations/missions?status=in_transit'],
      ['unassigned', 'delivery.read', '/api/v1/operations/missions?status=unassigned'],
      ['incidents', 'delivery.read', '/api/v1/operations/missions?status=incident'],
      ['requests', 'requests.read', '/api/v1/operations/product-requests?state=submitted'],
      ['sourcing', 'requests.read', '/api/v1/operations/product-requests?state=sourcing'],
      ['payments', 'payments.read', '/api/v1/operations/payment-incidents?status=open'],
      ['afterSales', 'support.read', '/api/v1/operations/after-sales?status=open'],
      ['payables', 'purchases.read', '/api/v1/operations/payables/alerts?state=active'],
    ];
    let active = true;
    const allowed = queries.filter(([, permission]) => has(permission));
    void Promise.all(
      allowed.map(([key, , path]) => count(path).then((v) => [key, v] as const)),
    ).then((pairs) => {
      if (active) setTotals(Object.fromEntries(pairs));
    });
    api
      .request<{ data: { total: number; categories: { label: string; count: number }[] } }>(
        '/api/v1/catalogue/facets',
      )
      .then((r) => {
        if (!active) return;
        const sorted = [...r.data.categories].sort((a, b) => b.count - a.count);
        const head = sorted.slice(0, 4).map((c) => ({ label: c.label, count: c.count }));
        const rest = sorted.slice(4).reduce((s, c) => s + c.count, 0);
        setCategories({
          total: r.data.total,
          slices: rest ? [...head, { label: fr ? 'Autres' : 'Other', count: rest }] : head,
        });
      })
      .catch(() => {
        if (active) setCategories({ total: 0, slices: [] });
      });
    if (has('finance.read')) {
      const to = localDay(Date.now()),
        from = localDay(Date.now() - 29 * dayMs);
      api
        .request<{ data: Schemas['ContributionMargin'] }>(
          `/api/v1/operations/finance/margins?group=product&from=${from}&to=${to}`,
        )
        .then((r) => {
          if (active)
            setTop([...r.data.groups].sort((a, b) => b.quantity - a.quantity).slice(0, 5));
        })
        .catch(() => {
          if (active) setTop([]);
        });
    }
    if (has('stock.read')) {
      Promise.all([
        allPages<Balance>(api, '/api/v1/operations/inventory/balances'),
        productLabels(api, user, locale).catch(() => new Map<string, ProductLabel>()),
      ])
        .then(([b, names]) => {
          if (!active) return;
          setBalances(new Map(b.rows.map((x) => [x.id, x])));
          setLabels(names);
        })
        .catch(() => {});
      void loadMovements().then(({ rows, complete }) => {
        if (!active) return;
        setMovements(rows);
        setMovementsComplete(complete);
        setMovementsLoading(false);
      });
    } else setMovementsLoading(false);
    return () => {
      active = false;
    };
  }, [locale]);
  async function loadMovements() {
    // Movements arrive newest first: page until the 30-day window is covered.
    const since = Date.now() - 30 * dayMs,
      rows: Movement[] = [];
    let complete = true;
    try {
      for (let page = 1; ; page++) {
        const r = await api.request<{ data: Movement[]; meta: PageMeta }>(
          '/api/v1/operations/inventory/movements?page=' + page,
        );
        rows.push(...r.data);
        const oldest = r.data.at(-1);
        if (page >= r.meta.last_page || !oldest || new Date(oldest.created_at).getTime() < since)
          break;
        if (page >= 20) {
          complete = false;
          break;
        }
      }
    } catch {
      complete = false;
    }
    return { rows, complete };
  }
  const days = useMemo<FlowDay[]>(() => {
    const list: FlowDay[] = [];
    const index = new Map<string, FlowDay>();
    for (let i = range - 1; i >= 0; i--) {
      const day = { date: localDay(Date.now() - i * dayMs), in: 0, out: 0 };
      list.push(day);
      index.set(day.date, day);
    }
    for (const m of movements) {
      const day = index.get(localDay(m.created_at));
      if (!day) continue;
      if (m.quantity > 0) day.in += m.quantity;
      else day.out += -m.quantity;
    }
    return list;
  }, [movements, range]);
  const sum = (key: 'in' | 'out') => days.reduce((s, d) => s + d[key], 0);
  const value = (key: string) =>
    totals[key] === undefined || totals[key] === null ? '—' : number(totals[key] as number, locale);
  const kpis: {
    show: boolean;
    icon: IconName;
    tone: Tone;
    label: string;
    key: string;
    note: string;
  }[] = [
    {
      show: has('orders.read'),
      icon: 'cart',
      tone: 'green',
      label: fr ? 'Commandes payées' : 'Paid orders',
      key: 'paid',
      note: value('awaiting') + (fr ? ' en attente de paiement' : ' awaiting payment'),
    },
    {
      show: has('stock.read'),
      icon: 'clipboard',
      tone: 'blue',
      label: fr ? 'À préparer' : 'To prepare',
      key: 'toPrepare',
      note: value('preparing') + (fr ? ' en cours de préparation' : ' being prepared'),
    },
    {
      show: has('delivery.read'),
      icon: 'truck',
      tone: 'violet',
      label: fr ? 'Livraisons en route' : 'Deliveries en route',
      key: 'transit',
      note: value('unassigned') + (fr ? ' mission(s) à attribuer' : ' to assign'),
    },
    {
      show: has('requests.read'),
      icon: 'inbox',
      tone: 'orange',
      label: fr ? 'Demandes reçues' : 'New requests',
      key: 'requests',
      note: value('sourcing') + (fr ? ' en recherche fournisseur' : ' being sourced'),
    },
  ];
  const alerts: {
    show: boolean;
    key: string;
    tone: Tone;
    icon: IconName;
    label: string;
    go: DashboardTarget | null;
  }[] = [
    {
      show: has('payments.read'),
      key: 'payments',
      tone: 'red',
      icon: 'wallet',
      label: fr ? 'Incidents de paiement' : 'Payment incidents',
      go: null,
    },
    {
      show: has('stock.read'),
      key: 'anomalies',
      tone: 'red',
      icon: 'alert',
      label: fr ? 'Préparations en anomalie' : 'Preparation anomalies',
      go: 'preparations',
    },
    {
      show: has('delivery.read'),
      key: 'incidents',
      tone: 'amber',
      icon: 'truck',
      label: fr ? 'Livraisons en incident' : 'Delivery incidents',
      go: 'missions',
    },
    {
      show: has('support.read'),
      key: 'afterSales',
      tone: 'orange',
      icon: 'lifebuoy',
      label: fr ? 'Dossiers SAV ouverts' : 'Open after-sales cases',
      go: 'after-sales',
    },
    {
      show: has('purchases.read'),
      key: 'payables',
      tone: 'blue',
      icon: 'clock',
      label: fr ? 'Échéances fournisseurs' : 'Supplier payments due',
      go: null,
    },
  ];
  const visibleKpis = kpis.filter((k) => k.show),
    visibleAlerts = alerts.filter((a) => a.show);
  return (
    <div className="bo-dash">
      <div className="bo-dash-main">
        {!!visibleKpis.length && (
          <div className="bo-kpis">
            {visibleKpis.map((k) => (
              <Kpi
                key={k.key}
                icon={k.icon}
                tone={k.tone}
                label={k.label}
                value={value(k.key)}
                note={k.note}
              />
            ))}
          </div>
        )}
        {has('stock.read') && (
          <Panel
            title={fr ? 'Évolution des entrées et sorties de stock' : 'Stock in and out'}
            action={
              <select
                className="bo-select-small"
                value={range}
                aria-label={fr ? 'Période' : 'Period'}
                onChange={(e) => setRange(Number(e.target.value) as 7 | 30)}
              >
                <option value={7}>{fr ? '7 derniers jours' : 'Last 7 days'}</option>
                <option value={30}>{fr ? '30 derniers jours' : 'Last 30 days'}</option>
              </select>
            }
          >
            <ul className="bo-chart-legend">
              <li>
                <span className="bo-key is-in" /> {fr ? 'Entrées' : 'In'}{' '}
                <strong>{number(sum('in'), locale)}</strong>
              </li>
              <li>
                <span className="bo-key is-out" /> {fr ? 'Sorties' : 'Out'}{' '}
                <strong>{number(sum('out'), locale)}</strong>
              </li>
            </ul>
            {movementsLoading ? (
              <p className="bo-chart-empty" role="status">
                {fr ? 'Chargement…' : 'Loading…'}
              </p>
            ) : (
              <FlowChart days={days} locale={locale} />
            )}
            {!movementsComplete && (
              <p className="bo-note">
                {fr
                  ? 'Une partie des mouvements de la période n’a pas pu être chargée ; les totaux sont partiels.'
                  : 'Some movements for this period could not be loaded; totals are partial.'}
              </p>
            )}
          </Panel>
        )}
        <div className="bo-dash-pair">
          {has('stock.read') && (
            <Panel
              title={fr ? 'Mouvements de stock récents' : 'Recent stock movements'}
              action={
                <button type="button" className="bo-link-button" onClick={() => go('movements')}>
                  {fr ? 'Voir tout' : 'View all'}
                </button>
              }
            >
              <div className="bo-table-scroll">
                <MovementsTable
                  locale={locale}
                  rows={movements.slice(0, 5)}
                  loading={movementsLoading}
                  byBalance={balances}
                  labels={labels}
                  compact
                />
              </div>
            </Panel>
          )}
          <Panel
            title={fr ? 'Répartition par catégorie' : 'By category'}
            action={
              has('catalogue.read') ? (
                <button type="button" className="bo-link-button" onClick={() => go('categories')}>
                  {fr ? 'Voir tout' : 'View all'}
                </button>
              ) : undefined
            }
          >
            {!categories ? (
              <p className="bo-chart-empty" role="status">
                {fr ? 'Chargement…' : 'Loading…'}
              </p>
            ) : !categories.slices.length ? (
              <p className="bo-chart-empty">{fr ? 'Aucune offre en ligne.' : 'No live offers.'}</p>
            ) : (
              <Donut
                slices={categories.slices}
                total={categories.total}
                caption={fr ? 'offres en ligne' : 'live offers'}
                locale={locale}
              />
            )}
          </Panel>
        </div>
      </div>
      <aside className="bo-dash-side">
        {!!visibleAlerts.length && (
          <Panel title={fr ? 'À traiter' : 'Needs attention'}>
            <ul className="bo-alerts">
              {visibleAlerts.map((a) => {
                const n = totals[a.key];
                const body = (
                  <>
                    <span className={'bo-alert-icon tone-' + a.tone}>
                      <Icon name={a.icon} size={20} />
                    </span>
                    <span>
                      <strong>{a.label}</strong>
                      <span>
                        {n == null
                          ? '—'
                          : n === 0
                            ? fr
                              ? 'Rien en attente'
                              : 'Nothing pending'
                            : number(n, locale) + (fr ? ' à traiter' : ' pending')}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li key={a.key} className={'tone-' + (n ? a.tone : 'gray')}>
                    {a.go ? (
                      <button type="button" onClick={() => go(a.go!)}>
                        {body}
                      </button>
                    ) : (
                      <div>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
        {has('finance.read') && (
          <Panel title={fr ? 'Produits les plus vendus' : 'Best sellers'}>
            <p className="bo-panel-sub">{fr ? '30 derniers jours' : 'Last 30 days'}</p>
            {!top ? (
              <p className="bo-chart-empty" role="status">
                {fr ? 'Chargement…' : 'Loading…'}
              </p>
            ) : !top.length ? (
              <p className="bo-chart-empty">
                {fr ? 'Aucune vente sur la période.' : 'No sales in this period.'}
              </p>
            ) : (
              <ol className="bo-top">
                {top.map((g, i) => {
                  const label = productLabel(g.label);
                  return (
                    <li key={g.key}>
                      <span className="bo-thumb">{initials(label.name ?? '?')}</span>
                      <span>
                        <strong>
                          {i + 1}. {label.name ?? g.key}
                        </strong>
                        <span>
                          {number(g.quantity, locale)} {fr ? 'unités' : 'units'}
                          {label.sku ? ' · ' + label.sku : ''}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        )}
      </aside>
    </div>
  );
}
