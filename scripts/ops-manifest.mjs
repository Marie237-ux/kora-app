// Builds the operations console manifest from the OpenAPI contract: every staff, courier and
// supplier-portal operation with its permission, French description, parameters and request schema.
// Run after `api:generate` whenever docs/openapi.json changes: npm run api:manifest
import { readFileSync, writeFileSync } from 'node:fs';

const spec = JSON.parse(readFileSync(new URL('../docs/openapi.json', import.meta.url), 'utf8'));
const scopes = [
  /^\/api\/v1\/operations\//,
  /^\/api\/v1\/courier\//,
  /^\/api\/v1\/supplier-portal/,
  /^\/api\/v1\/supplier-invitations\//,
];
const methods = ['get', 'post', 'put', 'patch', 'delete'];
const used = new Set();

function collect(node) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.$ref === 'string' && node.$ref.startsWith('#/components/schemas/')) {
    const name = node.$ref.split('/').pop();
    if (!used.has(name)) {
      used.add(name);
      collect(spec.components.schemas[name]);
    }
  }
  for (const value of Object.values(node)) collect(value);
}

function clean(description = '') {
  // Keep the business sentence; drop the transport boilerplate repeated on every operation.
  return description
    .split(/(?<=\.)\s+/)
    .filter(
      (s) => !/^(Permission serveur|Session|CSRF|MFA|Idempotency|Session HttpOnly)/i.test(s.trim()),
    )
    .join(' ')
    .trim();
}

const operations = [];
for (const [path, item] of Object.entries(spec.paths)) {
  if (!scopes.some((r) => r.test(path))) continue;
  for (const method of methods) {
    const op = item[method];
    if (!op) continue;
    const params = (op.parameters ?? [])
      .map((p) => (p.$ref ? spec.components.parameters[p.$ref.split('/').pop()] : p))
      .filter((p) => p.in === 'path' || p.in === 'query')
      .filter((p) => p.name !== 'locale')
      .map((p) => ({ name: p.name, in: p.in, required: !!p.required, schema: p.schema ?? {} }));
    const idempotent = (op.parameters ?? []).some((p) => p.$ref?.endsWith('/IdempotencyKey'));
    const content = op.requestBody?.content ?? {};
    const multipart = !!content['multipart/form-data'];
    const body = (content['application/json'] ?? content['multipart/form-data'])?.schema ?? null;
    collect(body);
    params.forEach((p) => collect(p.schema));
    const ok = Object.entries(op.responses ?? {}).find(([code]) => code.startsWith('2'));
    const produces = ok ? (Object.keys(ok[1].content ?? {})[0] ?? null) : null;
    operations.push({
      id: op.operationId,
      method,
      path,
      tag: op.tags?.[0] ?? 'Autres',
      permission: op['x-permission'] ?? null,
      description: clean(op.description),
      params,
      body,
      multipart,
      idempotent,
      binary: !!produces && produces !== 'application/json',
    });
  }
}
const schemas = Object.fromEntries(
  [...used].sort().map((name) => [name, spec.components.schemas[name]]),
);
const target = new URL('../apps/operations/components/console/manifest.json', import.meta.url);
writeFileSync(target, JSON.stringify({ version: spec.info?.version ?? '', operations, schemas }));
console.log(operations.length + ' operations, ' + used.size + ' schemas');
