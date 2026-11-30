'use client';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, createApi, type Locale, type PageMeta, type User } from '@kora/api-client';
import { Badge, Icon, Pager } from '../ops/ui';
import { DataTable, DataView, isLocalized, type Json } from './DataView';
import { fieldLabel, operationHelp, operationLabel, valueLabel, valueTone, word } from './labels';
import {
  allowed,
  fill,
  itemOperations,
  pathParams,
  unwrap,
  type Manifest,
  type Operation,
} from './manifest';
import { OperationDialog, operationUrl } from './OperationDialog';

export type Item = { path: string; param: string; get: Operation | null };
type Row = Record<string, Json>;

export function rowId(row: Row, param: string) {
  const v = row[param] ?? row.id ?? row.order_id ?? row.user_id ?? row.key;
  return v === null || v === undefined ? '' : String(v);
}

export function recordTitle(record: Json, locale: Locale) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return '';
  for (const k of [
    'number',
    'reference',
    'name',
    'title',
    'label',
    'public_name',
    'code',
    'sku',
    'product',
  ]) {
    const v = (record as Row)[k];
    if (typeof v === 'string' && v) return v;
    if (isLocalized(v)) return v[locale] ?? v.fr ?? '';
  }
  return '';
}

/** Buttons for a set of operations, each opening its form. */
export function ActionBar({
  ops,
  manifest,
  locale,
  user,
  context,
  record,
  onDone,
}: {
  ops: Operation[];
  manifest: Manifest;
  locale: Locale;
  user: User;
  context: Record<string, string | number>;
  record?: Json;
  onDone: () => void;
}) {
  const [active, setActive] = useState<Operation | null>(null);
  const visible = ops.filter((o) => allowed(o, user));
  if (!visible.length) return null;
  return (
    <>
      <div className="bo-actions">
        {visible.map((op) => (
          <button
            key={op.id}
            type="button"
            className="bo-secondary"
            title={operationHelp(op)}
            onClick={() => setActive(op)}
          >
            {operationLabel(op, locale)}
          </button>
        ))}
      </div>
      {active && (
        <OperationDialog
          op={active}
          manifest={manifest}
          locale={locale}
          context={context}
          record={record}
          onDone={onDone}
          onClose={() => setActive(null)}
        />
      )}
    </>
  );
}

export function ResourceDetail({
  item,
  id,
  row,
  manifest,
  locale,
  user,
  context,
  onClose,
  onChanged,
}: {
  item: Item;
  id: string;
  row?: Row;
  manifest: Manifest;
  locale: Locale;
  user: User;
  context: Record<string, string | number>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const fr = locale === 'fr',
    api = createApi('', locale);
  const values = { ...context, [item.param]: id };
  const { actions, views } = useMemo(
    () => itemOperations(manifest.operations, item.path),
    [item.path],
  );
  const [record, setRecord] = useState<Json>(row ?? null),
    [loading, setLoading] = useState(!!item.get),
    [error, setError] = useState(''),
    [tab, setTab] = useState<string>('record'),
    [tick, setTick] = useState(0);
  useEffect(() => {
    if (!item.get || !allowed(item.get, user)) return setLoading(false);
    let active = true;
    setLoading(true);
    api
      .request<{ data: Json }>(fill(item.get.path, values))
      .then((r) => {
        if (active) setRecord(r.data);
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof ApiError && e.message
              ? e.message
              : fr
                ? 'Fiche introuvable.'
                : 'Record not found.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, tick]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) =>
      e.key === 'Escape' && !document.querySelector('.bo-modal') && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  const readable = views.filter((v) => allowed(v, user));
  const direct = readable.filter((v) => !v.binary && pathParams(v.path).every((p) => p in values));
  const downloads = readable.filter((v) => !direct.includes(v));
  const status =
    record && typeof record === 'object' && !Array.isArray(record)
      ? ((record as Row).status ?? (record as Row).state)
      : null;
  const refresh = () => {
    setTick((t) => t + 1);
    onChanged();
  };
  return (
    <div className="bo-drawer-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        className="bo-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bo-detail-title"
      >
        <header className="bo-drawer-head">
          <div className="bo-drawer-title">
            <h2 id="bo-detail-title">
              {recordTitle(record, locale) || word(item.path.split('/').slice(-2, -1)[0], locale)}
            </h2>
            {typeof status === 'string' && (
              <Badge tone={valueTone(status)}>{valueLabel(status, locale)}</Badge>
            )}
          </div>
          <button
            type="button"
            className="bo-icon-button"
            aria-label={fr ? 'Fermer' : 'Close'}
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <ActionBar
          ops={[...actions, ...downloads]}
          manifest={manifest}
          locale={locale}
          user={user}
          context={values}
          record={record}
          onDone={refresh}
        />
        {direct.length > 0 && (
          <div className="bo-tabs bo-drawer-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'record'}
              onClick={() => setTab('record')}
            >
              {fr ? 'Fiche' : 'Record'}
            </button>
            {direct.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={tab === v.id}
                onClick={() => setTab(v.id)}
              >
                {operationLabel(v, locale)}
              </button>
            ))}
          </div>
        )}
        <div className="bo-drawer-body">
          {error && (
            <p className="bo-error" role="alert">
              <Icon name="alert" size={18} /> {error}
            </p>
          )}
          {tab === 'record' ? (
            loading ? (
              <p className="bo-muted" role="status">
                {fr ? 'Chargement…' : 'Loading…'}
              </p>
            ) : (
              record !== null && <DataView value={record} locale={locale} />
            )
          ) : (
            <SubView
              key={tab + tick}
              op={direct.find((v) => v.id === tab)!}
              values={values}
              manifest={manifest}
              locale={locale}
              user={user}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

function SubView({
  op,
  values,
  manifest,
  locale,
  user,
}: {
  op: Operation;
  values: Record<string, string | number>;
  manifest: Manifest;
  locale: Locale;
  user: User;
}) {
  return (
    <ResourceList
      op={op}
      context={values}
      manifest={manifest}
      locale={locale}
      user={user}
      embedded
    />
  );
}

/** A list endpoint: filters from its query parameters, table, pagination, item drawer and creation. */
export function ResourceList({
  op,
  context,
  manifest,
  locale,
  user,
  item,
  creates = [],
  embedded,
}: {
  op: Operation;
  context: Record<string, string | number>;
  manifest: Manifest;
  locale: Locale;
  user: User;
  item?: Item | null;
  creates?: Operation[];
  embedded?: boolean;
}) {
  const fr = locale === 'fr',
    api = createApi('', locale);
  const filters = op.params.filter((p) => p.in === 'query' && p.name !== 'page');
  const [draft, setDraft] = useState<Record<string, string>>({}),
    [applied, setApplied] = useState<Record<string, string>>({}),
    [page, setPage] = useState(1),
    [data, setData] = useState<Json>(null),
    [meta, setMeta] = useState<PageMeta | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [open, setOpen] = useState<Row | null>(null),
    [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const pageable = op.params.some((p) => p.name === 'page');
    api
      .request<{ data: Json; meta?: PageMeta }>(
        operationUrl(op, { ...context, ...applied, ...(pageable ? { page } : {}) }),
      )
      .then((r) => {
        if (!active) return;
        const payload = r && typeof r === 'object' && 'data' in r ? r.data : (r as Json);
        setData(payload);
        setMeta(r?.meta && typeof r.meta === 'object' && 'last_page' in r.meta ? r.meta : null);
      })
      .catch((e) => {
        if (!active) return;
        setData(null);
        setError(
          e instanceof ApiError && e.message
            ? e.message
            : fr
              ? 'Impossible de charger cette liste.'
              : 'Could not load this list.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [op.id, JSON.stringify(context), JSON.stringify(applied), page, tick]);
  const rows = Array.isArray(data) ? (data as Row[]) : null;
  return (
    <section className={embedded ? 'bo-stack' : 'bo-card bo-table-card'}>
      {(filters.length > 0 || creates.length > 0) && (
        <form
          className="bo-filterbar"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied(draft);
            setPage(1);
          }}
        >
          {filters.map((p) => {
            const { schema } = unwrap(p.schema, manifest);
            const value = draft[p.name] ?? '';
            const set = (v: string) => setDraft({ ...draft, [p.name]: v });
            return (
              <label key={p.name} className="bo-field">
                <span>{fieldLabel(p.name, locale)}</span>
                {schema.enum ? (
                  <select value={value} onChange={(e) => set(e.target.value)}>
                    <option value="">{fr ? 'Tous' : 'All'}</option>
                    {schema.enum.map((x) => (
                      <option key={String(x)} value={String(x)}>
                        {valueLabel(String(x), locale)}
                      </option>
                    ))}
                  </select>
                ) : schema.type === 'boolean' ? (
                  <select value={value} onChange={(e) => set(e.target.value)}>
                    <option value="">{fr ? 'Tous' : 'All'}</option>
                    <option value="1">{fr ? 'Oui' : 'Yes'}</option>
                    <option value="0">{fr ? 'Non' : 'No'}</option>
                  </select>
                ) : (
                  <input
                    type={
                      schema.format === 'date'
                        ? 'date'
                        : schema.type === 'integer'
                          ? 'number'
                          : 'text'
                    }
                    value={value}
                    onChange={(e) => set(e.target.value)}
                  />
                )}
              </label>
            );
          })}
          {filters.length > 0 && (
            <button className="bo-secondary">
              <Icon name="filter" size={16} /> {fr ? 'Filtrer' : 'Filter'}
            </button>
          )}
          <span className="bo-filterbar-spacer" />
          <ActionBar
            ops={creates}
            manifest={manifest}
            locale={locale}
            user={user}
            context={context}
            onDone={() => setTick((t) => t + 1)}
          />
        </form>
      )}
      {error && (
        <p className="bo-error" role="alert">
          <Icon name="alert" size={18} /> {error}
        </p>
      )}
      {loading ? (
        <p className="bo-muted bo-empty-line" role="status">
          {fr ? 'Chargement…' : 'Loading…'}
        </p>
      ) : rows ? (
        <DataTable rows={rows} locale={locale} onOpen={item ? (row) => setOpen(row) : undefined} />
      ) : data !== null ? (
        <div className={embedded ? '' : 'bo-padded'}>
          <DataView value={data} locale={locale} />
        </div>
      ) : (
        !error && (
          <p className="bo-muted bo-empty-line">
            {fr ? 'Rien à afficher pour le moment.' : 'Nothing to show yet.'}
          </p>
        )
      )}
      {rows && (
        <Pager
          meta={meta}
          onPage={setPage}
          locale={locale}
          shown={rows.length}
          disabled={loading}
        />
      )}
      {open && item && (
        <ResourceDetail
          item={item}
          id={rowId(open, item.param)}
          row={open}
          manifest={manifest}
          locale={locale}
          user={user}
          context={context}
          onClose={() => setOpen(null)}
          onChanged={() => setTick((t) => t + 1)}
        />
      )}
    </section>
  );
}
