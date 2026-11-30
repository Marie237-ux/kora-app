import type { Locale, PageMeta, Schemas, User, createApi } from '@kora/api-client';
import type { Tone } from './ui';

type Api = ReturnType<typeof createApi>;
export type Balance = Schemas['InventoryBalance'];
export type Movement = Schemas['InventoryMovement'];
export type Location = Schemas['StockLocation'];
export type ProductLabel = { name: string; sku: string };

/** Lists are paginated by 24 server-side; this cap bounds the requests one screen may send. */
export const pageCap = 12;

export async function allPages<T>(
  api: Api,
  path: string,
  cap = pageCap,
): Promise<{ rows: T[]; complete: boolean }> {
  const rows: T[] = [];
  const glue = path.includes('?') ? '&' : '?';
  for (let page = 1; page <= cap; page++) {
    const r = await api.request<{ data: T[]; meta: PageMeta }>(path + glue + 'page=' + page);
    rows.push(...r.data);
    if (page >= r.meta.last_page) return { rows, complete: true };
  }
  return { rows, complete: false };
}

/** offer id → product name and SKU, resolved through the catalogue drafts and variant lookups. */
export async function productLabels(api: Api, user: User, locale: Locale) {
  const labels = new Map<string, ProductLabel>();
  if (!user.permissions.includes('catalogue.read')) return labels;
  const [lookups, offers] = await Promise.all([
    api.lookups(),
    allPages<Schemas['CatalogueRecord']>(api, '/api/v1/operations/catalogue/offers'),
  ]);
  const variants = new Map(lookups.data.variants.map((v) => [v.id, v]));
  for (const offer of offers.rows) {
    const variant = variants.get(offer.draft.variant_id ?? '');
    if (variant)
      labels.set(offer.id, {
        name: variant.product_name[locale] || variant.product_name.fr,
        sku: variant.sku,
      });
  }
  return labels;
}

export const movementKinds: Record<string, { fr: string; en: string }> = {
  receipt: { fr: 'Réception', en: 'Receipt' },
  adjustment: { fr: 'Ajustement', en: 'Adjustment' },
  inventory_count: { fr: 'Inventaire', en: 'Stock count' },
  sale_issue: { fr: 'Vente', en: 'Sale' },
  supplier_return: { fr: 'Retour fournisseur', en: 'Supplier return' },
  transfer_in: { fr: 'Transfert entrant', en: 'Transfer in' },
  transfer_out: { fr: 'Transfert sortant', en: 'Transfer out' },
  repair_return: { fr: 'Retour réparation', en: 'Repair return' },
  after_sales: { fr: 'Retour SAV', en: 'After-sales return' },
};
export function movementKind(kind: string, locale: Locale) {
  return movementKinds[kind]?.[locale] ?? kind.replaceAll('_', ' ');
}

export const conditions: Record<Balance['condition'], { fr: string; en: string; tone: Tone }> = {
  available: { fr: 'Vendable', en: 'Sellable', tone: 'green' },
  quarantine: { fr: 'Quarantaine', en: 'Quarantine', tone: 'amber' },
  damaged: { fr: 'Endommagé', en: 'Damaged', tone: 'red' },
  returned: { fr: 'Retourné', en: 'Returned', tone: 'violet' },
};

export function level(balance: Balance): { fr: string; en: string; tone: Tone } {
  if (balance.condition !== 'available') return conditions[balance.condition];
  if (balance.available <= 0) return { fr: 'Rupture', en: 'Out of stock', tone: 'red' };
  return { fr: 'Disponible', en: 'Available', tone: 'green' };
}
