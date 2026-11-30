'use client';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, createApi, type Locale } from '@kora/api-client';
import { Icon } from '../ops/ui';
import { DataView, nestedIds, type Json } from './DataView';
import { operationHelp, operationLabel } from './labels';
import { fill, pathParams, type Manifest, type Operation, type Schema } from './manifest';
import { SchemaForm, compact, initial, toFormData, type FormValue } from './SchemaForm';

const dangerous =
  /\/(cancel|terminate|void|reverse|revoke|reject|decline|archive|withdraw|discard|delete|rollback)(\/|$)/;

/** `suppliers/{id}` is asked as « Fournisseur » with the supplier list, not as a raw identifier. */
function alias(path: string, name: string) {
  if (name !== 'id') return name;
  const parts = path.split('/');
  const before = parts[parts.indexOf('{id}') - 1] ?? '';
  return before.replace(/-/g, '_').replace(/ies$/, 'y').replace(/s$/, '') + '_id';
}

export function operationUrl(op: Operation, values: Record<string, unknown>) {
  const query = new URLSearchParams();
  for (const p of op.params.filter((x) => x.in === 'query')) {
    const v = values[p.name];
    if (v !== undefined && v !== null && v !== '') query.set(p.name, String(v));
  }
  const qs = query.toString();
  return fill(op.path, values as Record<string, string>) + (qs ? '?' + qs : '');
}

export function OperationDialog({
  op,
  manifest,
  locale,
  context = {},
  record,
  onDone,
  onClose,
}: {
  op: Operation;
  manifest: Manifest;
  locale: Locale;
  context?: Record<string, string | number>;
  record?: Json;
  onDone?: (result: unknown) => void;
  onClose: () => void;
}) {
  const fr = locale === 'fr',
    api = createApi('', locale);
  const missing = pathParams(op.path).filter((p) => context[p] === undefined);
  const paramSchema: Schema = useMemo(() => {
    const params = op.params.filter(
      (p) => (p.in === 'path' && missing.includes(p.name)) || p.in === 'query',
    );
    return {
      type: 'object',
      properties: Object.fromEntries(params.map((p) => [alias(op.path, p.name), p.schema])),
      required: params.filter((p) => p.required).map((p) => alias(op.path, p.name)),
    };
  }, [op]);
  const hasParams = Object.keys(paramSchema.properties ?? {}).length > 0;
  const editing = op.method === 'put' || op.method === 'patch';
  const record0 =
    record && typeof record === 'object' && !Array.isArray(record)
      ? (record as Record<string, unknown>)
      : {};
  const [params, setParams] = useState<FormValue>(() => initial(paramSchema, manifest, {}));
  const [body, setBody] = useState<FormValue>(() =>
    initial(
      op.body,
      manifest,
      editing ? record0 : 'version' in record0 ? { version: record0.version } : {},
    ),
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [errors, setErrors] = useState<Record<string, string[]>>({}),
    [result, setResult] = useState<unknown>(undefined),
    [done, setDone] = useState(false),
    [password, setPassword] = useState(''),
    [needsPassword, setNeedsPassword] = useState(false);
  const ids = useMemo(() => (record ? nestedIds(record, locale) : []), [record, locale]);
  const payload = useMemo(() => compact(body), [body]);
  // A new key whenever the content changes: replaying the same key with other content is refused.
  const key = useMemo(() => crypto.randomUUID(), [JSON.stringify(payload ?? null)]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy]);
  async function run(e?: FormEvent) {
    e?.preventDefault();
    if (
      !done &&
      dangerous.test(op.path) &&
      !window.confirm(fr ? 'Confirmer cette action ?' : 'Confirm this action?')
    )
      return;
    setBusy(true);
    setError('');
    setErrors({});
    try {
      if (needsPassword) {
        await api.request('/api/v1/auth/user/confirm-password', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
        setNeedsPassword(false);
        setPassword('');
      }
      const given = (compact(params) ?? {}) as Record<string, unknown>;
      if ('id' in Object.fromEntries(op.params.map((p) => [p.name, 1])) && context.id === undefined)
        given.id = given[alias(op.path, 'id')];
      const url = operationUrl(op, { ...context, ...given });
      if (op.binary) {
        window.open(url, '_blank', 'noopener');
        setDone(true);
        return;
      }
      const headers: Record<string, string> = {};
      if (op.idempotent) headers['Idempotency-Key'] = key;
      const response = await api.request<unknown>(url, {
        method: op.method.toUpperCase(),
        headers,
        ...(op.body
          ? { body: op.multipart ? toFormData(payload) : JSON.stringify(payload ?? {}) }
          : op.method !== 'get'
            ? { body: JSON.stringify({}) }
            : {}),
      });
      setResult(
        response && typeof response === 'object' && 'data' in response
          ? (response as { data: unknown }).data
          : response,
      );
      setDone(true);
      if (op.method !== 'get') onDone?.(response);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'REAUTHENTICATION_REQUIRED') {
          setNeedsPassword(true);
          setError(
            fr
              ? 'Opération sensible : confirmez votre mot de passe pour continuer.'
              : 'Sensitive action: confirm your password to continue.',
          );
        } else {
          setError(
            err.status === 409
              ? (fr
                  ? 'Cet élément a changé entre-temps. Fermez, rechargez puis recommencez.'
                  : 'This item changed meanwhile. Close, reload and try again.') +
                  (err.message ? ' ' + err.message : '')
              : err.message || (fr ? 'L’action a échoué.' : 'The action failed.'),
          );
          setErrors(err.fields ?? {});
        }
      } else setError(fr ? 'L’action a échoué. Réessayez.' : 'The action failed. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const fieldErrors = Object.entries(errors);
  return (
    <div
      className="bo-modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        className="bo-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bo-op-title"
        onSubmit={run}
      >
        <header className="bo-modal-head">
          <div>
            <h2 id="bo-op-title">{operationLabel(op, locale)}</h2>
            <p>{operationHelp(op)}</p>
          </div>
          <button
            type="button"
            className="bo-icon-button"
            aria-label={fr ? 'Fermer' : 'Close'}
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="bo-modal-body">
          {hasParams && !done && (
            <SchemaForm
              schema={paramSchema}
              value={params}
              onChange={setParams}
              manifest={manifest}
              locale={locale}
              errors={errors}
              ids={ids}
            />
          )}
          {op.body && !done && (
            <SchemaForm
              schema={op.body}
              value={body}
              onChange={setBody}
              manifest={manifest}
              locale={locale}
              errors={errors}
              ids={ids}
              hidden={'version' in record0 ? ['version'] : []}
            />
          )}
          {!op.body && !hasParams && !done && (
            <p className="bo-muted">
              {fr
                ? 'Aucune information à saisir pour cette action.'
                : 'Nothing to fill in for this action.'}
            </p>
          )}
          {needsPassword && (
            <label className="bo-field">
              <span>{fr ? 'Mot de passe' : 'Password'}</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
          )}
          {error && (
            <div className="bo-error" role="alert">
              <Icon name="alert" size={18} />
              <div>
                <p>{error}</p>
                {fieldErrors.length > 0 && (
                  <ul>
                    {fieldErrors.map(([field, messages]) => (
                      <li key={field}>
                        <strong>{field}</strong> : {messages.join(' ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
          {done && (
            <div className="bo-stack">
              <p className="bo-success" role="status">
                <Icon name="check" size={18} />
                {op.binary
                  ? fr
                    ? 'Le fichier s’ouvre dans un nouvel onglet.'
                    : 'The file opens in a new tab.'
                  : op.method === 'get'
                    ? fr
                      ? 'Résultat'
                      : 'Result'
                    : fr
                      ? 'Action enregistrée.'
                      : 'Action saved.'}
              </p>
              {result !== undefined && result !== null && (
                <DataView value={result as Json} locale={locale} />
              )}
            </div>
          )}
        </div>
        <footer className="bo-modal-foot">
          {done ? (
            <>
              {op.method === 'get' && !op.binary && (
                <button type="button" className="bo-secondary" onClick={() => setDone(false)}>
                  {fr ? 'Modifier la demande' : 'Change request'}
                </button>
              )}
              <button type="button" className="bo-primary" onClick={onClose}>
                {fr ? 'Fermer' : 'Close'}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="bo-secondary" onClick={onClose} disabled={busy}>
                {fr ? 'Annuler' : 'Cancel'}
              </button>
              <button
                className={'bo-primary' + (dangerous.test(op.path) ? ' is-danger' : '')}
                disabled={busy}
              >
                {busy
                  ? fr
                    ? 'Envoi…'
                    : 'Sending…'
                  : op.method === 'get'
                    ? fr
                      ? 'Afficher'
                      : 'Show'
                    : needsPassword
                      ? fr
                        ? 'Confirmer et valider'
                        : 'Confirm and submit'
                      : fr
                        ? 'Valider'
                        : 'Submit'}
              </button>
            </>
          )}
        </footer>
      </form>
    </div>
  );
}
