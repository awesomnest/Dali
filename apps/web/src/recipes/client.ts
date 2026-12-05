import { authenticatedRead, authenticatedWrite } from '../auth';
import type { Locale } from '../i18n';

export type View = 'concise' | 'detailed';
export interface Line { ingredientId: string; quantity: string; unit: string; scaling: { mode: 'linear' | 'nonlinear'; note?: string; overrideQuantity?: string }; qualityHint?: string; substitutions?: string[] }
export interface Instructions { detailed: string; concise: string }
export interface RecipeData {
  cuisine?: string; mealTypeIds?: string[];
  title: string; locale: Locale; source: string; basePortions: string; ingredients: Line[];
  instructions: Instructions; translations: Partial<Record<Locale, { title: string; instructions: Instructions }>>;
  timing: Record<'active' | 'total' | 'rest' | 'ferment' | 'marinade' | 'defrost', number | null>;
  equipment: string[]; yield: string; storage: string; reheat?: string;
}
export interface Recipe { id: string; state: 'draft' | 'accepted' | 'archived' | 'rejected'; version: number; data: RecipeData; favourite: boolean; needsImprovement: boolean; tested: boolean }
export interface ImportReview { id: string; source: 'url' | 'photo' | 'document'; provenance: string; payload: unknown; errors: string[]; duplicates: string[]; duplicateKey: string; status: string }
const read = <T>(path: string) => authenticatedRead<T>(`recipes${path}`);
const write = <T>(path: string, method: 'POST' | 'PATCH', body: unknown) => authenticatedWrite<T>(`recipes${path}`, method, body);
export const recipes = {
  list: () => read<Recipe[]>(''),
  create: (data: RecipeData) => write<Recipe>('', 'POST', data),
  edit: (id: string, version: number, data: RecipeData) => write<Recipe>(`/${id}`, 'PATCH', { version, data }),
  version: (id: string, version: number) => read<Recipe>(`/${id}/versions/${version}`),
  exportCollection: (format: 'json' | 'markdown', ingredients = false) => read<{content: string}>(`/export${ingredients ? '/ingredients' : ''}?format=${format}`),
  export: (id: string, format: 'json' | 'markdown') => read<{content: string}>(`/${id}/export?format=${format}`),
  flags: (id: string, flags: {favourite?: boolean; needsImprovement?: boolean}) => write<Recipe>(`/${id}/flags`, 'PATCH', flags),
  state: (id: string, state: Recipe['state']) => write<Recipe>(`/${id}/state`, 'POST', { state }),
  preference: () => read<{view: View}>('/view-preference'),
  savePreference: (view: View) => write<{view: View}>('/view-preference', 'PATCH', { view }),
  scale: (id: string, portions: string) => read<RecipeData>(`/${id}/scale?${new URLSearchParams({ portions })}`),
  imports: () => read<ImportReview[]>('/imports'),
  submitImport: (body: {source: ImportReview['source']; provenance: string; raw: unknown}) => write<ImportReview>('/imports', 'POST', body),
  acceptImport: (id: string, data: RecipeData) => write<Recipe>(`/imports/${id}/accept`, 'POST', { data }),
};
