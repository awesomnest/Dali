import { authenticatedRead, authenticatedWrite } from './auth';
import type { Locale } from './i18n';

export interface Household {
  name: string;
}

export const roles = ['ADMIN', 'ADULT', 'CHILD'] as const;
export type Role = (typeof roles)[number];

export interface Account {
  id: string;
  email: string;
  role: Role;
  locale: Locale;
}

export type AccountInput = Omit<Account, 'id'> & { password?: string };

export interface MemberFields {
  name: string;
  ageGroup: string;
  portionEquivalent: string;
  mealParticipation: string[];
  dietaryConstraints: string[];
  dietaryPreferences: string[];
  accountId?: string | null;
}

export interface Member extends MemberFields {
  id: string;
}

export const meals = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

export interface Guest {
  name: string;
  portionEquivalent: string;
}

export interface AttendanceInput {
  memberIds: string[];
  guests: Guest[];
}

export interface Attendance extends AttendanceInput {
  date: string;
  meal: string;
  peopleServed: number;
  portionEquivalent: string;
}

export const portionPattern = '[0-9]{1,4}([.,][0-9]{1,2})?';

export function normalizePortion(portion: string): string {
  const [whole, fraction] = portion.replace(',', '.').split('.');
  return `${Number(whole)}.${(fraction ?? '').padEnd(2, '0')}`;
}

export function displayPortion(portion: string, locale: Locale): string {
  return locale === 'sk' ? portion.replace('.', ',') : portion;
}

function attendancePath(date: string, meal: string): string {
  return `household/attendance?${new URLSearchParams({ date, meal })}`;
}

export const household = {
  read: () => authenticatedRead<Household>('household'),
  update: (name: string) => authenticatedWrite<Household>('household', 'PATCH', { name }),
  members: () => authenticatedRead<Member[]>('household/members'),
  saveMember: (input: MemberFields, id?: string) => id
    ? authenticatedWrite<Member>(`household/members/${id}`, 'PATCH', input)
    : authenticatedWrite<Member>('household/members', 'POST', input),
  accounts: () => authenticatedRead<Account[]>('household/accounts'),
  createAccount: (input: AccountInput & { password: string }) =>
    authenticatedWrite<Account>('household/accounts', 'POST', input),
  updateAccount: (id: string, input: Partial<AccountInput>) =>
    authenticatedWrite<Account>(`household/accounts/${id}`, 'PATCH', input),
  attendance: (date: string, meal: string) => authenticatedRead<Attendance>(attendancePath(date, meal)),
  saveAttendance: (date: string, meal: string, input: AttendanceInput) =>
    authenticatedWrite<Attendance>(attendancePath(date, meal), 'PUT', input),
};
