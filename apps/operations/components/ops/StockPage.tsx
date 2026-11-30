'use client';
import { useEffect, useMemo, useState } from 'react';
import { createApi, type Locale, type PageMeta, type User } from '@kora/api-client';
import { Badge, Icon, Kpi, Pager, TableState, Tabs, dateTime, number } from './ui';
import {
  allPages,
  conditions,
  level,
  movementKind,
  productLabels,
  type Balance,
  type Location,
  type Movement,
  type ProductLabel,
} from './stock-data';

type View = 'balances' | 'movements';
const size = 24;

export function StockPage({
  locale,
  user,
  initialView = 'balances',
}: {
  locale: Locale;
  user: User;
  initialView?: View;
}) {
  const api = createApi('', locale),
    fr = locale === 'fr';
  const [view, setView] = useState<View>(initialView),
    [balances, setBalances] = useState<Balance[]>([]),
    [complete, setComplete] = useState(true),
    [labels, setLabels] = useState(new Map<string, ProductLabel>()),
    [locations, setLocations] = useState(new Map<string, Location>()),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [page, setPage] = useState(1),
    [movements, setMovements] = useState<Movement[]>([]),
    [movementMeta, setMovementMeta] = useState<PageMeta | null>(null),
    [movementPage, setMovementPage] = useState(1),
    [movementLoading, setMovementLoading] = useState(false);
  const blank = { q: '', condition: '', ownership: '', level: '' };
  const [draft, setDraft] = useState(blank),
    [filters, setFilters] = useState(blank);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      allPages<Balance>(api, '/api/v1/operations/inventory/balances'),
      allPages<Location>(api, '/api/v1/operations/inventory/locations'),
      productLabels(api, user, locale).catch(() => new Map<string, ProductLabel>()),
    ])
      .then(([b, l, names]) => {
        if (!active) return;
        setBalances(b.rows);
        setComplete(b.complete);
        setLocations(new Map(l.rows.map((x) => [x.id, x])));
        setLabels(names);
      })
      .catch(() => {
        if (active)
          setError(fr ? 'Impossible de charger le stock. Réessayez.' : 'Could not load stock.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [locale]);
  useEffect(() => {
    if (view !== 'movements') return;
    let active = true;
    setMovementLoading(true);
    api
      .request<{ data: Movement[]; meta: PageMeta }>(
        '/api/v1/operations/inventory/movements?page=' + movementPage,
      )
      .then((r) => {
        if (!active) return;
        setMovements(r.data);
        setMovementMeta(r.meta);
      })
      .catch(() => {
        if (active)
          setError(fr ? 'Impossible de charger les mouvements.' : 'Could not load movements.');
      })
      .finally(() => {
        if (active) setMovementLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view, movementPage, locale]);
  const byBalance = useMemo(() => new Map(balances.map((b) => [b.id, b])), [balances]);
  const name = (offerId: string) => labels.get(offerId);
  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return balances.filter((b) => {
      const label = labels.get(b.offer_id);
      if (q && !(label?.name + ' ' + label?.sku).toLowerCase().includes(q)) return false;
      if (filters.condition && b.condition !== filters.condition) return false;
      if (filters.ownership && b.ownership !== filters.ownership) return false;
      if (filters.level === 'out' && !(b.condition === 'available' && b.available <= 0))
        return false;
      if (filters.level === 'in' && !(b.condition === 'available' && b.available > 0)) return false;
      return true;
    });
  }, [balances, labels, filters]);
  const sellable = balances.filter((b) => b.condition === 'available');
  const totals = {
    lines: balances.length,
    onHand: balances.reduce((s, b) => s + b.on_hand, 0),
    available: sellable.reduce((s, b) => s + b.available, 0),
    reserved: balances.reduce((s, b) => s + b.reserved, 0),
    out: sellable.filter((b) => b.available <= 0).length,
    blocked: balances.filter((b) => b.condition !== 'available').length,
  };
  const pageMeta: PageMeta = {
    page,
    last_page: Math.max(1, Math.ceil(filtered.length / size)),
    total: filtered.length,
  };
  const rows = filtered.slice((page - 1) * size, page * size);
  const show = (value: number) => (loading ? '—' : number(value, locale));
  return (
    <div className="bo-stack">
      <div className="bo-kpis">
        <Kpi
          icon="box"
          tone="blue"
          label={fr ? 'Lignes de stock' : 'Stock lines'}
          value={show(totals.lines)}
          note={fr ? 'lots × emplacements' : 'lots × locations'}
        />
        <Kpi
          icon="warehouse"
          tone="green"
          label={fr ? 'Unités en stock' : 'Units on hand'}
          value={show(totals.onHand)}
          note={
            (fr ? 'dont ' : 'incl. ') + show(totals.reserved) + (fr ? ' réservées' : ' reserved')
          }
        />
        <Kpi
          icon="check"
          tone="orange"
          label={fr ? 'Disponibles à la vente' : 'Available to sell'}
          value={show(totals.available)}
          note={fr ? 'unités vendables' : 'sellable units'}
        />
        <Kpi
          icon="alert"
          tone="red"
          label={fr ? 'Lignes en rupture' : 'Out-of-stock lines'}
          value={show(totals.out)}
        />
        <Kpi
          icon="info"
          tone="violet"
          label={fr ? 'Hors vente' : 'Not sellable'}
          value={show(totals.blocked)}
          note={fr ? 'quarantaine, abîmé, retour' : 'quarantine, damaged, returned'}
        />
      </div>
      <div className="bo-with-filters">
        <section className="bo-card bo-table-card">
          <div className="bo-table-tools">
            <Tabs
              label={fr ? 'Vue du stock' : 'Stock view'}
              value={view}
              onChange={setView}
              options={[
                { value: 'balances', label: fr ? 'Soldes par lot' : 'Balances' },
                { value: 'movements', label: fr ? 'Mouvements' : 'Movements' },
              ]}
            />
          </div>
          {error && (
            <p className="bo-error" role="alert">
              <Icon name="alert" size={18} /> {error}
            </p>
          )}
          {!complete && view === 'balances' && (
            <p className="bo-note">
              {fr
                ? 'Seuls les premiers lots sont chargés ici ; affinez avec les filtres.'
                : 'Only the first lots are loaded here; narrow down with filters.'}
            </p>
          )}
          <div className="bo-table-scroll">
            {view === 'balances' ? (
              <table className="bo-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Produit' : 'Product'}</th>
                    <th>{fr ? 'Emplacement' : 'Location'}</th>
                    <th>{fr ? 'Propriété' : 'Owner'}</th>
                    <th className="is-end">{fr ? 'En stock' : 'On hand'}</th>
                    <th className="is-end">{fr ? 'Réservé' : 'Reserved'}</th>
                    <th className="is-end">{fr ? 'Disponible' : 'Available'}</th>
                    <th>{fr ? 'Péremption' : 'Expiry'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  <TableState
                    loading={loading}
                    empty={!rows.length}
                    colSpan={8}
                    locale={locale}
                    emptyText={fr ? 'Aucun stock pour ces filtres.' : 'No stock for these filters.'}
                  />
                  {!loading &&
                    rows.map((b) => {
                      const label = name(b.offer_id),
                        state = level(b),
                        location = locations.get(b.location_id);
                      return (
                        <tr key={b.id}>
                          <td>
                            <div className="bo-cell-product">
                              <span className="bo-thumb" aria-hidden="true">
                                <Icon name="box" size={18} />
                              </span>
                              <div className="bo-cell-main">
                                <strong>
                                  {label?.name ??
                                    (fr ? 'Offre ' : 'Offer ') + b.offer_id.slice(0, 8)}
                                </strong>
                                <span>{label?.sku ?? '—'}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            {location ? <span className="bo-code">{location.code}</span> : '—'}
                          </td>
                          <td>
                            <Badge tone={b.ownership === 'kora' ? 'blue' : 'violet'}>
                              {b.ownership === 'kora' ? 'KORA' : fr ? 'Fournisseur' : 'Supplier'}
                            </Badge>
                          </td>
                          <td className="is-end bo-num">{number(b.on_hand, locale)}</td>
                          <td className="is-end bo-num">{number(b.reserved, locale)}</td>
                          <td
                            className={
                              'is-end bo-num ' +
                              (b.condition !== 'available'
                                ? 'bo-muted'
                                : b.available > 0
                                  ? 'is-positive'
                                  : 'is-negative')
                            }
                          >
                            {number(b.available, locale)}
                          </td>
                          <td>{dateTime(b.expires_on, locale, false)}</td>
                          <td>
                            <Badge tone={state.tone}>{state[locale]}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            ) : (
              <MovementsTable
                locale={locale}
                rows={movements}
                loading={movementLoading}
                byBalance={byBalance}
                labels={labels}
              />
            )}
          </div>
          {view === 'balances' ? (
            <Pager
              meta={loading ? null : pageMeta}
              onPage={setPage}
              locale={locale}
              shown={rows.length}
            />
          ) : (
            <Pager
              meta={movementMeta}
              onPage={setMovementPage}
              locale={locale}
              shown={movements.length}
              disabled={movementLoading}
            />
          )}
        </section>
        <form
          className="bo-card bo-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setFilters(draft);
            setPage(1);
            setView('balances');
          }}
        >
          <header className="bo-panel-head">
            <h2>{fr ? 'Filtres' : 'Filters'}</h2>
            <button
              type="button"
              className="bo-link-button"
              onClick={() => {
                setDraft(blank);
                setFilters(blank);
                setPage(1);
              }}
            >
              <Icon name="refresh" size={16} /> {fr ? 'Réinitialiser' : 'Reset'}
            </button>
          </header>
          <label className="bo-field">
            <span>{fr ? 'Recherche' : 'Search'}</span>
            <span className="bo-input-icon">
              <Icon name="search" size={18} />
              <input
                value={draft.q}
                maxLength={120}
                placeholder={fr ? 'Nom ou SKU…' : 'Name or SKU…'}
                onChange={(e) => setDraft({ ...draft, q: e.target.value })}
              />
            </span>
          </label>
          <label className="bo-field">
            <span>{fr ? 'Niveau de stock' : 'Stock level'}</span>
            <select
              value={draft.level}
              onChange={(e) => setDraft({ ...draft, level: e.target.value })}
            >
              <option value="">{fr ? 'Tous les niveaux' : 'All levels'}</option>
              <option value="in">{fr ? 'Disponible' : 'Available'}</option>
              <option value="out">{fr ? 'Rupture' : 'Out of stock'}</option>
            </select>
          </label>
          <label className="bo-field">
            <span>{fr ? 'État' : 'Condition'}</span>
            <select
              value={draft.condition}
              onChange={(e) => setDraft({ ...draft, condition: e.target.value })}
            >
              <option value="">{fr ? 'Tous les états' : 'All conditions'}</option>
              {Object.entries(conditions).map(([value, label]) => (
                <option key={value} value={value}>
                  {label[locale]}
                </option>
              ))}
            </select>
          </label>
          <label className="bo-field">
            <span>{fr ? 'Propriété' : 'Owner'}</span>
            <select
              value={draft.ownership}
              onChange={(e) => setDraft({ ...draft, ownership: e.target.value })}
            >
              <option value="">{fr ? 'KORA et fournisseurs' : 'KORA and suppliers'}</option>
              <option value="kora">KORA</option>
              <option value="supplier">{fr ? 'Dépôt fournisseur' : 'Supplier consignment'}</option>
            </select>
          </label>
          <button className="bo-primary">
            <Icon name="filter" size={18} /> {fr ? 'Appliquer les filtres' : 'Apply filters'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function MovementsTable({
  locale,
  rows,
  loading,
  byBalance,
  labels,
  compact,
}: {
  locale: Locale;
  rows: Movement[];
  loading: boolean;
  byBalance: Map<string, Balance>;
  labels: Map<string, ProductLabel>;
  compact?: boolean;
}) {
  const fr = locale === 'fr';
  return (
    <table className={'bo-table' + (compact ? ' is-compact' : '')}>
      <thead>
        <tr>
          <th>Date</th>
          <th>Type</th>
          <th>{fr ? 'Produit' : 'Product'}</th>
          <th className="is-end">{fr ? 'Quantité' : 'Quantity'}</th>
          <th>{fr ? 'Motif' : 'Reason'}</th>
          {!compact && <th>{fr ? 'Commentaire' : 'Note'}</th>}
        </tr>
      </thead>
      <tbody>
        <TableState
          loading={loading}
          empty={!rows.length}
          colSpan={compact ? 5 : 6}
          locale={locale}
          emptyText={fr ? 'Aucun mouvement enregistré.' : 'No movements yet.'}
        />
        {!loading &&
          rows.map((m) => {
            const balance = byBalance.get(m.balance_id),
              label = balance ? labels.get(balance.offer_id) : undefined,
              entry = m.quantity > 0;
            return (
              <tr key={m.id}>
                <td className="bo-nowrap">{dateTime(m.created_at, locale)}</td>
                <td>
                  <Badge tone={entry ? 'green' : 'red'}>
                    {entry ? (fr ? 'Entrée' : 'In') : fr ? 'Sortie' : 'Out'}
                  </Badge>
                </td>
                <td>
                  {label?.name ?? (
                    <span className="bo-muted">
                      {label === undefined && balance
                        ? (fr ? 'Offre ' : 'Offer ') + balance.offer_id.slice(0, 8)
                        : '—'}
                    </span>
                  )}
                </td>
                <td className={'is-end bo-num ' + (entry ? 'is-positive' : 'is-negative')}>
                  {(entry ? '+' : '') + number(m.quantity, locale)}
                </td>
                <td>{movementKind(m.kind, locale)}</td>
                {!compact && <td className="bo-muted">{m.reason || '—'}</td>}
              </tr>
            );
          })}
      </tbody>
    </table>
  );
}
