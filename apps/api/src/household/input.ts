import { BadRequestException } from '@nestjs/common';
import { object } from '../auth.js';
import { adminEmail, adminPassword } from '../initial-admin.js';

export const mealPattern = '^[a-z][a-z0-9_-]{0,31}$';
export const portionPattern = '^[0-9]{1,4}(\\.[0-9]{1,2})?$';
export const datePattern = '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
export const roles = ['ADMIN', 'ADULT', 'CHILD'] as const;
export const locales = ['en', 'sk'] as const;

export interface MemberFields {
  name: string;
  ageGroup: string;
  portionEquivalent: string;
  mealParticipation: string[];
  dietaryConstraints: string[];
  dietaryPreferences: string[];
  accountId: string | null;
}

export interface AccountFields {
  email: string;
  password: string;
  role: typeof roles[number];
  locale: typeof locales[number];
}

export interface Guest {
  name: string;
  portionEquivalent: string;
}

export interface Slot {
  date: string;
  meal: string;
}

export function text(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || value.length > maxLength || !value.trim() || /\p{Cc}/u.test(value)) {
    throw new BadRequestException('Invalid text');
  }
  return value.trim();
}

export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException('Invalid identifier');
  }
  return value.toLowerCase();
}

function portion(value: unknown): string {
  if (typeof value !== 'string' || !new RegExp(portionPattern).test(value)) {
    throw new BadRequestException('Invalid portion equivalent');
  }
  return value;
}

function mealKey(value: unknown): string {
  if (typeof value !== 'string' || !new RegExp(mealPattern).test(value)) {
    throw new BadRequestException('Invalid meal key');
  }
  return value;
}

function array<T>(value: unknown, maxLength: number, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > maxLength) throw new BadRequestException('Invalid list');
  return value.map(parse);
}

function distinct<T>(values: T[]): T[] {
  if (new Set(values).size !== values.length) throw new BadRequestException('Duplicate list item');
  return values;
}

function fields<T extends Record<keyof T, unknown>>(
  input: unknown,
  parsers: { [K in keyof T]: (value: unknown) => T[K] },
  required: readonly (keyof T)[],
): Partial<T> {
  const values = object(input, Object.keys(parsers));
  const result: Partial<T> = {};
  for (const key of Object.keys(parsers) as (keyof T & string)[]) {
    if (Object.hasOwn(values, key) || required.includes(key)) result[key] = parsers[key](values[key]);
  }
  if (!Object.keys(result).length) throw new BadRequestException('No changes supplied');
  return result;
}

const memberParsers = {
  name: (value: unknown) => text(value, 120),
  ageGroup: (value: unknown) => text(value, 64),
  portionEquivalent: portion,
  mealParticipation: (value: unknown) => distinct(array(value, 32, mealKey)),
  dietaryConstraints: (value: unknown) => array(value, 32, item => text(item, 200)),
  dietaryPreferences: (value: unknown) => array(value, 32, item => text(item, 200)),
  accountId: (value: unknown) => value === null ? null : uuid(value),
};
const requiredMemberFields = [
  'name', 'ageGroup', 'portionEquivalent', 'mealParticipation', 'dietaryConstraints', 'dietaryPreferences',
] as const;
export function memberFields(input: unknown, create: true): Omit<MemberFields, 'accountId'> & { accountId?: string | null };
export function memberFields(input: unknown, create: false): Partial<MemberFields>;
export function memberFields(input: unknown, create: boolean): Partial<MemberFields> {
  return fields<MemberFields>(input, memberParsers, create ? requiredMemberFields : []);
}

function choice<T extends string>(value: unknown, options: readonly T[]): T {
  const match = options.find(option => option === value);
  if (!match) throw new BadRequestException('Invalid choice');
  return match;
}

const accountParsers = {
  email: (value: unknown) => {
    const email = adminEmail(value);
    if (!email || /\p{Cc}/u.test(email)) throw new BadRequestException('Invalid email');
    return email;
  },
  password: (value: unknown) => {
    if (!adminPassword(value)) throw new BadRequestException('Invalid password');
    return value;
  },
  role: (value: unknown) => choice(value, roles),
  locale: (value: unknown) => choice(value, locales),
};
export function accountFields(input: unknown, create: true): AccountFields;
export function accountFields(input: unknown, create: false): Partial<AccountFields>;
export function accountFields(input: unknown, create: boolean): Partial<AccountFields> {
  return fields<AccountFields>(input, accountParsers, create ? ['email', 'password', 'role', 'locale'] : []);
}

export function attendanceSlot(date: unknown, meal: unknown): Slot {
  if (typeof date !== 'string' || !new RegExp(datePattern).test(date) || date.startsWith('0000-')) {
    throw new BadRequestException('Invalid date');
  }
  const instant = new Date(date);
  if (Number.isNaN(instant.getTime()) || instant.toISOString().slice(0, 10) !== date) {
    throw new BadRequestException('Invalid date');
  }
  return { date, meal: mealKey(meal) };
}

export function attendanceFields(input: unknown): { memberIds: string[]; guests: Guest[] } {
  const body = object(input, ['memberIds', 'guests']);
  return {
    memberIds: distinct(array(body.memberIds, 1000, uuid)),
    guests: array(body.guests, 100, item => {
      const guest = object(item, ['name', 'portionEquivalent']);
      return { name: text(guest.name, 120), portionEquivalent: portion(guest.portionEquivalent) };
    }),
  };
}
