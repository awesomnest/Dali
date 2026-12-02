import { BadRequestException } from '@nestjs/common';
import { object } from '../auth.js';
import { text } from '../household/input.js';
import { defaultKitchen, defaultPurchasing, parseKitchen, parsePurchasing } from './domain.js';

export const scopes = ['household', 'personal'] as const;
export type Scope = typeof scopes[number];

export const effects = ['require', 'avoid'] as const;
export const priorities = ['mandatory', 'preferred'] as const;
export interface Rule {
  target: string;
  effect: typeof effects[number];
  priority: typeof priorities[number];
}
export interface PersonalSettings {
  cuisines: string[];
  rules: Rule[];
  objectives: string[];
}
export interface HouseholdSettings extends PersonalSettings {
  routines: string;
  recurringDishes: string[];
  recurringPurchases: string[];
  garden: string;
  purchasing: ReturnType<typeof parsePurchasing>;
  kitchen: ReturnType<typeof parseKitchen>;
}

export const personalDefaults: PersonalSettings = { cuisines: [], rules: [], objectives: [] };
export const householdDefaults: HouseholdSettings = {
  ...personalDefaults, routines: '', recurringDishes: [], recurringPurchases: [], garden: '',
  purchasing: defaultPurchasing, kitchen: defaultKitchen,
};

export const paths = ['quick', 'comprehensive'] as const;
export type Path = typeof paths[number];
export const stepFields = {
  basics: ['cuisines', 'rules', 'objectives'],
  purchasing: ['purchasing'],
  kitchen: ['kitchen'],
  routines: ['routines', 'recurringDishes', 'recurringPurchases'],
  garden: ['garden'],
} as const satisfies Record<string, (readonly (keyof HouseholdSettings)[])>;
export type Step = keyof typeof stepFields;

export const stepsByPath: Record<Path, readonly Step[]> = {
  quick: ['basics', 'purchasing', 'kitchen'],
  comprehensive: ['basics', 'purchasing', 'kitchen', 'routines', 'garden'],
};
export const statuses = ['saved', 'skipped'] as const;
export type Status = typeof statuses[number];

function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  const match = choices.find(option => option === value);
  if (!match) throw new BadRequestException('Invalid choice');
  return match;
}

export function settingScope(value: unknown): Scope {
  return choice(value, scopes);
}

export function onboardingPath(value: unknown): Path {
  return choice(value, paths);
}

function revisionNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 2147483647) {
    throw new BadRequestException('Invalid revision');
  }
  return value;
}

function array<T>(value: unknown, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > 100) throw new BadRequestException('Invalid list');
  return value.map(parse);
}

function list(value: unknown): string[] {
  return array(value, item => text(item, 200));
}

function notes(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/u.test(value)) {
    throw new BadRequestException('Invalid notes');
  }
  return value.trim();
}

function rule(value: unknown): Rule {
  const { target, effect, priority } = object(value, ['target', 'effect', 'priority']);
  return { target: text(target, 200), effect: choice(effect, effects), priority: choice(priority, priorities) };
}

const valueParsers: { [K in keyof HouseholdSettings]: (value: unknown) => HouseholdSettings[K] } = {
  cuisines: list, rules: value => array(value, rule), objectives: list,
  routines: notes, recurringDishes: list, recurringPurchases: list, garden: notes,
  purchasing: parsePurchasing, kitchen: parseKitchen,
};

function parseValues(input: unknown, fields: readonly (keyof HouseholdSettings)[]): Partial<HouseholdSettings> {
  const body = object(input, [...fields]);
  if (!Object.keys(body).length) throw new BadRequestException('No settings supplied');
  const result: Partial<HouseholdSettings> = {};
  function parseField<K extends keyof HouseholdSettings>(key: K) {
    result[key] = valueParsers[key](body[key]);
  }
  try {
    for (const key of fields) {
      if (Object.hasOwn(body, key)) parseField(key);
    }
  } catch (error) {
    if (error instanceof TypeError) throw new BadRequestException('Invalid settings values');
    throw error;
  }
  return result;
}

export function settingsInput(input: unknown, scope: Scope) {
  const { revision, values } = object(input, ['revision', 'values']);
  const fields = scope === 'household'
    ? Object.keys(householdDefaults) as (keyof HouseholdSettings)[]
    : Object.keys(personalDefaults) as (keyof PersonalSettings)[];
  return { revision: revisionNumber(revision), values: parseValues(values, fields) };
}

export function onboardingInput(input: unknown, path: Path) {
  const body = object(input, ['step', 'status', 'revision', 'settingsRevision', 'values']);
  const step = choice(body.step, stepsByPath[path]);
  const status = choice(body.status, statuses);
  const revision = revisionNumber(body.revision);
  const hasValues = Object.hasOwn(body, 'values');
  if (hasValues && status === 'skipped') throw new BadRequestException('Skipped step cannot have settings');
  if (hasValues) {
    return {
      step, status, revision, settingsRevision: revisionNumber(body.settingsRevision),
      values: parseValues(body.values, stepFields[step]),
    };
  }
  if (Object.hasOwn(body, 'settingsRevision')) throw new BadRequestException('Unexpected settings revision');
  return { step, status, revision };
}
