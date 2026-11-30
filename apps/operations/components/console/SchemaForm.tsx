'use client';
import { useEffect, useState } from 'react';
import { createApi, type Locale } from '@kora/api-client';
import { Icon } from '../ops/ui';
import { fieldLabel, valueLabel } from './labels';
import { resolve, unwrap, type Manifest, type Schema } from './manifest';

export type FormValue = unknown;
type Option = { value: string | number; label: string };

/** Starting value for a schema, merged with what the screen already knows (record, version…). */
export function initial(schema: Schema | null, manifest: Manifest, prefill?: unknown): FormValue {
  if (!schema) return undefined;
  const { schema: s, nullable } = unwrap(schema, manifest);
  if (s.const !== undefined) return s.const;
  if (isObject(s) && s.properties) {
    const source =
      prefill && typeof prefill === 'object' && !Array.isArray(prefill)
        ? (prefill as Record<string, unknown>)
        : {};
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(s.properties)) {
      const value = initial(child, manifest, source[key]);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
  if (prefill !== undefined && prefill !== null) {
    if (s.type === 'array')
      return Array.isArray(prefill)
        ? prefill.map((item) => initial(s.items ?? {}, manifest, item))
        : [];
    if (typeof prefill !== 'object' || isObject(s)) return prefill;
  }
  if (s.default !== undefined) return s.default;
  if (s.type === 'boolean') return false;
  if (s.type === 'array') return [];
  return nullable ? null : undefined;
}

function isObject(s: Schema) {
  return s.type === 'object' || !!s.properties;
}
function isLocalizedSchema(s: Schema) {
  const keys = Object.keys(s.properties ?? {});
  return keys.length === 2 && keys.includes('fr') && keys.includes('en');
}

const optionSources: Record<
  string,
  {
    path: string;
    value: string;
    label: (r: Record<string, unknown>, l: Locale) => string;
    key?: string;
  }
> = {
  courier_id: {
    path: '/api/v1/operations/couriers?active=1',
    value: 'user_id',
    label: (r) => `${r.public_name} (${r.badge ?? r.user_id})`,
  },
  supplier_id: {
    path: '/api/v1/operations/catalogue/lookups',
    key: 'suppliers',
    value: 'id',
    label: (r) => String(r.name),
  },
  shop_id: {
    path: '/api/v1/operations/catalogue/lookups',
    key: 'shops',
    value: 'id',
    label: (r) => String(r.name),
  },
  category_id: {
    path: '/api/v1/operations/catalogue/lookups',
    key: 'categories',
    value: 'id',
    label: (r, l) => (r.name as Record<string, string>)[l],
  },
  variant_id: {
    path: '/api/v1/operations/catalogue/lookups',
    key: 'variants',
    value: 'id',
    label: (r, l) => `${r.sku} · ${(r.product_name as Record<string, string>)[l]}`,
  },
  warehouse_id: {
    path: '/api/v1/operations/inventory/warehouses',
    value: 'id',
    label: (r) => `${r.code} · ${r.name}`,
  },
  location_id: {
    path: '/api/v1/operations/inventory/locations',
    value: 'id',
    label: (r) => `${r.code} · ${r.name}`,
  },
  zone_id: {
    path: '/api/v1/operations/delivery/zones',
    value: 'id',
    label: (r, l) => readable(r, l),
  },
  contract_id: {
    path: '/api/v1/operations/contracts',
    value: 'id',
    label: (r, l) => readable(r, l),
  },
};
optionSources.from_location_id = optionSources.location_id;
optionSources.to_location_id = optionSources.location_id;
optionSources.destination_location_id = optionSources.location_id;
optionSources.source_location_id = optionSources.location_id;

function readable(r: Record<string, unknown>, l: Locale) {
  for (const k of ['name', 'label', 'reference', 'number', 'code', 'title']) {
    const v = r[k];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && l in v) return (v as Record<string, string>)[l];
  }
  return String(r.id ?? '');
}

const optionCache = new Map<string, Promise<Option[]>>();
function useOptions(name: string, locale: Locale) {
  const [options, setOptions] = useState<Option[]>([]);
  useEffect(() => {
    const source = optionSources[name];
    if (!source) return;
    const key = name + locale;
    if (!optionCache.has(key))
      optionCache.set(
        key,
        createApi('', locale)
          .request<{ data: unknown }>(source.path)
          .then((r) => {
            const data = source.key ? (r.data as Record<string, unknown[]>)[source.key] : r.data;
            return (Array.isArray(data) ? data : []).map((row) => {
              const record = row as Record<string, unknown>;
              return {
                value: record[source.value] as string | number,
                label: source.label(record, locale),
              };
            });
          })
          .catch(() => []),
      );
    let active = true;
    void optionCache.get(key)!.then((o) => {
      if (active) setOptions(o);
    });
    return () => {
      active = false;
    };
  }, [name, locale]);
  return options;
}

type FieldProps = {
  name: string;
  schema: Schema;
  value: FormValue;
  onChange: (value: FormValue) => void;
  manifest: Manifest;
  locale: Locale;
  required: boolean;
  errors: Record<string, string[]>;
  path: string;
  ids: { id: string; label: string }[];
};

export function SchemaForm({
  schema,
  value,
  onChange,
  manifest,
  locale,
  errors,
  ids,
  hidden = [],
}: {
  schema: Schema;
  value: FormValue;
  onChange: (value: FormValue) => void;
  manifest: Manifest;
  locale: Locale;
  errors: Record<string, string[]>;
  ids: { id: string; label: string }[];
  hidden?: string[];
}) {
  const s = resolve(schema, manifest);
  if (!isObject(s) || !s.properties)
    return (
      <Field
        name=""
        schema={s}
        value={value}
        onChange={onChange}
        manifest={manifest}
        locale={locale}
        required
        errors={errors}
        path=""
        ids={ids}
      />
    );
  return (
    <ObjectFields
      schema={s}
      value={value as Record<string, unknown>}
      onChange={onChange}
      manifest={manifest}
      locale={locale}
      errors={errors}
      path=""
      ids={ids}
      hidden={hidden}
    />
  );
}

function ObjectFields({
  schema,
  value,
  onChange,
  manifest,
  locale,
  errors,
  path,
  ids,
  hidden = [],
}: {
  schema: Schema;
  value: Record<string, unknown> | undefined;
  onChange: (value: FormValue) => void;
  manifest: Manifest;
  locale: Locale;
  errors: Record<string, string[]>;
  path: string;
  ids: { id: string; label: string }[];
  hidden?: string[];
}) {
  const current = value ?? {};
  return (
    <div className="bo-form-grid">
      {Object.entries(schema.properties ?? {})
        .filter(([key]) => !hidden.includes(key))
        .map(([key, child]) => (
          <Field
            key={key}
            name={key}
            schema={child}
            value={current[key]}
            onChange={(v) => onChange({ ...current, [key]: v })}
            manifest={manifest}
            locale={locale}
            required={!!schema.required?.includes(key)}
            errors={errors}
            path={path ? path + '.' + key : key}
            ids={ids}
          />
        ))}
    </div>
  );
}

function Field(props: FieldProps) {
  const { name, value, onChange, manifest, locale, required, errors, path, ids } = props;
  const fr = locale === 'fr';
  const { schema, nullable } = unwrap(props.schema, manifest);
  const options = useOptions(name, locale);
  const label = name ? fieldLabel(name, locale) : '';
  const error = errors[path];
  const help = props.schema.description ?? schema.description;
  const wrap = (input: React.ReactNode, wide = false) => (
    <label className={'bo-field' + (wide ? ' is-wide' : '') + (error ? ' has-error' : '')}>
      <span>
        {label}
        {required && <em aria-hidden="true"> *</em>}
      </span>
      {input}
      {help && <small>{help}</small>}
      {error && <small className="bo-field-error">{error.join(' ')}</small>}
    </label>
  );
  if (schema.const !== undefined) return null;
  const multi = (schema.anyOf ?? schema.oneOf)?.length;
  if (multi) return <JsonField {...props} label={label} wrap={wrap} />;
  if (isObject(schema)) {
    if (isLocalizedSchema(schema)) {
      const v = (value as Record<string, string | null>) ?? { fr: '', en: '' };
      const long = (unwrap(schema.properties!.fr, manifest).schema.maxLength ?? 0) > 200;
      return (
        <fieldset className={'bo-fieldset is-wide' + (error ? ' has-error' : '')}>
          <legend>
            {label}
            {required && ' *'}
          </legend>
          <div className="bo-form-grid">
            {(['fr', 'en'] as const).map((l) => (
              <label className="bo-field" key={l}>
                <span>{l === 'fr' ? 'Français' : 'English'}</span>
                {long ? (
                  <textarea
                    rows={3}
                    value={v?.[l] ?? ''}
                    onChange={(e) =>
                      onChange({ ...v, [l]: e.target.value || (nullable ? null : '') })
                    }
                  />
                ) : (
                  <input
                    value={v?.[l] ?? ''}
                    onChange={(e) => onChange({ ...v, [l]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          {error && <small className="bo-field-error">{error.join(' ')}</small>}
        </fieldset>
      );
    }
    if (!schema.properties) return <JsonField {...props} label={label} wrap={wrap} />;
    return (
      <fieldset className="bo-fieldset is-wide">
        <legend>
          {label}
          {nullable && (
            <button
              type="button"
              className="bo-link-button"
              onClick={() => onChange(value == null ? initial(schema, manifest) : null)}
            >
              {value == null
                ? fr
                  ? 'Renseigner'
                  : 'Fill in'
                : fr
                  ? 'Laisser vide'
                  : 'Leave empty'}
            </button>
          )}
        </legend>
        {(value != null || !nullable) && (
          <ObjectFields
            schema={schema}
            value={value as Record<string, unknown>}
            onChange={onChange}
            manifest={manifest}
            locale={locale}
            errors={errors}
            path={path}
            ids={ids}
          />
        )}
      </fieldset>
    );
  }
  if (schema.type === 'array') {
    const items = unwrap(schema.items ?? {}, manifest).schema;
    const list = Array.isArray(value) ? value : [];
    if (items.enum)
      return wrap(
        <div className="bo-checks">
          {items.enum.map((option) => (
            <label key={String(option)} className="checkbox-label">
              <input
                type="checkbox"
                checked={list.includes(option)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...list, option] : list.filter((x) => x !== option))
                }
              />
              {valueLabel(String(option), locale)}
            </label>
          ))}
        </div>,
        true,
      );
    if (items.format === 'binary')
      return wrap(
        <input type="file" multiple onChange={(e) => onChange(Array.from(e.target.files ?? []))} />,
        true,
      );
    return (
      <fieldset className={'bo-fieldset is-wide' + (error ? ' has-error' : '')}>
        <legend>
          {label}
          {required && ' *'} <span className="bo-count">{list.length}</span>
        </legend>
        {help && <small className="bo-muted">{help}</small>}
        {list.map((item, i) => (
          <div className="bo-repeat" key={i}>
            <div className="bo-repeat-body">
              {isObject(items) && items.properties ? (
                <ObjectFields
                  schema={items}
                  value={item as Record<string, unknown>}
                  onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))}
                  manifest={manifest}
                  locale={locale}
                  errors={errors}
                  path={path + '.' + i}
                  ids={ids}
                />
              ) : (
                <Field
                  name=""
                  schema={items}
                  value={item}
                  onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))}
                  manifest={manifest}
                  locale={locale}
                  required
                  errors={errors}
                  path={path + '.' + i}
                  ids={ids}
                />
              )}
            </div>
            <button
              type="button"
              className="bo-icon-button"
              aria-label={fr ? 'Retirer' : 'Remove'}
              onClick={() => onChange(list.filter((_, j) => j !== i))}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
        {(schema.maxItems === undefined || list.length < schema.maxItems) && (
          <button
            type="button"
            className="bo-secondary"
            onClick={() => onChange([...list, initial(items, manifest)])}
          >
            <Icon name="plus" size={16} /> {fr ? 'Ajouter une ligne' : 'Add a line'}
          </button>
        )}
        {error && <small className="bo-field-error">{error.join(' ')}</small>}
      </fieldset>
    );
  }
  if (schema.type === 'boolean')
    return (
      <label className={'checkbox-label bo-check' + (error ? ' has-error' : '')}>
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
        {error && <small className="bo-field-error">{error.join(' ')}</small>}
      </label>
    );
  if (schema.enum)
    return wrap(
      <select
        value={value == null ? '' : String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          const match = schema.enum!.find((x) => String(x) === raw);
          onChange(raw === '' ? (nullable ? null : undefined) : match);
        }}
      >
        <option value="">{fr ? 'Choisir…' : 'Choose…'}</option>
        {schema.enum
          .filter((x) => x !== null)
          .map((option) => (
            <option key={String(option)} value={String(option)}>
              {valueLabel(String(option), locale)}
            </option>
          ))}
      </select>,
    );
  const empty = nullable ? null : undefined;
  if (options.length)
    return wrap(
      <select
        value={value == null ? '' : String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          if (!raw) return onChange(empty);
          onChange(schema.type === 'integer' ? Number(raw) : raw);
        }}
      >
        <option value="">{fr ? 'Choisir…' : 'Choose…'}</option>
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>,
    );
  if (schema.type === 'integer' || schema.type === 'number')
    return wrap(
      <input
        type="number"
        min={schema.minimum}
        max={schema.maximum}
        step={schema.type === 'integer' ? 1 : 'any'}
        value={value == null ? '' : String(value)}
        onChange={(e) => onChange(e.target.value === '' ? empty : Number(e.target.value))}
      />,
    );
  if (schema.format === 'binary')
    return wrap(
      <input type="file" onChange={(e) => onChange(e.target.files?.[0] ?? empty)} />,
      true,
    );
  if (schema.format === 'date')
    return wrap(
      <input
        type="date"
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value || empty)}
      />,
    );
  if (schema.format === 'date-time')
    return wrap(
      <input
        type="datetime-local"
        value={typeof value === 'string' && value ? toLocalInput(value) : ''}
        onChange={(e) => onChange(e.target.value ? e.target.value + ':00+01:00' : empty)}
      />,
    );
  const money = schema.pattern?.startsWith('^(0|[1-9]') && !schema.format;
  const idLike = schema.format === 'uuid' || /_id$/.test(name);
  if (idLike && ids.length)
    return wrap(
      <select value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || empty)}>
        <option value="">{fr ? 'Choisir…' : 'Choose…'}</option>
        {ids.map((o) => (
          <option key={o.id + o.label} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>,
    );
  if (
    (schema.maxLength ?? 0) > 240 ||
    /^(body|note|notes|description|message|reason|text|comment|instructions?)$/.test(name)
  )
    return wrap(
      <textarea
        rows={4}
        maxLength={schema.maxLength}
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? empty : e.target.value)}
      />,
      true,
    );
  return wrap(
    <span className={money ? 'bo-input-suffix' : undefined}>
      <input
        type={
          schema.format === 'email'
            ? 'email'
            : schema.format === 'uri'
              ? 'url'
              : name === 'password'
                ? 'password'
                : 'text'
        }
        inputMode={money ? 'numeric' : undefined}
        maxLength={schema.maxLength}
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? empty : e.target.value)}
      />
      {money && <span>FCFA</span>}
    </span>,
  );
}

function toLocalInput(iso: string) {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? '' : new Date(time + 3_600_000).toISOString().slice(0, 16);
}

function JsonField(
  props: FieldProps & {
    label: string;
    wrap: (input: React.ReactNode, wide?: boolean) => React.ReactNode;
  },
) {
  const [text, setText] = useState(() =>
    props.value === undefined ? '' : JSON.stringify(props.value, null, 2),
  );
  const [invalid, setInvalid] = useState(false);
  const fr = props.locale === 'fr';
  return (
    <>
      {props.wrap(
        <>
          <textarea
            rows={4}
            className="bo-code-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value.trim()) {
                setInvalid(false);
                return props.onChange(undefined);
              }
              try {
                props.onChange(JSON.parse(e.target.value));
                setInvalid(false);
              } catch {
                setInvalid(true);
              }
            }}
          />
          {invalid && (
            <small className="bo-field-error">
              {fr ? 'Format JSON invalide.' : 'Invalid JSON.'}
            </small>
          )}
        </>,
        true,
      )}
    </>
  );
}

/** Drops empty optional values so the API receives only what was filled in. */
export function compact(value: FormValue): FormValue {
  if (Array.isArray(value)) return value.map(compact);
  if (value instanceof File) return value;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const c = compact(v);
      if (c !== undefined && c !== '') out[k] = c;
    }
    return out;
  }
  return value;
}

export function toFormData(value: FormValue) {
  const form = new FormData();
  const add = (key: string, v: unknown) => {
    if (v === undefined || v === null) return;
    if (v instanceof File) form.append(key, v);
    else if (Array.isArray(v))
      v.forEach((x, i) => add(x instanceof File ? key + '[]' : `${key}[${i}]`, x));
    else if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => add(`${key}[${k}]`, x));
    else form.append(key, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  };
  Object.entries((value as Record<string, unknown>) ?? {}).forEach(([k, v]) => add(k, v));
  return form;
}
