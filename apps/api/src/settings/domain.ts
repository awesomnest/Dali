import type { ApiOkResponse } from '@nestjs/swagger';

const storeKinds = ['primary', 'secondary', 'opportunistic', 'followed'] as const;
const storageTypes = ['freezer', 'fridge', 'pantry', 'other'] as const;
const fullnessLevels = ['available', 'limited', 'full'] as const;
const maxItems = 32;
const nameLimit = 120;
const noteLimit = 600;
const urlLimit = 2048;
const maxMinutes = 1440;
const moneyPattern = '^[0-9]{1,9}(\\.[0-9]{1,2})?$';
const quantityPattern = '^[0-9]{1,9}(\\.[0-9]{1,3})?$';

interface Store {
  name: string;
  kind: (typeof storeKinds)[number];
  location: string;
  onlineUrl: string;
  loyalty: string;
}

interface Staple {
  name: string;
  minimum: string;
  unit: string;
}

interface PreferredProduct {
  product: string;
  brand: string;
  quality: string;
  exclusions: string[];
}

interface Storage {
  name: string;
  type: (typeof storageTypes)[number];
  capacity: string;
  fullness: (typeof fullnessLevels)[number];
  temperature: string;
  seasonalNotes: string;
  limitations: string;
  preferredCategories: string[];
}

export interface Purchasing {
  stores: Store[];
  shoppingDays: number[];
  budget: string | null;
  currency: string;
  bulkExceptions: string[];
  staples: Staple[];
  preferredProducts: PreferredProduct[];
}

export interface Kitchen {
  equipment: string[];
  skill: string;
  activeMinutes: number | null;
  totalMinutes: number | null;
  storage: Storage[];
}

export const defaultPurchasing: Purchasing = {
  stores: [],
  shoppingDays: [],
  budget: null,
  currency: 'EUR',
  bulkExceptions: [],
  staples: [],
  preferredProducts: [],
};

export const defaultKitchen: Kitchen = {
  equipment: [],
  skill: '',
  activeMinutes: null,
  totalMinutes: null,
  storage: [],
};

function record(input: unknown, keys: string[]): Record<string, unknown> {
  if (
    !input || typeof input !== 'object' || Array.isArray(input) ||
    Object.keys(input).length !== keys.length ||
    !keys.every(key => Object.hasOwn(input, key))
  ) {
    throw new TypeError('Invalid settings fields');
  }
  return input as Record<string, unknown>;
}

function text(value: unknown, maxLength: number, required = false): string {
  if (
    typeof value !== 'string' || value.length > maxLength || /\p{Cc}/u.test(value) ||
    (required && !value.trim())
  ) {
    throw new TypeError('Invalid settings text');
  }
  return value.trim();
}

function name(value: unknown): string {
  return text(value, nameLimit, true);
}

function note(value: unknown): string {
  return text(value, noteLimit);
}

function list<T>(value: unknown, parser: (entry: unknown) => T, limit = maxItems): T[] {
  if (!Array.isArray(value) || value.length > limit) throw new TypeError('Invalid settings list');
  return value.map(parser);
}

function normalizedName(value: string): string {
  return value.normalize('NFC').trim().toLowerCase();
}

function unique<T>(values: T[], key: (entry: T) => string | number): T[] {
  if (new Set(values.map(key)).size !== values.length) throw new TypeError('Duplicate settings list entry');
  return values;
}

function names(value: unknown): string[] {
  return unique(list(value, name), normalizedName);
}

function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  const match = choices.find(entry => entry === value);
  if (!match) throw new TypeError('Invalid settings choice');
  return match;
}

function integer(value: unknown, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    throw new TypeError('Invalid settings number');
  }
  return value;
}

function decimal(value: unknown, pattern: string, precision: number): string {
  if (typeof value !== 'string' || !new RegExp(pattern).test(value)) {
    throw new TypeError('Invalid settings decimal');
  }
  const [whole, fraction = ''] = value.split('.');
  return `${BigInt(whole)}.${fraction.padEnd(precision, '0')}`;
}

function currency(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
    throw new TypeError('Invalid currency code');
  }
  return value;
}

function onlineUrl(value: unknown): string {
  const address = text(value, urlLimit);
  if (address) {
    const url = new URL(address);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new TypeError('Invalid online store URL');
    }
  }
  return address;
}

function store(input: unknown): Store {
  const value = record(input, ['name', 'kind', 'location', 'onlineUrl', 'loyalty']);
  return {
    name: name(value.name),
    kind: choice(value.kind, storeKinds),
    location: note(value.location),
    onlineUrl: onlineUrl(value.onlineUrl),
    loyalty: note(value.loyalty),
  };
}

function staple(input: unknown): Staple {
  const value = record(input, ['name', 'minimum', 'unit']);
  return {
    name: name(value.name),
    minimum: decimal(value.minimum, quantityPattern, 3),
    unit: name(value.unit),
  };
}

function preferredProduct(input: unknown): PreferredProduct {
  const value = record(input, ['product', 'brand', 'quality', 'exclusions']);
  return {
    product: name(value.product),
    brand: text(value.brand, nameLimit),
    quality: note(value.quality),
    exclusions: names(value.exclusions),
  };
}

function storage(input: unknown): Storage {
  const value = record(input, [
    'name', 'type', 'capacity', 'fullness', 'temperature', 'seasonalNotes', 'limitations', 'preferredCategories',
  ]);
  return {
    name: name(value.name),
    type: choice(value.type, storageTypes),
    capacity: note(value.capacity),
    fullness: choice(value.fullness, fullnessLevels),
    temperature: note(value.temperature),
    seasonalNotes: note(value.seasonalNotes),
    limitations: note(value.limitations),
    preferredCategories: names(value.preferredCategories),
  };
}

export function parsePurchasing(input: unknown): Purchasing {
  const value = record(input, Object.keys(defaultPurchasing));
  return {
    stores: list(value.stores, store),
    shoppingDays: unique(list(value.shoppingDays, day => integer(day, 7), 7), day => day),
    budget: value.budget === null ? null : decimal(value.budget, moneyPattern, 2),
    currency: currency(value.currency),
    bulkExceptions: names(value.bulkExceptions),
    staples: unique(list(value.staples, staple), item => normalizedName(item.name)),
    preferredProducts: list(value.preferredProducts, preferredProduct),
  };
}

export function parseKitchen(input: unknown): Kitchen {
  const value = record(input, Object.keys(defaultKitchen));
  const activeMinutes = value.activeMinutes === null ? null : integer(value.activeMinutes, maxMinutes);
  const totalMinutes = value.totalMinutes === null ? null : integer(value.totalMinutes, maxMinutes);
  if (activeMinutes !== null && totalMinutes !== null && activeMinutes > totalMinutes) {
    throw new TypeError('Active cooking time exceeds total time');
  }
  return {
    equipment: names(value.equipment),
    skill: note(value.skill),
    activeMinutes,
    totalMinutes,
    storage: unique(list(value.storage, storage), location => normalizedName(location.name)),
  };
}

function minorUnits(value: string): bigint {
  return BigInt(value.replace('.', ''));
}

export function checkPurchaseBudget(
  settings: Purchasing,
  candidate: { total: string; currency: string; bulkCategory?: string },
): 'within-budget' | 'bulk-exception' | 'over-budget' | 'currency-mismatch' {
  const total = decimal(candidate.total, moneyPattern, 2);
  if (candidate.currency !== settings.currency) return 'currency-mismatch';
  if (settings.budget === null || minorUnits(total) <= minorUnits(settings.budget)) return 'within-budget';
  const bulkCategory = candidate.bulkCategory && normalizedName(candidate.bulkCategory);
  if (bulkCategory && settings.bulkExceptions.some(category => normalizedName(category) === bulkCategory)) {
    return 'bulk-exception';
  }
  return 'over-budget';
}

// Quantities must already be in the staple's configured unit.
export function needsStapleReplenishment(staple: Staple, available: string): boolean {
  const quantity = decimal(available, quantityPattern, 3);
  return minorUnits(quantity) < minorUnits(staple.minimum);
}

// Approval refers to a recorded approval for this candidate from an authenticated account.
export function checkStorageRecommendation(
  settings: Kitchen,
  candidate: { kind: 'bulk' | 'freezing'; storageName: string },
  approvedByRole?: 'ADMIN' | 'ADULT' | 'CHILD',
): 'allowed' | 'approval-required' | 'storage-unavailable' {
  const location = settings.storage.find(item => normalizedName(item.name) === normalizedName(candidate.storageName));
  if (!location || (candidate.kind === 'freezing' && location.type !== 'freezer')) return 'storage-unavailable';
  if (location.fullness === 'full' && approvedByRole !== 'ADMIN' && approvedByRole !== 'ADULT') {
    return 'approval-required';
  }
  return 'allowed';
}

type Schema = Extract<NonNullable<Parameters<typeof ApiOkResponse>[0]>, { schema: unknown }>['schema'];

function dataObject(properties: Record<string, Schema>): Schema {
  return { type: 'object', additionalProperties: false, properties, required: Object.keys(properties) };
}

function dataList(items: Schema, extras: Partial<Schema> = {}): Schema {
  return { type: 'array', maxItems, items, ...extras };
}

const nameSchema = { type: 'string', minLength: 1, maxLength: nameLimit };
const noteSchema = { type: 'string', maxLength: noteLimit };
const namesSchema = dataList(nameSchema, { uniqueItems: true });
const minutesSchema = { type: 'integer', minimum: 1, maximum: maxMinutes, nullable: true };

export const purchasingSchema = dataObject({
  stores: dataList(dataObject({
    name: nameSchema,
    kind: { type: 'string', enum: [...storeKinds] },
    location: noteSchema,
    onlineUrl: { type: 'string', maxLength: urlLimit, description: 'Empty or an HTTP(S) URL without credentials' },
    loyalty: noteSchema,
  })),
  shoppingDays: dataList({ type: 'integer', minimum: 1, maximum: 7 }, { maxItems: 7, uniqueItems: true }),
  budget: { type: 'string', pattern: moneyPattern, nullable: true },
  currency: { type: 'string', pattern: '^[A-Z]{3}$' },
  bulkExceptions: namesSchema,
  staples: dataList(dataObject({
    name: nameSchema,
    minimum: { type: 'string', pattern: quantityPattern },
    unit: nameSchema,
  })),
  preferredProducts: dataList(dataObject({
    product: nameSchema,
    brand: { type: 'string', maxLength: nameLimit },
    quality: noteSchema,
    exclusions: namesSchema,
  })),
});

export const kitchenSchema = dataObject({
  equipment: namesSchema,
  skill: noteSchema,
  activeMinutes: minutesSchema,
  totalMinutes: minutesSchema,
  storage: dataList(dataObject({
    name: nameSchema,
    type: { type: 'string', enum: [...storageTypes] },
    capacity: noteSchema,
    fullness: { type: 'string', enum: [...fullnessLevels] },
    temperature: noteSchema,
    seasonalNotes: noteSchema,
    limitations: noteSchema,
    preferredCategories: namesSchema,
  })),
});
