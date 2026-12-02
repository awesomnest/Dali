import { authenticatedRead, authenticatedWrite } from '../auth';

export interface Rule { target: string; effect: 'require' | 'avoid'; priority: 'mandatory' | 'preferred' }
export interface Personal { cuisines: string[]; rules: Rule[]; objectives: string[] }
export interface Store { name: string; kind: 'primary' | 'secondary' | 'opportunistic' | 'followed'; location: string; onlineUrl: string; loyalty: string }
export interface Purchasing {
  stores: Store[];
  shoppingDays: number[];
  budget: string | null;
  currency: string;
  bulkExceptions: string[];
  staples: { name: string; minimum: string; unit: string }[];
  preferredProducts: { product: string; brand: string; quality: string; exclusions: string[] }[];
}
export interface Storage {
  name: string;
  type: 'freezer' | 'fridge' | 'pantry' | 'other';
  capacity: string;
  fullness: 'available' | 'limited' | 'full';
  temperature: string;
  seasonalNotes: string;
  limitations: string;
  preferredCategories: string[];
}
export interface Kitchen { equipment: string[]; skill: string; activeMinutes: number | null; totalMinutes: number | null; storage: Storage[] }
export interface Household extends Personal { routines: string; recurringDishes: string[]; recurringPurchases: string[]; garden: string; purchasing: Purchasing; kitchen: Kitchen }
export type Scope = 'household' | 'personal';
export type Path = 'quick' | 'comprehensive';
export type Step = 'basics' | 'purchasing' | 'kitchen' | 'routines' | 'garden';
export type StepStatus = 'saved' | 'skipped';
interface Progress { revision: number; steps: Partial<Record<Step, StepStatus>>; complete: boolean }
export type Onboarding = Record<Path, Progress>;
export interface Settings {
  household: Household;
  personal: Personal;
  effective: { rules: (Rule & { scope: Scope })[]; conflicts: string[] };
  revisions: Record<Scope, number>;
}
export const steps: Record<Path, readonly Step[]> = {
  quick: ['basics', 'purchasing', 'kitchen'],
  comprehensive: ['basics', 'purchasing', 'kitchen', 'routines', 'garden'],
};

export const settingsApi = {
  read: () => authenticatedRead<Settings>('household/settings'),
  edit: (scope: Scope, revision: number, values: Partial<Household>) =>
    authenticatedWrite<Settings>(`household/settings/${scope}`, 'PATCH', { revision, values }),
  progress: () => authenticatedRead<Onboarding>('household/onboarding'),
  advance: (path: Path, input: { step: Step; status: StepStatus; revision: number; settingsRevision?: number; values?: Partial<Household> }) =>
    authenticatedWrite<Onboarding>(`household/onboarding/${path}`, 'PUT', input),
};

export function stepValues(step: Step, data: Personal | Household): Partial<Household> {
  if (step === 'basics') return { cuisines: data.cuisines, rules: data.rules, objectives: data.objectives };
  if (!('purchasing' in data)) throw new Error('Household settings required');
  switch (step) {
    case 'purchasing': {
      const current = data.purchasing;
      return {
        purchasing: {
          ...current,
          budget: current.budget?.trim().replace(',', '.') || null,
          staples: current.staples.map(staple => ({
            ...staple, minimum: staple.minimum.trim().replace(',', '.'),
          })),
        },
      };
    }
    case 'kitchen': return { kitchen: data.kitchen };
    case 'routines': return { routines: data.routines, recurringDishes: data.recurringDishes, recurringPurchases: data.recurringPurchases };
    case 'garden': return { garden: data.garden };
  }
}
