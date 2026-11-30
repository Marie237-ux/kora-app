'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, createApi, type Locale, type User } from '@kora/api-client';
import { Icon, Tabs } from '../ops/ui';
import { DataView, type Json } from './DataView';
import { operationHelp, operationLabel } from './labels';
import { allowed, classify, type Manifest, type Operation } from './manifest';
import { OperationDialog } from './OperationDialog';
import { ResourceDetail, ResourceList, type Item } from './ResourceView';

export type Context = Record<string, string>;

/** Paths a designed screen already handles, so the generic tabs do not repeat them. */
const handled: Record<string, RegExp> = {
  catalogue: /\/operations\/catalogue\/(\{entity\}|lookups)/,
  media: /\/operations\/media/,
  agreements: /\/operations\/pricing\//,
  content: /\/operations\/content\//,
  stock: /\/operations\/inventory\/(balances|movements)$/,
  orders: /\/operations\/orders$/,
  preparations: /\/operations\/preparations$/,
  missions: /\/operations\/missions$/,
  'after-sales': /\/operations\/after-sales$/,
  requests: /\/operations\/product-requests$/,
  reviews: /\/operations\/reviews$/,
  'courier-day': /\/courier\/day$/,
};

export function ModuleView({
  ops,
  manifest,
  user,
  locale,
  context,
  custom,
  overview,
}: {
  ops: Operation[];
  manifest: Manifest;
  user: User;
  locale: Locale;
  context: Context;
  custom?: string;
  overview?: ReactNode;
}) {
  const fr = locale === 'fr';
  const visible = ops.filter((o) => allowed(o, user));
  const skip = custom ? handled[custom] : undefined;
  // Editors (catalogue, media…) own every matching operation; designed lists only own their read.
  const editor = ['catalogue', 'media', 'agreements', 'content'].includes(custom ?? '');
  const generic = visible.filter((o) => !skip?.test(o.path) || (!editor && o.method !== 'get'));
  const { lists, settings, lookups, standalone, itemOf } = useMemo(
    () => classify(generic),
    [generic.length],
  );
  const consultations = [...lookups, ...standalone.filter((o) => o.method === 'get')];
  const actions = standalone.filter((o) => o.method !== 'get');
  const tabs: { value: string; label: string }[] = [
    ...(overview ? [{ value: 'overview', label: fr ? 'Vue d’ensemble' : 'Overview' }] : []),
    ...lists.map((l) => ({ value: l.id, label: operationLabel(l, locale) })),
    ...(settings.length ? [{ value: 'settings', label: fr ? 'Réglages' : 'Settings' }] : []),
    ...(consultations.length
      ? [{ value: 'consult', label: fr ? 'Consultations' : 'Lookups' }]
      : []),
    ...(actions.length ? [{ value: 'actions', label: fr ? 'Actions' : 'Actions' }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.value ?? '');
  const current = tabs.some((x) => x.value === tab) ? tab : tabs[0]?.value;
  if (!tabs.length)
    return (
      <p className="bo-muted">
        {fr
          ? 'Aucune opération accessible avec vos droits.'
          : 'No operation available with your permissions.'}
      </p>
    );
  const list = lists.find((l) => l.id === current);
  return (
    <div className="bo-stack">
      {tabs.length > 1 && (
        <div className="bo-module-tabs">
          <Tabs
            label={fr ? 'Rubriques' : 'Sections'}
            value={current}
            options={tabs}
            onChange={setTab}
          />
        </div>
      )}
      {current === 'overview' && overview}
      {list && (
        <ResourceList
          key={list.id + JSON.stringify(context)}
          op={list}
          context={context}
          manifest={manifest}
          locale={locale}
          user={user}
          item={itemOf(list.path)}
          creates={generic.filter((o) => o.path === list.path && o.method !== 'get')}
        />
      )}
      {current === 'settings' &&
        settings.map((s) => (
          <SettingsCard
            key={s.id}
            op={s}
            ops={generic}
            manifest={manifest}
            locale={locale}
            user={user}
            context={context}
          />
        ))}
      {current === 'consult' && (
        <OperationCards ops={consultations} manifest={manifest} locale={locale} context={context} />
      )}
      {current === 'actions' && (
        <OperationCards ops={actions} manifest={manifest} locale={locale} context={context} />
      )}
    </div>
  );
}

/** Cards already say « Ouvrir le formulaire »: the title only needs the subject. */
function cardTitle(op: Operation, locale: Locale) {
  const label = operationLabel(op, locale).replace(/^(Ajouter|Add) · /, '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function OperationCards({
  ops,
  manifest,
  locale,
  context,
}: {
  ops: Operation[];
  manifest: Manifest;
  locale: Locale;
  context: Context;
}) {
  const [active, setActive] = useState<Operation | null>(null);
  const fr = locale === 'fr';
  return (
    <>
      <div className="bo-op-grid">
        {ops.map((op) => (
          <article key={op.id} className="bo-card bo-op-card">
            <h3>{cardTitle(op, locale)}</h3>
            <p>{operationHelp(op)}</p>
            <button type="button" className="bo-secondary" onClick={() => setActive(op)}>
              {op.binary
                ? fr
                  ? 'Télécharger'
                  : 'Download'
                : op.method === 'get'
                  ? fr
                    ? 'Consulter'
                    : 'View'
                  : fr
                    ? 'Ouvrir le formulaire'
                    : 'Open form'}
              <Icon name="chevronRight" size={16} />
            </button>
          </article>
        ))}
      </div>
      {active && (
        <OperationDialog
          op={active}
          manifest={manifest}
          locale={locale}
          context={context}
          onClose={() => setActive(null)}
        />
      )}
    </>
  );
}

function SettingsCard({
  op,
  ops,
  manifest,
  locale,
  user,
  context,
}: {
  op: Operation;
  ops: Operation[];
  manifest: Manifest;
  locale: Locale;
  user: User;
  context: Context;
}) {
  const fr = locale === 'fr';
  const [data, setData] = useState<Json>(null),
    [error, setError] = useState(''),
    [tick, setTick] = useState(0),
    [editing, setEditing] = useState<Operation | null>(null);
  const writers = ops.filter((o) => o.path === op.path && o.method !== 'get' && allowed(o, user));
  useEffect(() => {
    createApi('', locale)
      .request<{ data: Json }>(
        op.path.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(context[k] ?? '')),
      )
      .then((r) => setData(r.data))
      .catch((e) =>
        setError(
          e instanceof ApiError && e.message
            ? e.message
            : fr
              ? 'Lecture impossible.'
              : 'Could not read.',
        ),
      );
  }, [tick, JSON.stringify(context)]);
  return (
    <section className="bo-card bo-panel">
      <header className="bo-panel-head">
        <h2>{operationLabel(op, locale)}</h2>
        {writers.map((w) => (
          <button key={w.id} type="button" className="bo-primary" onClick={() => setEditing(w)}>
            <Icon name="edit" size={16} /> {fr ? 'Modifier' : 'Edit'}
          </button>
        ))}
      </header>
      <p className="bo-panel-sub">{operationHelp(op)}</p>
      {error ? (
        <p className="bo-error">{error}</p>
      ) : data === null ? (
        <p className="bo-muted">
          {fr ? 'Aucun réglage enregistré pour le moment.' : 'Nothing configured yet.'}
        </p>
      ) : (
        <DataView value={data} locale={locale} />
      )}
      {editing && (
        <OperationDialog
          op={editing}
          manifest={manifest}
          locale={locale}
          context={context}
          record={data ?? undefined}
          onDone={() => setTick((t) => t + 1)}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

/** Opens the generic record drawer for a row of a designed list. */
export function RowDrawer({
  manifest,
  ops,
  collection,
  row,
  id,
  locale,
  user,
  context,
  onClose,
  override,
}: {
  manifest: Manifest;
  ops: Operation[];
  collection: string;
  row: Record<string, Json>;
  id: string;
  locale: Locale;
  user: User;
  context: Context;
  onClose: () => void;
  override?: Item;
}) {
  const item = override ?? classify(ops).itemOf(collection);
  if (!item) return null;
  return (
    <ResourceDetail
      item={item}
      id={id}
      row={row}
      manifest={manifest}
      locale={locale}
      user={user}
      context={context}
      onClose={onClose}
      onChanged={() => {}}
    />
  );
}

/** Account selectors for modules scoped by an accounting book or a supplier account. */
export function ContextPicker({
  kind,
  locale,
  value,
  onChange,
}: {
  kind: 'book' | 'supplier';
  locale: Locale;
  value?: string;
  onChange: (value: string) => void;
}) {
  const fr = locale === 'fr';
  const [options, setOptions] = useState<{ id: string; label: string }[] | null>(null);
  useEffect(() => {
    const api = createApi('', locale);
    const load =
      kind === 'book'
        ? api
            .request<{ data: { id: string; mode: string; label: Record<string, string> }[] }>(
              '/api/v1/operations/accounting/books?page=1',
            )
            .then((r) =>
              r.data.map((b) => ({
                id: b.id,
                label:
                  (b.label[locale] || b.label.fr) +
                  (b.mode === 'demo' ? (fr ? ' · démonstration' : ' · demo') : ''),
              })),
            )
        : api
            .request<{ data: { suppliers: { id: string; name: string }[] } }>(
              '/api/v1/supplier-portal',
            )
            .then((r) => r.data.suppliers.map((s) => ({ id: s.id, label: s.name })));
    load
      .then((o) => {
        setOptions(o);
        if (!value && o[0]) onChange(o[0].id);
      })
      .catch(() => setOptions([]));
  }, [kind, locale]);
  return (
    <div className="bo-card bo-context">
      <Icon name={kind === 'book' ? 'handshake' : 'factory'} size={20} />
      <label className="bo-field">
        <span>
          {kind === 'book'
            ? fr
              ? 'Livre comptable'
              : 'Accounting book'
            : fr
              ? 'Compte fournisseur'
              : 'Supplier account'}
        </span>
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={!options?.length}
        >
          {!options ? (
            <option>{fr ? 'Chargement…' : 'Loading…'}</option>
          ) : !options.length ? (
            <option value="">
              {kind === 'book'
                ? fr
                  ? 'Aucun livre : créez-en un dans « Plan et paramétrage »'
                  : 'No book yet: create one in Setup'
                : fr
                  ? 'Aucun compte fournisseur actif'
                  : 'No active supplier account'}
            </option>
          ) : (
            options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))
          )}
        </select>
      </label>
    </div>
  );
}
