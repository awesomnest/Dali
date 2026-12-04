/** External price fields projected into DALI only after a scoped MONET API exists. */
export interface MonetPricePoint {
  productId: string;
  amount: string;
  currency: string;
  quantity: string;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'piece';
  packageSize: string | null;
  promotionStart: string | null;
  promotionEnd: string | null;
  loyaltyTerms: string | null;
}

const decimal = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/;
const date = /^\d{4}-\d{2}-\d{2}$/;
const fields = ['productId','amount','currency','quantity','unit','packageSize','promotionStart','promotionEnd','loyaltyTerms'];
const optional = (value: unknown, limit: number): string | null => {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f]/u.test(value)) throw new RangeError('Invalid price field');
  return value;
};

/** Fail closed on schema drift and never retain account, receipt or customer fields. */
export function projectMonetPrice(input: unknown): MonetPricePoint {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RangeError('Invalid price response');
  const row = input as Record<string, unknown>;
  if (Object.keys(row).some(key => !fields.includes(key))) throw new RangeError('Unsupported price response field');
  if (typeof row.productId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(row.productId) ||
      typeof row.amount !== 'string' || !decimal.test(row.amount) ||
      typeof row.quantity !== 'string' || !decimal.test(row.quantity) || row.quantity === '0' ||
      typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency) ||
      !['g','kg','ml','l','piece'].includes(String(row.unit))) throw new RangeError('Invalid price response');
  const packageSize = optional(row.packageSize, 100);
  const promotionStart = optional(row.promotionStart, 10);
  const promotionEnd = optional(row.promotionEnd, 10);
  const loyaltyTerms = optional(row.loyaltyTerms, 500);
  if ((promotionStart && !date.test(promotionStart)) || (promotionEnd && !date.test(promotionEnd)) ||
      (promotionStart && promotionEnd && promotionStart > promotionEnd)) throw new RangeError('Invalid promotion dates');
  return {productId:row.productId,amount:row.amount,currency:row.currency,quantity:row.quantity,
    unit:row.unit as MonetPricePoint['unit'],packageSize,promotionStart,promotionEnd,loyaltyTerms};
}

export const unavailablePriceAssessment = {
  status: 'unknown',
  reason: 'MONET price, promotion and coverage access requires a scoped read-only service contract',
  history: null,
  offers: [],
  coverage: null,
} as const;
