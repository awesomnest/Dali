import { authenticatedRead, authenticatedWrite } from '../auth';

export interface Ingredient {
  id: string;
  nameEn: string;
  nameSk: string;
  aliasesEn: string[];
  aliasesSk: string[];
  category: string;
  canonicalUnit: string;
  shelfLife: string;
  seasonality: string;
  storage: string;
  substitutions: string[];
  conversions: Record<string, unknown>;
}
export interface Product { id: string; name: string; brand: string; quality: string; retailerAliases: string[] }
export interface Variant { id: string; productId: string; packageQuantity: string; packageUnit: string; ingredientId: string | null; mappingStatus: 'unmapped' | 'pending' | 'confirmed' }
export interface Candidate { id: string; description: string; source: 'purchase' | 'import'; ingredientId: string | null; status: 'unmatched' | 'pending' | 'confirmed' }

const read = <T>(path: string) => authenticatedRead<T>(`catalogue/${path}`);
const write = <T>(path: string, method: 'POST' | 'PATCH', body: unknown) => authenticatedWrite<T>(`catalogue/${path}`, method, body);
export const catalogue = {
  ingredients: (query = '') => read<Ingredient[]>(`ingredients?q=${encodeURIComponent(query)}`),
  saveIngredient: (body: Omit<Ingredient, 'id'>, id?: string) => id ? write<Ingredient>(`ingredients/${id}`, 'PATCH', body) : write<Ingredient>('ingredients', 'POST', body),
  merge: (id: string, targetId: string) => write<Ingredient>(`ingredients/${id}/merge`, 'POST', { targetId }),
  products: () => read<Product[]>('products'),
  saveProduct: (body: Omit<Product, 'id'>, id?: string) => id ? write<Product>(`products/${id}`, 'PATCH', body) : write<Product>('products', 'POST', body),
  variants: () => read<Variant[]>('variants'),
  saveVariant: (body: object, id?: string) => id ? write<Variant>(`variants/${id}`, 'PATCH', body) : write<Variant>('variants', 'POST', body),
  candidates: () => read<Candidate[]>('candidates'),
  saveCandidate: (body: object, id?: string) => id ? write<Candidate>(`candidates/${id}`, 'PATCH', body) : write<Candidate>('candidates', 'POST', body),
};
