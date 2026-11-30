import type { User } from '@kora/api-client';

export type Schema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: (string | number | boolean | null)[];
  const?: unknown;
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  format?: string;
  pattern?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  default?: unknown;
  description?: string;
  additionalProperties?: boolean | Schema;
  nullable?: boolean;
};
export type Param = { name: string; in: 'path' | 'query'; required: boolean; schema: Schema };
export type Operation = {
  id: string;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  tag: string;
  permission: string | null;
  description: string;
  params: Param[];
  body: Schema | null;
  multipart: boolean;
  idempotent: boolean;
  binary: boolean;
};
export type Manifest = {
  version: string;
  operations: Operation[];
  schemas: Record<string, Schema>;
};

let cache: Promise<Manifest> | null = null;
export function loadManifest() {
  cache ??= import('./manifest.json').then((m) => (m.default ?? m) as unknown as Manifest);
  return cache;
}

export function resolve(schema: Schema | null | undefined, manifest: Manifest): Schema {
  let current = schema ?? {};
  for (let i = 0; current.$ref && i < 20; i++)
    current = manifest.schemas[current.$ref.split('/').pop()!] ?? {};
  if (current.allOf) {
    const parts = current.allOf.map((s) => resolve(s, manifest));
    return {
      ...current,
      allOf: undefined,
      type: 'object',
      properties: Object.assign({}, ...parts.map((p) => p.properties ?? {})),
      required: parts.flatMap((p) => p.required ?? []),
    };
  }
  return current;
}

/** Splits `anyOf: [X, null]` into X plus a nullable flag. */
export function unwrap(schema: Schema, manifest: Manifest): { schema: Schema; nullable: boolean } {
  const s = resolve(schema, manifest);
  const options = s.anyOf ?? s.oneOf;
  if (options) {
    const real = options.filter((o) => resolve(o, manifest).type !== 'null');
    if (real.length === 1)
      return { schema: resolve(real[0], manifest), nullable: real.length < options.length };
  }
  if (Array.isArray(s.type)) {
    const real = s.type.filter((t) => t !== 'null');
    return { schema: { ...s, type: real[0] }, nullable: real.length < s.type.length };
  }
  return { schema: s, nullable: !!s.nullable };
}

export function allowed(op: Operation, user: User | null) {
  if (!op.permission) return true;
  return !!user?.permissions.includes(op.permission);
}

const placeholder = /^\{[^}]+\}$/;
export const segments = (path: string) => path.replace(/^\/api\/v1\//, '').split('/');
export const pathParams = (path: string) =>
  segments(path)
    .filter((s) => placeholder.test(s))
    .map((s) => s.slice(1, -1));

export function fill(path: string, values: Record<string, string | number | undefined>) {
  return path.replace(/\{([^}]+)\}/g, (_, name) => encodeURIComponent(String(values[name] ?? '')));
}

/** Path params a screen fills itself (accounting book, supplier account). */
export const contextParams = ['book', 'supplier'];

/**
 * Collections are GET operations whose only path params are context params. Their items are
 * GET `collection/{x}`; actions are non-GET operations below the item path.
 */
export function classify(ops: Operation[]) {
  const gets = ops.filter((o) => o.method === 'get');
  const isContextOnly = (o: Operation) =>
    pathParams(o.path).every((p) => contextParams.includes(p));
  const collections = gets.filter(
    (o) => isContextOnly(o) && !o.binary && !o.params.some((p) => p.in === 'query' && p.required),
  );
  const settings = collections.filter((c) =>
    ops.some((o) => o.path === c.path && (o.method === 'put' || o.method === 'patch')),
  );
  const lists = collections.filter((c) => !settings.includes(c));
  // Context-only reads that need query input (periods, report kinds) or return a file.
  const lookups = gets.filter((o) => !collections.includes(o) && isContextOnly(o));
  /** Item pattern below a collection (`collection/{x}`) and its GET when the contract has one. */
  const itemOf = (collection: string) => {
    const below = ops.find((o) => o.path.startsWith(collection + '/{'));
    if (!below) return null;
    const segment = below.path.slice(collection.length + 1).split('/')[0];
    const path = collection + '/' + segment;
    return { path, param: segment.slice(1, -1), get: gets.find((o) => o.path === path) ?? null };
  };
  const covered = new Set<Operation>([...collections, ...lookups]);
  for (const list of lists) {
    const item = itemOf(list.path);
    for (const o of ops) {
      if (o.path === list.path && o.method !== 'get') covered.add(o);
      if (item && (o.path === item.path || o.path.startsWith(item.path + '/'))) covered.add(o);
    }
  }
  for (const s of settings) ops.filter((o) => o.path === s.path).forEach((o) => covered.add(o));
  const standalone = ops.filter((o) => !covered.has(o));
  return { lists, settings, lookups, standalone, itemOf };
}

export function itemOperations(ops: Operation[], itemPath: string) {
  const below = ops.filter((o) => o.path === itemPath || o.path.startsWith(itemPath + '/'));
  return {
    actions: below.filter((o) => o.method !== 'get'),
    views: below.filter((o) => o.method === 'get' && o.path !== itemPath),
  };
}
