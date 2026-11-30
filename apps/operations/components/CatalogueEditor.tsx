'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  ApiError,
  createApi,
  type CatalogueEntity,
  type CatalogueDraft,
  type CatalogueRecord,
  type CatalogueLookups,
  type PricePreview,
  type PageMeta,
  type Locale,
  type User,
} from '@kora/api-client';
import { formatXaf } from '@kora/design-tokens';
import { CatalogueForm, blankDraft, recordName } from './CatalogueForm';
import { catalogueCopy, displayDate } from './catalogue-copy';
import { Badge, Icon, Kpi, Pager, TableState, Tabs } from './ops/ui';
const noLookups: CatalogueLookups = { suppliers: [], shops: [], categories: [], variants: [] };
type Revision = { version: number; action: string; snapshot: unknown; created_at: string };
export function CatalogueEditor({
  locale,
  user,
  entity,
  onDirtyChange,
  initialQuery = '',
}: {
  locale: Locale;
  user: User;
  entity: CatalogueEntity;
  onDirtyChange: (dirty: boolean) => void;
  initialQuery?: string;
}) {
  const c = catalogueCopy(locale),
    api = createApi('', locale),
    supplier = entity === 'suppliers',
    canWrite = user.permissions.includes(supplier ? 'purchases.write' : 'catalogue.write'),
    canPublish = user.permissions.includes(supplier ? 'purchases.write' : 'catalogue.publish');
  const [records, setRecords] = useState<CatalogueRecord[]>([]),
    [lookups, setLookups] = useState(noLookups),
    [meta, setMeta] = useState<PageMeta | null>(null),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(initialQuery),
    [query, setQuery] = useState(initialQuery),
    [counts, setCounts] = useState<Record<string, number | null>>({}),
    [filter, setFilter] = useState(''),
    [selected, setSelected] = useState<CatalogueRecord | null>(null),
    [draft, setDraft] = useState<CatalogueDraft>(blankDraft(entity)),
    [editing, setEditing] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [fields, setFields] = useState<Record<string, string[]>>({}),
    [quote, setQuote] = useState<PricePreview | null>(null),
    [quantity, setQuantity] = useState(1),
    [history, setHistory] = useState<Revision[]>([]),
    [historyPage, setHistoryPage] = useState<PageMeta | null>(null);
  const dirty =
    editing && JSON.stringify(draft) !== JSON.stringify(selected?.draft ?? blankDraft(entity));
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  function fail(e: unknown) {
    setError(
      e instanceof ApiError ? (e.status === 409 ? c.conflict : e.message || c.error) : c.error,
    );
    setFields(e instanceof ApiError ? e.fields : {});
  }
  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), q: query, status: filter });
      const [r, l] = await Promise.all([
        api.records(entity, '?' + params),
        user.permissions.includes('catalogue.read')
          ? api.lookups()
          : Promise.resolve({ data: noLookups }),
      ]);
      setRecords(r.data);
      setMeta(r.meta);
      setLookups(l.data);
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [entity, locale, page, query, filter]);
  useEffect(() => {
    let active = true;
    const keys = ['', ...(supplier ? ['active', 'archived'] : ['published', 'draft', 'archived'])];
    void Promise.all(
      keys.map((key) =>
        api
          .records(entity, '?page=1&status=' + key)
          .then((r) => [key, r.meta.total] as const)
          .catch(() => [key, null] as const),
      ),
    ).then((pairs) => {
      if (active) setCounts(Object.fromEntries(pairs));
    });
    return () => {
      active = false;
    };
  }, [entity, locale, status]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  function open(record: CatalogueRecord | null) {
    if (dirty && !window.confirm(c.discard)) return;
    setSelected(record);
    setDraft(structuredClone(record?.draft ?? blankDraft(entity)));
    setEditing(true);
    setQuote(null);
    setHistory([]);
    setHistoryPage(null);
    setError('');
    setFields({});
    setStatus('');
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setStatus('');
    setFields({});
    try {
      const r = await api.saveRecord(entity, draft, selected);
      setSelected(r.data);
      setDraft(r.data.draft);
      setQuote(null);
      setStatus(c.saved);
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function change(action: 'publish' | 'archive') {
    if (!selected || !window.confirm(action === 'publish' ? c.confirmPublish : c.confirmArchive))
      return;
    setBusy(true);
    setError('');
    setFields({});
    try {
      const r = await api.changeRecord(selected, action);
      setSelected(r.data);
      setDraft(r.data.draft);
      setQuote(null);
      setStatus(c.changed);
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function price() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      setQuote((await api.pricePreview(selected.id, quantity)).data);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function revisions(page = 1) {
    if (!selected) return;
    setBusy(true);
    try {
      const r = await api.request<{ data: Revision[]; meta: PageMeta }>(
        '/api/v1/operations/catalogue/' + entity + '/' + selected.id + '/revisions?page=' + page,
      );
      setHistory(r.data);
      setHistoryPage(r.meta);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  const title = (record: CatalogueRecord) =>
    recordName(record.draft, locale) ||
    (lookups.variants.find((v) => v.id === record.draft.variant_id)?.sku ?? record.id);
  const statuses = supplier
    ? (['active', 'archived'] as const)
    : (['published', 'draft', 'archived'] as const);
  const fr = locale === 'fr';
  const category = (id?: string | null) =>
    lookups.categories.find((x) => x.id === id)?.name[locale] ?? '—';
  const shop = (id?: string | null) => lookups.shops.find((x) => x.id === id)?.name ?? '—';
  const supplierName = (id?: string | null) =>
    lookups.suppliers.find((x) => x.id === id)?.name ?? '—';
  const image = (record: CatalogueRecord) =>
    record.draft.image_path || record.draft.avatar_path || null;
  const detail: Record<
    CatalogueEntity,
    { label: string; render: (r: CatalogueRecord) => ReactNode }[]
  > = {
    products: [
      {
        label: c.category_id,
        render: (r) => <Badge tone="blue">{category(r.draft.category_id)}</Badge>,
      },
      {
        label: c.variants,
        render: (r) => <span className="bo-num">{r.draft.variants?.length ?? 0}</span>,
      },
    ],
    offers: [
      { label: c.shop_id, render: (r) => shop(r.draft.shop_id) },
      {
        label: fr ? 'Prix public' : 'Public price',
        render: (r) => (
          <span className="bo-num">
            {r.draft.reference_price ? formatXaf(r.draft.reference_price, locale) : '—'}
          </span>
        ),
      },
      {
        label: c.availability,
        render: (r) =>
          r.draft.availability ? (
            <span className={'bo-availability is-' + r.draft.availability}>
              {c[r.draft.availability]}
            </span>
          ) : (
            '—'
          ),
      },
    ],
    categories: [
      {
        label: c.parent_id,
        render: (r) =>
          r.draft.parent_id ? (
            category(r.draft.parent_id)
          ) : (
            <span className="bo-muted">{c.none}</span>
          ),
      },
      {
        label: c.attributes,
        render: (r) => <span className="bo-num">{r.draft.attributes?.length ?? 0}</span>,
      },
    ],
    shops: [
      { label: c.supplier_id, render: (r) => supplierName(r.draft.supplier_id) },
      {
        label: c.city,
        render: (r) => [r.draft.city, r.draft.district].filter(Boolean).join(' · ') || '—',
      },
    ],
    suppliers: [
      { label: c.contact_name, render: (r) => r.draft.private_details?.contact_name || '—' },
      { label: c.phone, render: (r) => r.draft.private_details?.phone || '—' },
    ],
  };
  const tone = (value: CatalogueRecord['status']) =>
    value === 'published' || value === 'active' ? 'green' : value === 'draft' ? 'amber' : 'gray';
  const kpiIcon = { published: 'check', active: 'check', draft: 'edit', archived: 'info' } as const;
  const kpiTone = {
    published: 'green',
    active: 'green',
    draft: 'amber',
    archived: 'violet',
  } as const;
  const entityIcon = {
    suppliers: 'factory',
    shops: 'store',
    categories: 'layers',
    offers: 'tag',
    products: 'box',
  } as const;
  const count = (key: string) =>
    counts[key] == null ? '—' : (counts[key] as number).toLocaleString(fr ? 'fr-FR' : 'en-US');
  const closeEditor = () => {
    if (!dirty || window.confirm(c.discard)) setEditing(false);
  };
  return (
    <div className="bo-stack">
      <div className="bo-kpis">
        <Kpi
          icon={entityIcon[entity]}
          tone="blue"
          label={fr ? 'Total' : 'Total'}
          value={count('')}
          note={c[entity]}
        />
        {statuses.map((s) => (
          <Kpi key={s} icon={kpiIcon[s]} tone={kpiTone[s]} label={c[s]} value={count(s)} />
        ))}
      </div>
      {error && !editing && (
        <div className="bo-error" role="alert">
          <Icon name="alert" size={18} />
          <span>{error}</span>
          <button
            type="button"
            className="bo-link-button"
            disabled={busy}
            onClick={() => void load()}
          >
            {c.reload}
          </button>
        </div>
      )}
      {status && !editing && (
        <p className="bo-success" role="status">
          <Icon name="check" size={18} /> {status}
        </p>
      )}
      <div className="bo-with-filters">
        <section className="bo-card bo-table-card">
          <div className="bo-table-tools">
            <Tabs
              label={c.all}
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setPage(1);
              }}
              options={[
                { value: '', label: c.all },
                ...statuses.map((s) => ({ value: s as string, label: c[s] })),
              ]}
            />
            {canWrite && (
              <button
                type="button"
                className="bo-primary"
                disabled={busy}
                onClick={() => open(null)}
              >
                <Icon name="plus" size={18} /> {c.create}
              </button>
            )}
          </div>
          <div className="bo-table-scroll">
            <table className="bo-table">
              <thead>
                <tr>
                  <th>{c.name}</th>
                  {detail[entity].map((d) => (
                    <th key={d.label}>{d.label}</th>
                  ))}
                  <th>{fr ? 'Statut' : 'Status'}</th>
                  <th>{fr ? 'Modifié le' : 'Updated'}</th>
                  <th className="is-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                <TableState
                  loading={loading}
                  empty={!records.length}
                  colSpan={detail[entity].length + 4}
                  locale={locale}
                  emptyText={c.empty}
                />
                {!loading &&
                  records.map((record) => {
                    const src = image(record);
                    const variant = lookups.variants.find((v) => v.id === record.draft.variant_id);
                    return (
                      <tr
                        key={record.id}
                        data-selected={editing && selected?.id === record.id ? true : undefined}
                      >
                        <td>
                          <div className="bo-cell-product">
                            <span className="bo-thumb" aria-hidden="true">
                              {src ? (
                                <img src={src} alt="" width={40} height={40} loading="lazy" />
                              ) : (
                                <Icon name={entityIcon[entity]} size={18} />
                              )}
                            </span>
                            <div className="bo-cell-main">
                              <strong>{title(record)}</strong>
                              <span>
                                {variant?.product_name[locale] ||
                                  record.draft.slug ||
                                  c.version + ' ' + record.version}
                              </span>
                            </div>
                          </div>
                        </td>
                        {detail[entity].map((d) => (
                          <td key={d.label}>{d.render(record)}</td>
                        ))}
                        <td>
                          <div className="bo-badges">
                            <Badge tone={tone(record.status)}>{c[record.status]}</Badge>
                            {record.has_unpublished_changes && (
                              <Badge tone="orange">{c.pending}</Badge>
                            )}
                          </div>
                        </td>
                        <td className="bo-nowrap">
                          {record.updated_at ? displayDate(record.updated_at, locale) : '—'}
                        </td>
                        <td className="is-end">
                          <button
                            type="button"
                            className="bo-icon-button"
                            disabled={busy}
                            aria-label={c.edit + ' · ' + title(record)}
                            title={c.edit}
                            onClick={() => open(record)}
                          >
                            <Icon name="edit" size={18} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <Pager
            meta={meta}
            onPage={setPage}
            locale={locale}
            shown={records.length}
            disabled={loading}
          />
        </section>
        <form
          className="bo-card bo-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search);
            setPage(1);
          }}
        >
          <header className="bo-panel-head">
            <h2>{fr ? 'Filtres' : 'Filters'}</h2>
            <button
              type="button"
              className="bo-link-button"
              onClick={() => {
                setSearch('');
                setQuery('');
                setFilter('');
                setPage(1);
              }}
            >
              <Icon name="refresh" size={16} /> {fr ? 'Réinitialiser' : 'Reset'}
            </button>
          </header>
          <label className="bo-field">
            <span>{c.search}</span>
            <span className="bo-input-icon">
              <Icon name="search" size={18} />
              <input
                value={search}
                maxLength={120}
                placeholder={fr ? 'Nom, slug, SKU…' : 'Name, slug, SKU…'}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </label>
          <label className="bo-field">
            <span>{fr ? 'Statut' : 'Status'}</span>
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{fr ? 'Tous les statuts' : 'All statuses'}</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {c[value]}
                </option>
              ))}
            </select>
          </label>
          <p className="bo-filters-hint">{supplier ? c.privateHint : c.intro}</p>
          <button className="bo-primary" disabled={busy}>
            <Icon name="filter" size={18} /> {fr ? 'Appliquer les filtres' : 'Apply filters'}
          </button>
        </form>
      </div>
      {editing && (
        <div
          className="bo-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditor();
          }}
        >
          <div
            className="bo-drawer stack"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bo-drawer-title"
          >
            <header className="bo-drawer-head">
              <h2 id="bo-drawer-title">
                {selected ? title(selected) : c.create + ' · ' + c[entity]}
              </h2>
              <button
                type="button"
                className="bo-icon-button"
                aria-label={c.close}
                onClick={closeEditor}
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            {error && (
              <div className="error" role="alert">
                <p>{error}</p>
                {Object.entries(fields).map(([field, messages]) => (
                  <p key={field}>
                    {field}: {messages.join(' ')}
                  </p>
                ))}
              </div>
            )}
            {status && (
              <p className="success" role="status">
                {status}
              </p>
            )}
            <h2>{selected ? title(selected) : c.create + ' · ' + c[entity]}</h2>
            <form className="stack" onSubmit={save}>
              <fieldset disabled={busy || !canWrite} className="form-fields">
                <CatalogueForm
                  entity={entity}
                  draft={draft}
                  setDraft={setDraft}
                  lookups={lookups}
                  locale={locale}
                  user={user}
                />
              </fieldset>
              <div className="row">
                {canWrite && (
                  <button className="primary" disabled={busy}>
                    {busy
                      ? c.loading
                      : supplier
                        ? locale === 'fr'
                          ? 'Enregistrer'
                          : 'Save'
                        : c.save}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!dirty || window.confirm(c.discard)) setEditing(false);
                  }}
                >
                  {c.close}
                </button>
                {selected && (
                  <>
                    {canPublish && (
                      <>
                        <button
                          type="button"
                          className="accent"
                          disabled={busy || dirty}
                          onClick={() => void change('publish')}
                        >
                          {c.publish}
                        </button>
                        <button
                          type="button"
                          disabled={busy || dirty}
                          onClick={() => void change('archive')}
                        >
                          {c.archive}
                        </button>
                      </>
                    )}
                    <button type="button" disabled={busy} onClick={() => void revisions()}>
                      {c.history}
                    </button>
                  </>
                )}
              </div>
              {dirty && <p className="muted">{c.unsaved}</p>}
            </form>
            {entity === 'offers' && selected && user.permissions.includes('pricing.read') && (
              <section className="stack">
                <div className="row">
                  <label className="field">
                    {c.quantity}
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={quantity}
                      onChange={(e) => {
                        setQuantity(Number(e.target.value));
                        setQuote(null);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || dirty || !Number.isInteger(quantity) || quantity < 1}
                    onClick={() => void price()}
                  >
                    {c.preview}
                  </button>
                </div>
                <p className="muted">{c.quoteHint}</p>
                {quote && (
                  <div className="notice">
                    <p>
                      {c.resolved}: {quote.agreement.contract_reference}
                    </p>
                    <dl className="price-summary">
                      <dt>{c.purchase}</dt>
                      <dd>{formatXaf(quote.calculation.purchase_unit, locale)}</dd>
                      <dt>{c.selling}</dt>
                      <dd>{formatXaf(quote.calculation.selling_unit, locale)}</dd>
                      <dt>{c.margin}</dt>
                      <dd>{formatXaf(quote.calculation.gross_difference, locale)}</dd>
                    </dl>
                    {quote.scheduled_promotion && (
                      <div>
                        <h3>
                          {c.promotion} · {displayDate(quote.scheduled_promotion.as_of, locale)}
                        </h3>
                        <p>
                          {c.resolved}: {quote.scheduled_promotion.agreement.contract_reference}
                        </p>
                        <dl className="price-summary">
                          <dt>{c.purchase}</dt>
                          <dd>
                            {formatXaf(quote.scheduled_promotion.calculation.purchase_unit, locale)}
                          </dd>
                          <dt>{c.selling}</dt>
                          <dd>
                            {formatXaf(quote.scheduled_promotion.calculation.selling_unit, locale)}
                          </dd>
                          <dt>{c.margin}</dt>
                          <dd>
                            {formatXaf(
                              quote.scheduled_promotion.calculation.gross_difference,
                              locale,
                            )}
                          </dd>
                        </dl>
                      </div>
                    )}
                    {(quote.negative_margin || quote.scheduled_promotion?.negative_margin) && (
                      <p className="error" role="alert">
                        {c.negative}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}
            {!!history.length && (
              <section className="stack">
                <h3>{c.history}</h3>
                {history.map((r) => (
                  <details key={r.version}>
                    <summary>
                      {c.version} {r.version} · {r.action} · {displayDate(r.created_at, locale)}
                    </summary>
                    <pre className="revision-data">{JSON.stringify(r.snapshot, null, 2)}</pre>
                  </details>
                ))}
                {historyPage && historyPage.last_page > 1 && (
                  <div className="row">
                    <button
                      type="button"
                      disabled={busy || historyPage.page === 1}
                      onClick={() => void revisions(historyPage.page - 1)}
                    >
                      {c.previous}
                    </button>
                    <span>
                      {historyPage.page}/{historyPage.last_page}
                    </span>
                    <button
                      type="button"
                      disabled={busy || historyPage.page === historyPage.last_page}
                      onClick={() => void revisions(historyPage.page + 1)}
                    >
                      {c.next}
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
