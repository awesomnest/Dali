import { createHash } from 'node:crypto';
import { scaleQuantity, type Scaling } from '../catalogue/quantity.js';

export interface RecipeLine {
  ingredientId: string;
  quantity: string;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'piece';
  scaling: Scaling;
  qualityHint?: string;
  substitutions?: string[];
}
export interface RecipeInstructions { detailed: string; concise: string }
export interface RecipeData {
  title: string;
  locale: 'en' | 'sk';
  source: string;
  cuisine?: string;
  mealTypeIds?: string[];
  basePortions: string;
  ingredients: RecipeLine[];
  instructions: RecipeInstructions;
  translations: Record<string, { title: string; instructions: RecipeInstructions }>;
  timing: { active: number | null; total: number | null; rest: number | null; ferment: number | null; marinade: number | null; defrost: number | null };
  equipment: string[];
  yield: string;
  storage: string;
  reheat?: string;
}

/** Scale a copy. Nonlinear lines retain their explicitly supplied quantity and note. */
export function scaleRecipe(data: RecipeData, portions: string): RecipeData {
  scaleQuantity('0', data.basePortions, portions, { mode: 'linear' }, { precision: 3, rounding: 'half-up' });
  const copy = structuredClone(data);
  copy.ingredients = copy.ingredients.map(line => ({
    ...line,
    quantity: scaleQuantity(line.quantity, data.basePortions, portions, line.scaling, {
      precision: 3,
      rounding: 'half-up',
    }).value,
  }));
  copy.basePortions = portions;
  return copy;
}

/** Preserve numeric timing and temperature instructions when a concise view is supplied. */
export function validateConcise(detailed: string, concise: string): void {
  if (typeof detailed !== 'string' || typeof concise !== 'string' || !detailed.trim() || !concise.trim()) {
    throw new RangeError('Instructions are required');
  }
  // Check explicit numeric durations, temperatures and common relative timing words.
  // Free-form prose cannot establish every safety implication; detailed text stays authoritative.
  const pattern = /\b\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:°\s*[cCfF]|degrees?\s*[cCfF]|stupň(?:ov|a|e)?|minutes?|mins?|hours?|hrs?|seconds?|secs?|minút(?:y|a)?|hodín|hodin(?:y|a)?|sekúnd|sekund(?:y|a)?)\b|\b(?:overnight|cez noc|do druhého dňa)\b/giu;
  const tokens = (value: string) => [...value.matchAll(pattern)].map(match => match[0].toLocaleLowerCase().replace(/\s+/gu, '').replace(',', '.'));
  const available = tokens(concise);
  for (const token of tokens(detailed)) {
    const index = available.indexOf(token);
    if (index < 0) throw new RangeError('Concise instructions must retain safety timing and temperatures');
    available.splice(index, 1);
  }
}

export type ImportSource = 'url' | 'photo' | 'document';
export interface ImportReview {
  source: ImportSource;
  provenance: string;
  payload: unknown;
  errors: string[];
  duplicateKey: string;
}

/** Retain bounded, inert input for a human reviewer. This performs no retrieval or extraction. */
export function validateImport(raw: unknown, source: ImportSource, provenance: string): ImportReview {
  if (!['url', 'photo', 'document'].includes(source)) throw new RangeError('Invalid import source');
  if (typeof provenance !== 'string' || !provenance.trim() || provenance.length > 2048 || /[\u0000-\u001f]/u.test(provenance)) {
    throw new RangeError('Invalid provenance');
  }
  const origin = provenance.trim();
  if (source === 'url') {
    let url: URL;
    try { url = new URL(origin); } catch { throw new RangeError('Invalid source URL'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new RangeError('Invalid source URL');
  }
  let encoded: string;
  try { encoded = JSON.stringify(raw); } catch { throw new RangeError('Invalid import payload'); }
  if (encoded === undefined || Buffer.byteLength(encoded, 'utf8') > 1024 * 1024) throw new RangeError('Import payload too large');
  let payload: unknown = structuredClone(raw);
  const errors: string[] = [];
  if (typeof raw === 'string') {
    try { payload = JSON.parse(raw) as unknown; }
    catch { errors.push('The input requires manual transcription or structured review.'); }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    errors.push('Recipe fields require review.');
  } else {
    const candidate = payload as Record<string, unknown>;
    if (typeof candidate.title !== 'string' || !candidate.title.trim()) errors.push('A recipe title is required.');
    if (!Array.isArray(candidate.ingredients)) errors.push('Ingredients require review.');
    else for (const line of candidate.ingredients) {
      if (!line || typeof line !== 'object' || Array.isArray(line) ||
          typeof (line as Record<string, unknown>).quantity !== 'string' ||
          !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test((line as Record<string, string>).quantity)) {
        errors.push('An ingredient quantity requires correction.');
      }
    }
  }
  const duplicateKey = createHash('sha256').update(source).update('\0').update(origin.normalize('NFKC').toLowerCase()).digest('hex');
  return { source, provenance: origin, payload, errors, duplicateKey };
}

/** Return IDs with the same normalized title for review, leaving the decision to the user. */
export function findDuplicates(title: string, recipes: { id: string; title: string }[]): string[] {
  const normalized = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
  const key = normalized(title);
  if (!key) return [];
  return recipes.filter(recipe => normalized(recipe.title) === key).map(recipe => recipe.id);
}

/** Build a shareable allowlisted projection without private feedback or history. */
export function exportRecipe(data: RecipeData, format: 'json' | 'markdown'): string {
  if (format !== 'json' && format !== 'markdown') throw new RangeError('Unsupported export format');
  const instructions = (value: RecipeInstructions) => ({ detailed: value.detailed, concise: value.concise });
  const safe = {
    title: data.title, locale: data.locale, source: data.source, basePortions: data.basePortions,
    ...(data.cuisine !== undefined ? {cuisine:data.cuisine} : {}), ...(data.mealTypeIds !== undefined ? {mealTypeIds:[...data.mealTypeIds]} : {}),
    ingredients: data.ingredients.map(line => ({ ingredientId: line.ingredientId, quantity: line.quantity, unit: line.unit, qualityHint: line.qualityHint ?? '', substitutions: [...(line.substitutions ?? [])],
      scaling: line.scaling.mode === 'linear' ? { mode: 'linear' } : { mode: 'nonlinear', note: line.scaling.note, overrideQuantity: line.scaling.overrideQuantity } })),
    instructions: instructions(data.instructions),
    translations: Object.fromEntries(Object.entries(data.translations).map(([locale, value]) => [locale, { title: value.title, instructions: instructions(value.instructions) }])),
    timing: { active: data.timing.active, total: data.timing.total, rest: data.timing.rest, ferment: data.timing.ferment, marinade: data.timing.marinade, defrost: data.timing.defrost },
    equipment: [...data.equipment], yield: data.yield, storage: data.storage, reheat: data.reheat ?? '',
  };
  if (format === 'json') return JSON.stringify(safe, null, 2);
  // Escape imported text so it remains text when the exported document is rendered.
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_{}\[\]#|!]/g, '\\$&');
  const lines = [
    `# ${escape(safe.title)}`, '', `Source: ${escape(safe.source)}`, `Portions: ${escape(safe.basePortions)}`, '',
    ...(safe.cuisine ? [`Cuisine: ${escape(safe.cuisine)}`] : []), ...(safe.mealTypeIds?.length ? [`Meal types: ${safe.mealTypeIds.map(escape).join(', ')}`] : []), '',
    '## Ingredients', ...safe.ingredients.map(line => `- ${escape(line.quantity)} ${escape(line.unit)} — ${escape(line.ingredientId)}${line.qualityHint ? ` (${escape(line.qualityHint)})` : ''}${line.substitutions.length ? `; substitutes: ${line.substitutions.map(escape).join(', ')}` : ''}`), '',
    '## Detailed instructions', escape(safe.instructions.detailed), '', '## Concise instructions', escape(safe.instructions.concise), '',
    '## Timing (minutes)', ...Object.entries(safe.timing).filter(([, value]) => value !== null).map(([key, value]) => `- ${key}: ${value}`), '',
    '## Equipment', ...safe.equipment.map(item => `- ${escape(item)}`), '', `Yield: ${escape(safe.yield)}`, `Storage: ${escape(safe.storage)}`, `Reheating: ${escape(safe.reheat)}`, '',
  ];
  for (const [locale, translation] of Object.entries(safe.translations)) {
    lines.push(`## ${escape(locale)} — ${escape(translation.title)}`, '', escape(translation.instructions.detailed), '', escape(translation.instructions.concise), '');
  }
  return lines.join('\n');
}

export interface IngredientExport {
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
  conversions: Record<string, { value: string; uncertainty: string }>;
}

/** Export a recipe collection with the same per-recipe privacy projection. */
export function exportRecipeCollection(recipes: RecipeData[], format: 'json' | 'markdown'): string {
  if (format === 'json') return JSON.stringify(recipes.map(recipe => JSON.parse(exportRecipe(recipe, 'json'))), null, 2);
  if (format === 'markdown') return recipes.map(recipe => exportRecipe(recipe, 'markdown')).join('\n---\n\n');
  throw new RangeError('Unsupported export format');
}

/** Export only generic catalogue data, excluding internal mapping and household history. */
export function exportIngredients(ingredients: IngredientExport[], format: 'json' | 'markdown'): string {
  const allowedConversionKeys = ['pieceWeightGrams', 'densityGramsPerMl', 'edibleYield', 'cookingYield'];
  const safe = ingredients.map(item => ({
    id: item.id, nameEn: item.nameEn, nameSk: item.nameSk, aliasesEn: [...item.aliasesEn], aliasesSk: [...item.aliasesSk],
    category: item.category, canonicalUnit: item.canonicalUnit, shelfLife: item.shelfLife, seasonality: item.seasonality,
    storage: item.storage, substitutions: [...item.substitutions],
    conversions: Object.fromEntries(allowedConversionKeys.filter(key => item.conversions[key]).map(key => [key, {
      value: item.conversions[key].value, uncertainty: item.conversions[key].uncertainty,
    }])),
  }));
  if (format === 'json') return JSON.stringify(safe, null, 2);
  if (format === 'markdown') {
    // A JSON block keeps nested quantities and uncertainty readable and inert in Markdown.
    return `# Ingredient catalogue\n\n\`\`\`json\n${JSON.stringify(safe, null, 2).replace(/`/g, '\\u0060')}\n\`\`\`\n`;
  }
  throw new RangeError('Unsupported export format');
}
