import { PINNED_MONET_REVISION } from '../monet-policy.js';

export type Capability = 'priceHistory' | 'offers' | 'coverage' | 'purchaseFeed';
export type CapabilityStatus = { available: boolean; reason: string; pinnedRevision: string };

/** Fail closed until MONET offers a scoped service credential and a supported feed. */
export function capabilityStatus(capability: Capability, connected: boolean, scopedServiceAuth: boolean): CapabilityStatus {
  const reason = !connected ? 'disconnected' : !scopedServiceAuth ? 'scoped service authorization unavailable'
    : capability === 'coverage' ? 'coverage endpoint unavailable'
      : capability === 'purchaseFeed' ? 'versioned change feed unavailable'
        : 'awaiting supported instance verification';
  return { available: false, reason, pinnedRevision: PINNED_MONET_REVISION };
}

function record(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RangeError('Schema drift');
  return raw as Record<string, unknown>;
}
function string(value: unknown): string {
  if (typeof value !== 'string' || value.length > 512) throw new RangeError('Schema drift');
  return value;
}
function optional(value: unknown): string | null { return value === null ? null : string(value); }
function decimal(value: unknown): string {
  const text = string(value);
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,4})?$/.test(text)) throw new RangeError('Schema drift');
  return text;
}
function date(value: unknown): string {
  const text = string(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) throw new RangeError('Schema drift');
  return text;
}

/** Only the pinned MONET response subset is projected; receipt IDs never leave the adapter. */
export function projectPriceHistory(raw: unknown) {
  const body = record(raw);
  if (!Array.isArray(body.items) || !Number.isInteger(body.total) || !Number.isInteger(body.page) || !Number.isInteger(body.pageSize)) throw new RangeError('Schema drift');
  if (body.items.length > 100) throw new RangeError('Response too large');
  const items = body.items.map(item => {
    const row = record(item), merchant = row.merchant === null ? null : record(row.merchant);
    return { observationId:string(row.id), purchasedOn:date(row.occurredOn), merchantId:merchant ? string(merchant.id) : null,
      variant:optional(row.variant), normalizedUnit:optional(row.normalizedUnit), normalizedUnitPrice:row.normalizedUnitPrice === null ? null : decimal(row.normalizedUnitPrice) };
  });
  return { items, total:body.total as number, page:body.page as number, pageSize:body.pageSize as number,
    coverage: items.length === 0 || items.some(item => item.normalizedUnitPrice === null) ? 'unknown' as const : 'observed' as const };
}

/** Keep package and loyalty distinctions. Reject unknown numeric formats and missing dates. */
export function projectOffers(raw: unknown) {
  const body=record(raw);
  if (!Array.isArray(body.items) || body.items.length > 300) throw new RangeError('Schema drift');
  return {asOf:date(body.asOf), items:body.items.map(item=>{
    const row=record(item);
    return { id:string(row.id), productId:optional(row.productId), merchantId:string(row.merchantId),
      price:decimal(row.promoPrice), regularPrice:row.regularPrice === null ? null : decimal(row.regularPrice),
      quantity:decimal(row.quantity), unit:string(row.unit), sizeAmount:row.sizeAmount === null ? null : decimal(row.sizeAmount),
      sizeUnit:optional(row.sizeUnit), normalizedUnit:optional(row.normalizedUnit),
      normalizedUnitPrice:row.normalizedUnitPrice === null ? null : decimal(row.normalizedUnitPrice),
      loyaltyProgram:optional(row.loyaltyProgram), validFrom:date(row.validFrom), validTo:date(row.validTo) };
  })};
}
