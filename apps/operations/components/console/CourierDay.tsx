'use client';
import { useEffect, useState } from 'react';
import { ApiError, createApi, type Locale, type Schemas } from '@kora/api-client';
import { Badge, Icon, dateTime, type IconName } from '../ops/ui';
import { DataView, isLocalized, type Json } from './DataView';
import { valueLabel, valueTone } from './labels';
import type { Manifest, Operation } from './manifest';
import { OperationDialog } from './OperationDialog';

type Round = Schemas['DeliveryRound'];
type Step = Round['steps'][number];
type Task = Step['missions'][number];

const kinds: Record<string, { fr: string; en: string; icon: IconName }> = {
  pickup: { fr: 'Enlèvement au dépôt', en: 'Pickup at warehouse', icon: 'warehouse' },
  delivery: { fr: 'Livraison au client', en: 'Delivery to customer', icon: 'home' },
  collect: { fr: 'Collecte en boutique', en: 'Pickup at shop', icon: 'store' },
  drop: { fr: 'Dépôt à l’entrepôt', en: 'Drop at warehouse', icon: 'box' },
};
const waits: Record<string, { fr: string; en: string }> = {
  wait_dispatch: { fr: 'En attente d’une attribution', en: 'Waiting for dispatch' },
  wait_approval: { fr: 'En attente de validation', en: 'Waiting for approval' },
  wait_supervisor: { fr: 'En attente du responsable', en: 'Waiting for supervisor' },
};
const actionNames: Record<string, { fr: string; en: string }> = {
  accept: { fr: 'Accepter', en: 'Accept' },
  pickup: { fr: 'Enlever les colis', en: 'Pick up parcels' },
  pickup_first: { fr: 'Enlever d’abord les colis', en: 'Pick up parcels first' },
  take_over_first: { fr: 'Reprendre les colis', en: 'Take over parcels' },
  handover: { fr: 'Remettre au client', en: 'Hand over' },
  collect: { fr: 'Collecter', en: 'Collect' },
  collect_first: { fr: 'Collecter d’abord', en: 'Collect first' },
  drop: { fr: 'Déposer au dépôt', en: 'Drop at warehouse' },
  shop_receipt: { fr: 'Réceptionner en boutique', en: 'Receive at shop' },
  take: { fr: 'Reprendre chez le client', en: 'Take back' },
  take_first: { fr: 'Reprendre d’abord', en: 'Take back first' },
};

/** Endpoint for a task action, from the task type and the action the round expects. */
function target(task: Task, action: string): { path: string; id: string } | null {
  if (task.type === 'trip') {
    const verb = action.startsWith('take')
      ? 'take'
      : action === 'drop'
        ? 'drop'
        : action === 'handover'
          ? 'handover'
          : null;
    return verb && task.trip_id
      ? { path: `/api/v1/courier/trips/{id}/${verb}`, id: task.trip_id }
      : null;
  }
  if (task.type === 'collection') {
    const verb =
      action === 'accept'
        ? 'accept'
        : action.startsWith('collect')
          ? 'collect'
          : action === 'drop'
            ? 'drop'
            : null;
    return verb && task.collection_id
      ? { path: `/api/v1/courier/collections/{id}/${verb}`, id: task.collection_id }
      : null;
  }
  const verb =
    action === 'accept'
      ? 'accept'
      : action === 'handover'
        ? 'handover'
        : action === 'shop_receipt'
          ? 'shop-receipts'
          : /pickup|take_over/.test(action)
            ? 'pickup'
            : null;
  return verb && task.mission_id
    ? { path: `/api/v1/courier/missions/{id}/${verb}`, id: task.mission_id }
    : null;
}

export function CourierDay({ locale, manifest }: { locale: Locale; manifest: Manifest }) {
  const fr = locale === 'fr',
    api = createApi('', locale);
  const [date, setDate] = useState(''),
    [round, setRound] = useState<Round | null | undefined>(undefined),
    [error, setError] = useState(''),
    [tick, setTick] = useState(0),
    [running, setRunning] = useState<{ op: Operation; id: string; version: number } | null>(null);
  useEffect(() => {
    let active = true;
    setError('');
    api
      .request<{ data: Round | null }>('/api/v1/courier/day' + (date ? '?date=' + date : ''))
      .then((r) => {
        if (active) setRound(r.data);
      })
      .catch((e) => {
        if (active) {
          setRound(null);
          setError(
            e instanceof ApiError && e.message
              ? e.message
              : fr
                ? 'Impossible de charger la journée.'
                : 'Could not load the day.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [date, tick, locale]);
  const find = (method: string, path: string) =>
    manifest.operations.find((o) => o.method === method && o.path === path);
  function open(path: string, id: string, version: number) {
    const op = find('post', path);
    if (op) setRunning({ op, id, version });
  }
  const p = round?.progress;
  return (
    <div className="bo-stack bo-courier">
      <div className="bo-card bo-courier-head">
        <label className="bo-field">
          <span>{fr ? 'Journée du' : 'Day'}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="button" className="bo-secondary" onClick={() => setTick((t) => t + 1)}>
          <Icon name="refresh" size={16} /> {fr ? 'Actualiser' : 'Refresh'}
        </button>
      </div>
      {error && (
        <p className="bo-error" role="alert">
          <Icon name="alert" size={18} /> {error}
        </p>
      )}
      {round === undefined ? (
        <p className="bo-muted" role="status">
          {fr ? 'Chargement…' : 'Loading…'}
        </p>
      ) : !round ? (
        <div className="bo-card bo-panel bo-empty-state">
          <Icon name="truck" size={28} />
          <h2>{fr ? 'Aucune tournée ouverte ce jour-là' : 'No open round that day'}</h2>
          <p className="bo-muted">
            {fr
              ? 'Vos missions affectées restent visibles dans « Mes livraisons ».'
              : 'Assigned missions stay visible in “My deliveries”.'}
          </p>
        </div>
      ) : (
        <>
          <section className="bo-card bo-panel">
            <header className="bo-panel-head">
              <h2>
                {fr ? 'Tournée ' : 'Round '}
                {round.number} · {dateTime(round.date + 'T12:00:00Z', locale, false)}
              </h2>
              <Badge tone={valueTone(round.status)}>{valueLabel(round.status, locale)}</Badge>
            </header>
            {p && (
              <>
                <div className="bo-progress bo-progress-wide">
                  <span className="bo-progress-bar">
                    <span
                      style={{
                        width:
                          (p.steps_total ? Math.round((p.steps_done / p.steps_total) * 100) : 0) +
                          '%',
                      }}
                    />
                  </span>
                  <span className="bo-num">
                    {p.steps_done}/{p.steps_total} {fr ? 'étapes' : 'steps'}
                  </span>
                </div>
                <dl className="bo-courier-stats">
                  <div>
                    <dt>{fr ? 'Colis à bord' : 'Parcels on board'}</dt>
                    <dd>{p.parcels_on_board}</dd>
                  </div>
                  <div>
                    <dt>{fr ? 'Livraisons' : 'Deliveries'}</dt>
                    <dd>
                      {p.deliveries_done}/{p.deliveries_total}
                    </dd>
                  </div>
                  <div>
                    <dt>{fr ? 'Collectes' : 'Pickups'}</dt>
                    <dd>
                      {p.collections_done}/{p.collections_total}
                    </dd>
                  </div>
                  <div>
                    <dt>{fr ? 'Déplacements SAV' : 'Trips'}</dt>
                    <dd>
                      {p.trips_done}/{p.trips_total}
                    </dd>
                  </div>
                </dl>
              </>
            )}
            {round.cancel_reason && <p className="bo-error">{round.cancel_reason}</p>}
          </section>
          <ol className="bo-steps">
            {round.steps.map((step) => {
              const kind = kinds[step.kind];
              return (
                <li
                  key={step.step}
                  className={
                    'bo-card bo-step is-' + step.state + (step.current ? ' is-current' : '')
                  }
                >
                  <div className="bo-step-rail">
                    <span className="bo-step-number">
                      {step.state === 'done' ? <Icon name="check" size={16} /> : step.step}
                    </span>
                  </div>
                  <div className="bo-step-body">
                    <header>
                      <span className="bo-step-kind">
                        <Icon name={kind?.icon ?? 'box'} size={16} />{' '}
                        {kind ? kind[locale] : step.kind}
                      </span>
                      {step.current ? (
                        <Badge tone="orange">{fr ? 'Étape en cours' : 'Current step'}</Badge>
                      ) : step.step === round.next_step ? (
                        <Badge tone="blue">{fr ? 'Ensuite' : 'Next'}</Badge>
                      ) : (
                        <Badge tone={valueTone(step.state)}>{valueLabel(step.state, locale)}</Badge>
                      )}
                    </header>
                    <p className="bo-step-instruction">{step.instruction}</p>
                    <Place place={step.place as Json} locale={locale} />
                    <p className="bo-step-meta">
                      {step.order_number && (
                        <span>
                          {fr ? 'Commande ' : 'Order '}
                          <strong>{step.order_number}</strong>
                        </span>
                      )}
                      {step.slot && (
                        <span>
                          <Icon name="clock" size={14} />{' '}
                          {(step.slot as { starts_at?: string }).starts_at} –{' '}
                          {(step.slot as { ends_at?: string }).ends_at}
                        </span>
                      )}
                      <span>
                        {step.receiver === 'supervisor'
                          ? fr
                            ? 'Remis au responsable'
                            : 'To supervisor'
                          : fr
                            ? 'Géré par vous'
                            : 'Handled by you'}
                      </span>
                    </p>
                    {!!step.items?.length && (
                      <ul className="bo-step-items">
                        {step.items.map((item) => (
                          <li key={item.purchase_line_id}>
                            <span>
                              {item.name} <span className="bo-muted">{item.sku}</span>
                            </span>
                            <strong className="bo-num">
                              {item.collected_quantity ?? 0}/{item.expected_quantity}
                            </strong>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="bo-step-tasks">
                      {step.missions.map((task) => {
                        const action = task.action ?? null;
                        const goal = action ? target(task, action) : null;
                        const incident =
                          task.type === 'mission' && task.mission_id
                            ? {
                                path: '/api/v1/courier/missions/{id}/incident',
                                id: task.mission_id,
                              }
                            : task.type === 'collection' && task.collection_id
                              ? {
                                  path: '/api/v1/courier/collections/{id}/incident',
                                  id: task.collection_id,
                                }
                              : null;
                        return (
                          <div
                            key={
                              (task.mission_id ?? task.collection_id ?? task.trip_id ?? '') +
                              task.type
                            }
                            className="bo-step-task"
                          >
                            <span>
                              <strong>{task.number}</strong>
                              {task.packages != null && (
                                <span className="bo-muted">
                                  {' · '}
                                  {task.packages} {fr ? 'colis' : 'parcels'}
                                </span>
                              )}
                            </span>
                            {action && waits[action] ? (
                              <Badge tone="amber">{waits[action][locale]}</Badge>
                            ) : goal ? (
                              <button
                                type="button"
                                className="bo-primary"
                                onClick={() => open(goal.path, goal.id, task.version)}
                              >
                                {actionNames[action!]?.[locale] ?? action}
                              </button>
                            ) : (
                              task.state === 'done' && (
                                <Badge tone="green">{fr ? 'Fait' : 'Done'}</Badge>
                              )
                            )}
                            {action === 'handover' && task.mission_id && (
                              <button
                                type="button"
                                className="bo-secondary"
                                onClick={() =>
                                  open(
                                    '/api/v1/courier/missions/{id}/alternative',
                                    task.mission_id!,
                                    task.version,
                                  )
                                }
                              >
                                {fr ? 'Remise alternative' : 'Alternative handover'}
                              </button>
                            )}
                            {incident && task.state !== 'done' && (
                              <button
                                type="button"
                                className="bo-link-button"
                                onClick={() => open(incident.path, incident.id, task.version)}
                              >
                                <Icon name="alert" size={16} />{' '}
                                {fr ? 'Signaler un problème' : 'Report a problem'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {running && (
        <OperationDialog
          op={running.op}
          manifest={manifest}
          locale={locale}
          context={{ id: running.id }}
          record={{ version: running.version }}
          onDone={() => setTick((t) => t + 1)}
          onClose={() => setRunning(null)}
        />
      )}
    </div>
  );
}

function Place({ place, locale }: { place: Json; locale: Locale }) {
  if (!place || typeof place !== 'object' || Array.isArray(place)) return null;
  const p = place as Record<string, Json>;
  const text = (k: string) => {
    const v = p[k];
    return typeof v === 'string' ? v : isLocalized(v) ? (v[locale] ?? v.fr) : null;
  };
  const line = ['name', 'label', 'address', 'district', 'city']
    .map(text)
    .filter(Boolean)
    .join(' · ');
  const landmark = text('landmark');
  const phone = text('phone');
  if (!line && !landmark && !phone) return <DataView value={place} locale={locale} />;
  return (
    <div className="bo-step-place">
      <Icon name="home" size={16} />
      <div>
        {line && <p>{line}</p>}
        {landmark && <p className="bo-muted">{landmark}</p>}
        {phone && (
          <a href={'tel:' + phone} className="bo-link-button">
            {phone}
          </a>
        )}
      </div>
    </div>
  );
}
