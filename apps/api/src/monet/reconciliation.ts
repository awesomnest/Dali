/** Pure, conservative boundary for a future MONET food-line feed. No raw receipt is retained. */
export type FoodLine = {
  externalId: string; version: string; productId: string; quantity: string;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'piece'; purchasedOn: string; storeId: string;
  deleted: boolean;
};
export type LocalPurchase = {
  id: string; externalId?: string; productId: string; quantity: string;
  unit: FoodLine['unit']; purchasedOn: string; storeId: string;
};
export type Resolution = { kind: 'linked'; purchaseId: string } | { kind: 'review'; reason: string } | { kind: 'new' };

const decimal = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,6})?$/;
const id = /^[\w:-]{1,128}$/;
function micro(value: string): bigint {
  if (!decimal.test(value)) throw new RangeError('Invalid quantity');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'));
}
function canonicalQuantity(value: string, unit: FoodLine['unit']): [bigint, 'mass' | 'volume' | 'piece'] {
  const n = micro(value);
  if (n <= 0n) throw new RangeError('Quantity must be positive');
  if (unit === 'kg') return [n * 1000n, 'mass'];
  if (unit === 'g') return [n, 'mass'];
  if (unit === 'l') return [n * 1000n, 'volume'];
  if (unit === 'ml') return [n, 'volume'];
  return [n, 'piece'];
}
export function normalizeFoodLine(raw: unknown): FoodLine {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RangeError('Invalid food line');
  const line = raw as Record<string, unknown>;
  const allowed = ['externalId','version','productId','quantity','unit','purchasedOn','storeId','deleted'];
  if (Object.keys(line).some(key => !allowed.includes(key))) throw new RangeError('Unexpected field');
  for (const key of ['externalId','version','productId','storeId']) if (typeof line[key] !== 'string' || !id.test(line[key] as string)) throw new RangeError('Invalid identifier');
  if (typeof line.quantity !== 'string' || !['g','kg','ml','l','piece'].includes(String(line.unit))) throw new RangeError('Ambiguous quantity');
  canonicalQuantity(line.quantity, line.unit as FoodLine['unit']);
  if (typeof line.purchasedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(line.purchasedOn) || Number.isNaN(Date.parse(line.purchasedOn))) throw new RangeError('Invalid date');
  if (typeof line.deleted !== 'boolean') throw new RangeError('Invalid deletion marker');
  return line as FoodLine;
}

/** Stable linkage wins. Otherwise only one exact product/quantity/store/date match is safe. */
export function reconcile(line: FoodLine, purchases: LocalPurchase[]): Resolution {
  const linked = purchases.filter(p => p.externalId === line.externalId);
  if (linked.length > 1) return {kind:'review',reason:'duplicate stable linkage'};
  if (linked.length === 1) return {kind:'linked',purchaseId:linked[0].id};
  if (line.deleted) return {kind:'review',reason:'unlinked deletion'};
  const [quantity, dimension] = canonicalQuantity(line.quantity,line.unit);
  const candidates = purchases.filter(p => {
    if (p.externalId || p.productId !== line.productId || p.storeId !== line.storeId || p.purchasedOn !== line.purchasedOn) return false;
    const [other, otherDimension] = canonicalQuantity(p.quantity,p.unit);
    return dimension === otherDimension && quantity === other;
  });
  if (candidates.length > 1) return {kind:'review',reason:'ambiguous purchase'};
  return candidates.length === 1 ? {kind:'linked',purchaseId:candidates[0].id} : {kind:'new'};
}

/** Delta from an immutable prior version; caller must post a compensating ledger event. */
export function versionDelta(previous: FoodLine | null, next: FoodLine): bigint {
  if (previous && previous.externalId !== next.externalId) throw new RangeError('Changed stable ID');
  const [current, dimension] = canonicalQuantity(next.quantity,next.unit);
  const prior = previous ? canonicalQuantity(previous.quantity,previous.unit) : [0n,dimension] as const;
  if (prior[1] !== dimension) throw new RangeError('Incompatible correction units');
  return (next.deleted ? 0n : current) - (previous && !previous.deleted ? prior[0] : 0n);
}
