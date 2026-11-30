'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, createApi, type Locale, type PageMeta, type Schemas } from '@kora/api-client';
import { formatXaf } from '@kora/design-tokens';
import {
  Badge,
  Icon,
  Kpi,
  Pager,
  TableState,
  Tabs,
  dateTime,
  number,
  type IconName,
  type Tone,
} from './ui';

type Text = { fr: string; en: string };
type Status = { value: string; label: Text; tone: Tone };
type Column<T> = { label: Text; render: (row: T, locale: Locale) => ReactNode; align?: 'end' };
export type QueueConfig<T> = {
  endpoint: string;
  param: 'status' | 'state';
  statuses: Status[];
  kpis: { status: string; icon: IconName }[];
  totalIcon: IconName;
  totalLabel: Text;
  columns: Column<T>[];
  status: (row: T) => string;
  key: (row: T) => string;
  empty: Text;
};

export function QueuePage<T>({
  locale,
  config,
  onOpen,
}: {
  locale: Locale;
  config: QueueConfig<T>;
  onOpen?: (row: T) => void;
}) {
  const api = createApi('', locale),
    fr = locale === 'fr';
  const [rows, setRows] = useState<T[]>([]),
    [meta, setMeta] = useState<PageMeta | null>(null),
    [page, setPage] = useState(1),
    [status, setStatus] = useState(''),
    [counts, setCounts] = useState<Record<string, number | null>>({}),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const label = (s: string) => config.statuses.find((x) => x.value === s);
  useEffect(() => {
    let active = true;
    const statuses = ['', ...config.kpis.map((k) => k.status)];
    void Promise.all(
      statuses.map((s) =>
        api
          .request<{ meta: PageMeta }>(
            config.endpoint + '?page=1' + (s ? '&' + config.param + '=' + s : ''),
          )
          .then((r) => [s, r.meta.total] as const)
          .catch(() => [s, null] as const),
      ),
    ).then((pairs) => {
      if (active) setCounts(Object.fromEntries(pairs));
    });
    return () => {
      active = false;
    };
  }, [config.endpoint, locale]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .request<{ data: T[]; meta: PageMeta }>(
        config.endpoint + '?page=' + page + (status ? '&' + config.param + '=' + status : ''),
      )
      .then((r) => {
        if (!active) return;
        setRows(r.data);
        setMeta(r.meta);
      })
      .catch((e) => {
        if (!active) return;
        setRows([]);
        setMeta(null);
        setError(
          e instanceof ApiError && e.message
            ? e.message
            : fr
              ? 'Impossible de charger cette liste. Réessayez.'
              : 'Could not load this list. Try again.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [config.endpoint, page, status, locale]);
  const count = (s: string) => (counts[s] == null ? '—' : number(counts[s] as number, locale));
  return (
    <div className="bo-stack">
      <div className="bo-kpis">
        <Kpi
          icon={config.totalIcon}
          tone="blue"
          label={config.totalLabel[locale]}
          value={count('')}
        />
        {config.kpis.map((k) => {
          const s = label(k.status)!;
          return (
            <Kpi
              key={k.status}
              icon={k.icon}
              tone={s.tone}
              label={s.label[locale]}
              value={count(k.status)}
            />
          );
        })}
      </div>
      <section className="bo-card bo-table-card">
        <div className="bo-table-tools">
          <Tabs
            label={fr ? 'Filtrer par statut' : 'Filter by status'}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={[
              { value: '', label: fr ? 'Tous' : 'All' },
              ...config.statuses.map((s) => ({ value: s.value, label: s.label[locale] })),
            ]}
          />
        </div>
        {error && (
          <p className="bo-error" role="alert">
            <Icon name="alert" size={18} /> {error}
          </p>
        )}
        <div className="bo-table-scroll">
          <table className="bo-table">
            <thead>
              <tr>
                {config.columns.map((c) => (
                  <th key={c.label.fr} className={c.align === 'end' ? 'is-end' : undefined}>
                    {c.label[locale]}
                  </th>
                ))}
                <th>{fr ? 'Statut' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              <TableState
                loading={loading}
                empty={!rows.length}
                colSpan={config.columns.length + 1}
                locale={locale}
                emptyText={config.empty[locale]}
              />
              {!loading &&
                rows.map((row) => {
                  const s = label(config.status(row));
                  return (
                    <tr
                      key={config.key(row)}
                      className={onOpen ? 'bo-clickable' : undefined}
                      tabIndex={onOpen ? 0 : undefined}
                      onClick={onOpen ? () => onOpen(row) : undefined}
                      onKeyDown={onOpen ? (e) => e.key === 'Enter' && onOpen(row) : undefined}
                    >
                      {config.columns.map((c) => (
                        <td key={c.label.fr} className={c.align === 'end' ? 'is-end' : undefined}>
                          {c.render(row, locale)}
                        </td>
                      ))}
                      <td>
                        <Badge tone={s?.tone ?? 'gray'}>
                          {s?.label[locale] ?? config.status(row)}
                        </Badge>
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
          shown={rows.length}
          disabled={loading}
        />
      </section>
    </div>
  );
}

const strong = (value: ReactNode, sub?: ReactNode) => (
  <div className="bo-cell-main">
    <strong>{value}</strong>
    {sub && <span>{sub}</span>}
  </div>
);
const s = (value: string, fr: string, en: string, tone: Tone): Status => ({
  value,
  label: { fr, en },
  tone,
});

type Order = Schemas['Order'];
export const ordersQueue: QueueConfig<Order> = {
  endpoint: '/api/v1/operations/orders',
  param: 'status',
  statuses: [
    s('awaiting_payment', 'En attente de paiement', 'Awaiting payment', 'amber'),
    s('payment_review', 'Paiement à vérifier', 'Payment review', 'violet'),
    s('paid', 'Payée', 'Paid', 'green'),
    s('expired', 'Expirée', 'Expired', 'gray'),
    s('cancelled', 'Annulée', 'Cancelled', 'red'),
  ],
  kpis: [
    { status: 'paid', icon: 'check' },
    { status: 'payment_review', icon: 'wallet' },
    { status: 'awaiting_payment', icon: 'clock' },
  ],
  totalIcon: 'cart',
  totalLabel: { fr: 'Commandes', en: 'Orders' },
  columns: [
    {
      label: { fr: 'Commande', en: 'Order' },
      render: (o, l) => strong(o.number, dateTime(o.created_at, l)),
    },
    {
      label: { fr: 'Articles', en: 'Items' },
      render: (o, l) => {
        const qty = o.lines.reduce((sum, line) => sum + line.quantity, 0);
        return strong(
          o.lines[0]?.name ?? '—',
          o.lines.length > 1
            ? (l === 'fr' ? '+ ' : '+ ') +
                (o.lines.length - 1) +
                (l === 'fr' ? ' autre(s) · ' : ' more · ') +
                qty +
                (l === 'fr' ? ' unités' : ' units')
            : qty + (l === 'fr' ? ' unité(s)' : ' unit(s)'),
        );
      },
    },
    {
      label: { fr: 'Livraison', en: 'Delivery' },
      render: (o) => o.delivery.address.district || '—',
    },
    {
      label: { fr: 'Payée le', en: 'Paid on' },
      render: (o, l) => dateTime(o.paid_at, l),
    },
    {
      label: { fr: 'Total', en: 'Total' },
      align: 'end',
      render: (o, l) => <strong className="bo-num">{formatXaf(o.total, l)}</strong>,
    },
  ],
  status: (o) => o.status,
  key: (o) => o.id,
  empty: { fr: 'Aucune commande pour ce filtre.', en: 'No orders for this filter.' },
};

type Preparation = Schemas['OrderPreparationQueueItem'];
export const preparationsQueue: QueueConfig<Preparation> = {
  endpoint: '/api/v1/operations/preparations',
  param: 'status',
  statuses: [
    s('not_started', 'À démarrer', 'Not started', 'gray'),
    s('partial', 'En cours', 'In progress', 'blue'),
    s('anomaly', 'Anomalie', 'Anomaly', 'red'),
    s('ready', 'Prête', 'Ready', 'green'),
  ],
  kpis: [
    { status: 'not_started', icon: 'clock' },
    { status: 'anomaly', icon: 'alert' },
    { status: 'ready', icon: 'check' },
  ],
  totalIcon: 'clipboard',
  totalLabel: { fr: 'Commandes à préparer', en: 'Orders to prepare' },
  columns: [
    { label: { fr: 'Commande', en: 'Order' }, render: (p) => strong(p.number) },
    { label: { fr: 'Payée le', en: 'Paid on' }, render: (p, l) => dateTime(p.paid_at, l) },
    {
      label: { fr: 'Créneau', en: 'Slot' },
      render: (p, l) => dateTime(p.slot_date, l, false),
    },
    {
      label: { fr: 'Progression', en: 'Progress' },
      render: (p) => {
        const pct = p.required_quantity
          ? Math.round((p.prepared_quantity / p.required_quantity) * 100)
          : 0;
        return (
          <div className="bo-progress">
            <span className="bo-progress-bar">
              <span style={{ width: pct + '%' }} />
            </span>
            <span className="bo-num">
              {p.prepared_quantity}/{p.required_quantity}
            </span>
          </div>
        );
      },
    },
    {
      label: { fr: 'Anomalies', en: 'Anomalies' },
      align: 'end',
      render: (p) => (
        <span className={'bo-num' + (p.open_anomalies ? ' is-negative' : '')}>
          {p.open_anomalies}
        </span>
      ),
    },
  ],
  status: (p) => p.status,
  key: (p) => p.order_id,
  empty: { fr: 'Aucune commande à préparer.', en: 'No orders to prepare.' },
};

type Mission = Schemas['DeliveryMission'];
export const missionsQueue: QueueConfig<Mission> = {
  endpoint: '/api/v1/operations/missions',
  param: 'status',
  statuses: [
    s('unassigned', 'Non attribuée', 'Unassigned', 'amber'),
    s('assigned', 'Attribuée', 'Assigned', 'blue'),
    s('accepted', 'Acceptée', 'Accepted', 'blue'),
    s('in_transit', 'En route', 'In transit', 'violet'),
    s('incident', 'Incident', 'Incident', 'red'),
    s('awaiting_approval', 'À valider', 'Awaiting approval', 'orange'),
    s('delivered', 'Livrée', 'Delivered', 'green'),
    s('cancelled', 'Annulée', 'Cancelled', 'gray'),
  ],
  kpis: [
    { status: 'unassigned', icon: 'clock' },
    { status: 'in_transit', icon: 'truck' },
    { status: 'incident', icon: 'alert' },
  ],
  totalIcon: 'truck',
  totalLabel: { fr: 'Missions', en: 'Missions' },
  columns: [
    { label: { fr: 'Mission', en: 'Mission' }, render: (m) => strong(m.number, m.order.number) },
    {
      label: { fr: 'Créneau', en: 'Slot' },
      render: (m, l) =>
        m.order.slot
          ? strong(
              dateTime(m.order.slot.date, l, false),
              m.order.slot.starts_at + ' – ' + m.order.slot.ends_at,
            )
          : '—',
    },
    { label: { fr: 'Quartier', en: 'District' }, render: (m) => m.order.district || '—' },
    {
      label: { fr: 'Livreur', en: 'Courier' },
      render: (m, l) =>
        m.courier ? (
          (m.courier.public_name ?? '#' + m.courier.user_id)
        ) : (
          <span className="bo-muted">{l === 'fr' ? 'À attribuer' : 'To assign'}</span>
        ),
    },
    {
      label: { fr: 'Colis', en: 'Parcels' },
      align: 'end',
      render: (m) => <span className="bo-num">{m.packages}</span>,
    },
  ],
  status: (m) => m.status,
  key: (m) => m.id,
  empty: { fr: 'Aucune mission pour ce filtre.', en: 'No missions for this filter.' },
};

type AfterSales = Schemas['AfterSalesStaffCase'];
const afterSalesKinds: Record<string, Text> = {
  missing: { fr: 'Article manquant', en: 'Missing item' },
  damaged: { fr: 'Endommagé', en: 'Damaged' },
  non_conforming: { fr: 'Non conforme', en: 'Not as described' },
  breakdown: { fr: 'Panne', en: 'Breakdown' },
  other: { fr: 'Autre', en: 'Other' },
};
export const afterSalesQueue: QueueConfig<AfterSales> = {
  endpoint: '/api/v1/operations/after-sales',
  param: 'status',
  statuses: [
    s('open', 'Ouvert', 'Open', 'amber'),
    s('in_review', 'En examen', 'In review', 'blue'),
    s('proposed', 'Solution proposée', 'Proposed', 'violet'),
    s('accepted', 'Accepté', 'Accepted', 'green'),
    s('declined', 'Refusé par le client', 'Declined', 'orange'),
    s('resolved', 'Résolu', 'Resolved', 'green'),
    s('rejected', 'Rejeté', 'Rejected', 'red'),
  ],
  kpis: [
    { status: 'open', icon: 'inbox' },
    { status: 'in_review', icon: 'clock' },
    { status: 'resolved', icon: 'check' },
  ],
  totalIcon: 'lifebuoy',
  totalLabel: { fr: 'Dossiers SAV', en: 'After-sales cases' },
  columns: [
    {
      label: { fr: 'Dossier', en: 'Case' },
      render: (a, l) => strong(a.number, dateTime(a.created_at, l)),
    },
    { label: { fr: 'Commande', en: 'Order' }, render: (a) => a.order_number },
    {
      label: { fr: 'Produit', en: 'Product' },
      render: (a) => strong(a.product, '× ' + a.quantity),
    },
    {
      label: { fr: 'Motif', en: 'Reason' },
      render: (a, l) => afterSalesKinds[a.kind]?.[l] ?? a.kind,
    },
  ],
  status: (a) => a.status,
  key: (a) => a.id,
  empty: { fr: 'Aucun dossier pour ce filtre.', en: 'No cases for this filter.' },
};

type ProductRequest = Schemas['StaffProductRequest'];
const priorities: Record<string, { label: Text; tone: Tone }> = {
  normal: { label: { fr: 'Normale', en: 'Normal' }, tone: 'gray' },
  high: { label: { fr: 'Haute', en: 'High' }, tone: 'amber' },
  urgent: { label: { fr: 'Urgente', en: 'Urgent' }, tone: 'red' },
};
export const requestsQueue: QueueConfig<ProductRequest> = {
  endpoint: '/api/v1/operations/product-requests',
  param: 'state',
  statuses: [
    s('submitted', 'Reçue', 'Submitted', 'amber'),
    s('reviewing', 'En examen', 'Reviewing', 'blue'),
    s('needs_details', 'Précisions demandées', 'Needs details', 'orange'),
    s('sourcing', 'Recherche fournisseur', 'Sourcing', 'violet'),
    s('identified', 'Identifiée', 'Identified', 'blue'),
    s('preparing', 'Fiche en préparation', 'Preparing', 'blue'),
    s('published', 'En ligne', 'Published', 'green'),
    s('not_found', 'Introuvable', 'Not found', 'red'),
    s('closed', 'Clôturée', 'Closed', 'gray'),
    s('withdrawn', 'Retirée', 'Withdrawn', 'gray'),
  ],
  kpis: [
    { status: 'submitted', icon: 'inbox' },
    { status: 'sourcing', icon: 'search' },
    { status: 'published', icon: 'check' },
  ],
  totalIcon: 'inbox',
  totalLabel: { fr: 'Demandes de produits', en: 'Product requests' },
  columns: [
    {
      label: { fr: 'Demande', en: 'Request' },
      render: (r) => strong(r.details.name ?? '—', r.reference),
    },
    {
      label: { fr: 'Budget', en: 'Budget' },
      render: (r, l) => (r.details.budget ? formatXaf(r.details.budget, l) : '—'),
    },
    {
      label: { fr: 'Priorité', en: 'Priority' },
      render: (r, l) => {
        const p = priorities[r.priority];
        return <Badge tone={p.tone}>{p.label[l]}</Badge>;
      },
    },
    { label: { fr: 'Reçue le', en: 'Submitted' }, render: (r, l) => dateTime(r.submitted_at, l) },
  ],
  status: (r) => r.state,
  key: (r) => r.id,
  empty: { fr: 'Aucune demande pour ce filtre.', en: 'No requests for this filter.' },
};

type Review = Schemas['StaffReview'];
export const reviewsQueue: QueueConfig<Review> = {
  endpoint: '/api/v1/operations/reviews',
  param: 'status',
  statuses: [
    s('pending', 'À modérer', 'Pending', 'amber'),
    s('published', 'Publié', 'Published', 'green'),
    s('rejected', 'Refusé', 'Rejected', 'red'),
  ],
  kpis: [
    { status: 'pending', icon: 'clock' },
    { status: 'published', icon: 'check' },
    { status: 'rejected', icon: 'close' },
  ],
  totalIcon: 'star',
  totalLabel: { fr: 'Avis clients', en: 'Customer reviews' },
  columns: [
    {
      label: { fr: 'Avis', en: 'Review' },
      render: (r) => (
        <div className="bo-cell-main bo-cell-wide">
          <strong>{r.title || r.body.slice(0, 60)}</strong>
          <span>{r.body.length > 90 ? r.body.slice(0, 90) + '…' : r.body}</span>
        </div>
      ),
    },
    {
      label: { fr: 'Note', en: 'Rating' },
      render: (r) => (
        <span className="bo-rating" aria-label={r.rating + '/5'}>
          <Icon name="star" size={15} /> {r.rating}/5
        </span>
      ),
    },
    {
      label: { fr: 'Photos', en: 'Photos' },
      align: 'end',
      render: (r) => <span className="bo-num">{r.photos}</span>,
    },
    {
      label: { fr: 'Signalements', en: 'Reports' },
      align: 'end',
      render: (r) => (
        <span className={'bo-num' + (r.reports.length ? ' is-negative' : '')}>
          {r.reports.length}
        </span>
      ),
    },
  ],
  status: (r) => r.status,
  key: (r) => r.id,
  empty: { fr: 'Aucun avis pour ce filtre.', en: 'No reviews for this filter.' },
};
