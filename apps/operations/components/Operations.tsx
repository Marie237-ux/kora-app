'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, createApi, type Locale, type User, type Schemas } from '@kora/api-client';
import { AuthPanel, MfaSetup, Preferences, t } from '@kora/ui';
import { SceneEditor } from './SceneEditor';
import { CatalogueEditor } from './CatalogueEditor';
import { MediaLibrary } from './MediaLibrary';
import { Agreements } from './Agreements';
import { HomeEditor } from './HomeEditor';
import { catalogueCopy } from './catalogue-copy';
import { Dashboard, type DashboardTarget } from './ops/Dashboard';
import { StockPage } from './ops/StockPage';
import {
  QueuePage,
  afterSalesQueue,
  missionsQueue,
  ordersQueue,
  preparationsQueue,
  requestsQueue,
  reviewsQueue,
  type QueueConfig,
} from './ops/QueuePage';
import { Icon, dateTime, initials } from './ops/ui';
import { loadManifest, type Manifest, type Operation } from './console/manifest';
import { assign, groups, modules, type Group, type Module } from './console/modules';
import { ContextPicker, ModuleView, RowDrawer, type Context } from './console/ModuleView';
import { CourierDay } from './console/CourierDay';
import type { Json } from './console/DataView';
import type { Item } from './console/ResourceView';

const queues: Partial<
  Record<
    string,
    {
      config: QueueConfig<never>;
      collection: string;
      id: (row: Record<string, Json>) => string;
      item?: string;
    }
  >
> = {
  orders: {
    config: ordersQueue as QueueConfig<never>,
    collection: '/api/v1/operations/orders',
    id: (r) => String(r.id),
  },
  preparations: {
    config: preparationsQueue as QueueConfig<never>,
    collection: '/api/v1/operations/preparations',
    id: (r) => String(r.order_id),
    item: '/api/v1/operations/orders/{id}/preparation',
  },
  missions: {
    config: missionsQueue as QueueConfig<never>,
    collection: '/api/v1/operations/missions',
    id: (r) => String(r.id),
  },
  'after-sales': {
    config: afterSalesQueue as QueueConfig<never>,
    collection: '/api/v1/operations/after-sales',
    id: (r) => String(r.id),
  },
  requests: {
    config: requestsQueue as QueueConfig<never>,
    collection: '/api/v1/operations/product-requests',
    id: (r) => String(r.id),
  },
  reviews: {
    config: reviewsQueue as QueueConfig<never>,
    collection: '/api/v1/operations/reviews',
    id: (r) => String(r.id),
  },
};

export function Operations({ locale }: { locale: Locale }) {
  const copy = t(locale),
    c = catalogueCopy(locale),
    api = createApi('', locale),
    fr = locale === 'fr';
  const [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [manifest, setManifest] = useState<Manifest | null>(null),
    [memberships, setMemberships] = useState<{ id: string; name: string }[]>([]),
    [view, setView] = useState('dashboard'),
    [stockView, setStockView] = useState<'balances' | 'movements'>('balances'),
    [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [visit, setVisit] = useState(0),
    [dirty, setDirty] = useState(false),
    [expanded, setExpanded] = useState(false),
    [drawer, setDrawer] = useState(false),
    [context, setContext] = useState<Context>({}),
    [row, setRow] = useState<{ module: string; row: Record<string, Json> } | null>(null);
  useEffect(() => {
    document.documentElement.lang = locale + '-CM';
    let active = true;
    api
      .me()
      .then((r) => {
        if (active) setUser(r.data);
      })
      .catch((e) => {
        if (active && (!(e instanceof ApiError) || e.status !== 401)) setError(copy.networkError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [locale]);
  useEffect(() => {
    if (!user) return;
    void loadManifest()
      .then(setManifest)
      .catch(() => setError(copy.networkError));
    api
      .request<{ data: { enabled: boolean; suppliers: { id: string; name: string }[] } }>(
        '/api/v1/supplier-portal',
      )
      .then((r) => setMemberships(r.data.enabled ? r.data.suppliers : []))
      .catch(() => setMemberships([]));
  }, [user?.id]);
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (modules.some((m) => m.key === hash)) setView(hash);
    try {
      setExpanded(localStorage.getItem('kora.ops.rail') === 'open');
    } catch {}
  }, []);
  const owner = useMemo(
    () => (manifest ? assign(manifest.operations).owner : new Map<string, Operation[]>()),
    [manifest],
  );
  const has = (p: string) => !!user?.permissions.includes(p);
  const staffModule = (m: Module) =>
    m.permission
      ? has(m.permission)
      : (owner.get(m.key) ?? []).some((o) => o.permission && has(o.permission));
  const visibleIn = (g: Group) =>
    g.modules.filter((m) => {
      if (g.audience === 'courier') return has('missions.own');
      if (g.audience === 'supplier') return memberships.length > 0;
      if (m.custom === 'dashboard') return false;
      return staffModule(m);
    });
  const staffVisible = groups.filter((g) => !g.audience).some((g) => visibleIn(g).length > 0);
  const visibleGroups = groups
    .map((g) => ({
      ...g,
      modules: g.key === 'pilot' && staffVisible ? [g.modules[0], ...visibleIn(g)] : visibleIn(g),
    }))
    .filter((g) => g.modules.length);
  const visibleModules = visibleGroups.flatMap((g) => g.modules);
  const current = visibleModules.find((m) => m.key === view) ?? visibleModules[0];
  const group = visibleGroups.find((g) => g.modules.includes(current!));
  const needsMfa =
    !!user && user.permissions.length > 0 && !(user.mfa_enabled && user.mfa_verified);
  const ready = !!user && !needsMfa && !!manifest && visibleModules.length > 0;
  function navigate(
    next: string,
    options: { query?: string; stock?: 'balances' | 'movements' } = {},
  ) {
    if (dirty && !window.confirm(c.discard)) return;
    setDirty(false);
    setView(next);
    setQuery(options.query ?? '');
    setStockView(options.stock ?? 'balances');
    setVisit((v) => v + 1);
    setDrawer(false);
    setRow(null);
    window.history.replaceState(null, '', '#' + next);
    window.scrollTo({ top: 0 });
  }
  function fromDashboard(target: DashboardTarget) {
    if (target === 'movements') navigate('stock', { stock: 'movements' });
    else navigate(target);
  }
  function toggleRail() {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem('kora.ops.rail', next ? 'open' : 'closed');
    } catch {}
  }
  async function logout() {
    if (dirty && !window.confirm(c.discard)) return;
    try {
      await api.request('/api/v1/auth/logout', { method: 'POST' });
      setUser(null);
      setManifest(null);
      setDirty(false);
    } catch {
      setError(copy.networkError);
    }
  }
  if (!ready) {
    const waiting = loading || (!!user && !needsMfa && !manifest);
    return (
      <div className="bo-auth">
        <header className="bo-auth-head">
          <img src="/brand/logo.png" alt="KORA" width="132" height="66" />
          <Preferences locale={locale} />
        </header>
        <main id="operations-main" className="bo-auth-main">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {waiting ? (
            <p role="status">{copy.loading}</p>
          ) : !user ? (
            <AuthPanel locale={locale} onAuth={setUser} />
          ) : needsMfa ? (
            <MfaSetup locale={locale} />
          ) : (
            <div className="stack">
              <p className="error" role="alert">
                {copy.permissionDenied}
              </p>
              <button onClick={() => void logout()}>{copy.logout}</button>
            </div>
          )}
        </main>
      </div>
    );
  }
  const module = current!;
  const ops = owner.get(module.key) ?? [];
  const needs = (name: string) => ops.some((o) => o.path.includes('{' + name + '}'));
  const contextKind = needs('book') ? 'book' : needs('supplier') ? 'supplier' : null;
  const contextReady = !contextKind || !!context[contextKind];
  const queue = queues[module.custom ?? ''];
  let overview: ReactNode = null;
  switch (module.custom) {
    case 'dashboard':
      overview = <Dashboard key={visit} locale={locale} user={user!} go={fromDashboard} />;
      break;
    case 'catalogue':
      overview = (
        <CatalogueEditor
          key={module.key + visit}
          locale={locale}
          user={user!}
          entity={module.entity!}
          onDirtyChange={setDirty}
          initialQuery={query}
        />
      );
      break;
    case 'agreements':
      overview = <Agreements locale={locale} user={user!} />;
      break;
    case 'media':
      overview = <MediaLibrary locale={locale} user={user!} />;
      break;
    case 'content':
      overview = <SceneEditor locale={locale} user={user!} onDirtyChange={setDirty} />;
      break;
    case 'home':
      overview = <HomeEditor locale={locale} user={user!} onDirtyChange={setDirty} />;
      break;
    case 'stock':
      overview = <StockPage key={visit} locale={locale} user={user!} initialView={stockView} />;
      break;
    case 'courier-day':
      overview = <CourierDay locale={locale} manifest={manifest!} />;
      break;
    default:
      if (queue)
        overview = (
          <QueuePage
            key={module.key + visit}
            locale={locale}
            config={queue.config}
            onOpen={(r) =>
              setRow({ module: module.key, row: r as unknown as Record<string, Json> })
            }
          />
        );
  }
  const override: Item | undefined = queue?.item
    ? {
        path: queue.item,
        param: 'id',
        get: manifest!.operations.find((o) => o.method === 'get' && o.path === queue.item) ?? null,
      }
    : undefined;
  return (
    <div
      className="bo-shell"
      data-rail={expanded ? 'open' : 'closed'}
      data-drawer={drawer || undefined}
    >
      <a className="skip-link" href="#operations-main">
        {fr ? 'Aller au contenu' : 'Skip to content'}
      </a>
      <aside className="bo-rail" aria-label={copy.ops}>
        <a className="bo-rail-logo" href={'/' + locale} aria-label="KORA">
          <img src="/brand/logo.png" alt="" width="300" height="150" />
        </a>
        <nav className="bo-rail-nav">
          <div className="bo-rail-group">
            <button
              type="button"
              className="bo-rail-item bo-rail-toggle"
              aria-expanded={expanded}
              onClick={toggleRail}
            >
              <Icon name="menu" />
              <span className="bo-rail-label">
                {expanded
                  ? fr
                    ? 'Réduire le menu'
                    : 'Collapse menu'
                  : fr
                    ? 'Déplier le menu'
                    : 'Expand menu'}
              </span>
            </button>
          </div>
          {[visibleGroups.filter((g) => !g.audience), visibleGroups.filter((g) => g.audience)].map(
            (set, i) =>
              set.length ? (
                <div className="bo-rail-group" key={i}>
                  {set.map((g) => (
                    <a
                      key={g.key}
                      className="bo-rail-item"
                      href={'#' + g.modules[0].key}
                      aria-current={g === group ? 'page' : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(g.modules[0].key);
                      }}
                    >
                      <Icon name={g.icon} />
                      <span className="bo-rail-label">{g.title[locale]}</span>
                    </a>
                  ))}
                </div>
              ) : null,
          )}
        </nav>
        <div className="bo-rail-group bo-rail-foot">
          <span className="bo-rail-avatar" title={user!.name}>
            {initials(user!.name)}
          </span>
          <button type="button" className="bo-rail-item" onClick={() => void logout()}>
            <Icon name="logout" />
            <span className="bo-rail-label">{copy.logout}</span>
          </button>
        </div>
      </aside>
      <button
        type="button"
        className="bo-scrim"
        aria-label={fr ? 'Fermer le menu' : 'Close menu'}
        tabIndex={-1}
        onClick={() => setDrawer(false)}
      />
      <div className="bo-body">
        <header className="bo-header">
          <button
            type="button"
            className="bo-icon-button bo-menu-button"
            aria-label={fr ? 'Ouvrir le menu' : 'Open menu'}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" />
          </button>
          <div className="bo-title">
            <h1>{module.title[locale]}</h1>
            <p>{module.subtitle[locale]}</p>
          </div>
          <div className="bo-header-tools">
            {has('catalogue.read') && (
              <form
                className="bo-search"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (search.trim()) navigate('products', { query: search.trim() });
                }}
              >
                <Icon name="search" size={18} />
                <label className="sr-only" htmlFor="bo-search">
                  {fr ? 'Rechercher un produit' : 'Search a product'}
                </label>
                <input
                  id="bo-search"
                  value={search}
                  maxLength={120}
                  placeholder={fr ? 'Rechercher un produit, SKU…' : 'Search a product, SKU…'}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </form>
            )}
            {has('purchases.read') && <Notifications locale={locale} />}
            <AccountMenu user={user!} locale={locale} onLogout={() => void logout()} />
          </div>
        </header>
        {group && group.modules.length > 1 && (
          <nav className="bo-subnav" aria-label={group.title[locale]}>
            {group.modules.map((m) => (
              <a
                key={m.key}
                href={'#' + m.key}
                aria-current={m === module ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(m.key);
                }}
              >
                <Icon name={m.icon} size={16} />
                {m.title[locale]}
              </a>
            ))}
          </nav>
        )}
        <main id="operations-main" className="bo-main">
          <p className="bo-dev-note">{copy.development}</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {contextKind && (
            <ContextPicker
              kind={contextKind}
              locale={locale}
              value={context[contextKind]}
              onChange={(v) => setContext((x) => ({ ...x, [contextKind]: v }))}
            />
          )}
          {contextReady && (
            <ModuleView
              key={module.key + '|' + (contextKind ? context[contextKind] : '') + '|' + visit}
              ops={ops}
              manifest={manifest!}
              user={user!}
              locale={locale}
              context={contextKind ? { [contextKind]: context[contextKind] } : {}}
              custom={module.custom}
              overview={overview}
            />
          )}
          {row && queue && row.module === module.key && (
            <RowDrawer
              manifest={manifest!}
              ops={ops}
              collection={queue.collection}
              row={row.row}
              id={queue.id(row.row)}
              locale={locale}
              user={user!}
              context={{}}
              override={override}
              onClose={() => setRow(null)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !ref.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function Notifications({ locale }: { locale: Locale }) {
  const fr = locale === 'fr',
    api = createApi('', locale);
  const { open, setOpen, ref } = usePopover();
  const [list, setList] = useState<Schemas['OperationalNotification'][] | null>(null),
    [unread, setUnread] = useState(0);
  function load() {
    api
      .request<{ data: Schemas['OperationalNotification'][]; unread_total: number }>(
        '/api/v1/operations/notifications?page=1',
      )
      .then((r) => {
        setList(r.data.slice(0, 6));
        setUnread(r.unread_total);
      })
      .catch(() => setList([]));
  }
  useEffect(load, [locale]);
  async function read(id: string) {
    try {
      await api.request('/api/v1/operations/notifications/' + id + '/read', { method: 'POST' });
      load();
    } catch {}
  }
  return (
    <div className="bo-popover-wrap" ref={ref}>
      <button
        type="button"
        className="bo-icon-button bo-bell"
        aria-expanded={open}
        aria-label={(fr ? 'Notifications' : 'Notifications') + (unread ? ' · ' + unread : '')}
        onClick={() => {
          setOpen(!open);
          if (!open) load();
        }}
      >
        <Icon name="bell" />
        {!!unread && <span className="bo-dot-badge" aria-hidden="true" />}
      </button>
      {open && (
        <div className="bo-popover">
          <p className="bo-popover-title">
            {fr ? 'Notifications' : 'Notifications'}
            {!!unread && <span>{unread + (fr ? ' non lue(s)' : ' unread')}</span>}
          </p>
          {!list ? (
            <p className="bo-muted">{fr ? 'Chargement…' : 'Loading…'}</p>
          ) : !list.length ? (
            <p className="bo-muted">{fr ? 'Aucune notification.' : 'No notifications.'}</p>
          ) : (
            <ul className="bo-notifications">
              {list.map((n) => (
                <li key={n.id} data-unread={!n.read_at || undefined}>
                  <strong>{n.title}</strong>
                  <span>{dateTime(n.created_at, locale)}</span>
                  {!n.read_at && (
                    <button
                      type="button"
                      className="bo-link-button"
                      onClick={() => void read(n.id)}
                    >
                      {fr ? 'Marquer comme lue' : 'Mark as read'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu({
  user,
  locale,
  onLogout,
}: {
  user: User;
  locale: Locale;
  onLogout: () => void;
}) {
  const fr = locale === 'fr',
    copy = t(locale);
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="bo-popover-wrap" ref={ref}>
      <button
        type="button"
        className="bo-account"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="bo-avatar">{initials(user.name)}</span>
        <span className="bo-account-text">
          <strong>{user.name}</strong>
          <span>{fr ? 'Équipe KORA' : 'KORA team'}</span>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className="bo-popover bo-account-menu">
          <p className="bo-popover-title">
            {user.name}
            <span>{user.email}</span>
          </p>
          <Preferences locale={locale} />
          <a
            className="bo-menu-link"
            href={
              (process.env.NEXT_PUBLIC_STOREFRONT_URL ?? 'http://localhost:4321') + '/' + locale
            }
          >
            <Icon name="external" size={18} /> {copy.catalogue}
          </a>
          <button type="button" className="bo-menu-link" onClick={onLogout}>
            <Icon name="logout" size={18} /> {copy.logout}
          </button>
        </div>
      )}
    </div>
  );
}
