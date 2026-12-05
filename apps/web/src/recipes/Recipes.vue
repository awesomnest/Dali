<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RequestError } from '../auth';
import { catalogue, type Ingredient } from '../catalogue/client';
import type { Locale } from '../i18n';
import { plans, type MealType } from '../plans/client';
import { recipes, type ImportReview, type Line, type Recipe, type RecipeData, type View } from './client';
import { recipeMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => recipeMessages[props.locale]);
const mealTypes = ref<MealType[]>([]);
const entries = ref<Recipe[]>([]); const ingredients = ref<Ingredient[]>([]); const imports = ref<ImportReview[]>([]);
const recipeQuery = ref('');
const filteredEntries = computed(() => {
  const query = recipeQuery.value.trim().toLocaleLowerCase(props.locale);
  return entries.value.filter(item => !query || [item.data.title, item.data.translations?.[props.locale]?.title, item.data.cuisine].some(value => value?.toLocaleLowerCase(props.locale).includes(query)));
});
const selected = ref<Recipe>(); const scaled = ref<RecipeData>(); const editing = ref(false); const review = ref<ImportReview>();
const busy = ref(false); const feedback = ref<'saved' | 'defaultSaved' | 'error' | 'versionConflict' | 'fileTooLarge'>();
const defaultView = ref<View>('detailed'); const view = ref<View>('detailed'); const portions = ref('');
const importSource = ref<ImportReview['source']>('url'); const provenance = ref(''); const raw = ref('');
const file = ref<File>(); const historyVersion = ref(1); const historical = ref(false); const titleInput = ref<HTMLInputElement>();
const timings = ['active', 'total', 'rest', 'ferment', 'marinade', 'defrost'] as const;
const blank = (): RecipeData => ({ title: '', locale: props.locale, source: '', basePortions: '1', ingredients: [], instructions: { detailed: '', concise: '' }, translations: {}, timing: { active: null, total: null, rest: null, ferment: null, marinade: null, defrost: null }, equipment: [], yield: '', storage: '', reheat: '' });
const draft = ref<RecipeData>(blank());
const equipment = ref('');
const translationEn = ref({ title: '', instructions: { detailed: '', concise: '' } });
const translationSk = ref({ title: '', instructions: { detailed: '', concise: '' } });
const detail = computed(() => scaled.value ?? selected.value?.data);
const localized = computed(() => detail.value?.translations?.[props.locale] ?? detail.value);
const units = ['g', 'kg', 'ml', 'l', 'piece'];
function ingredientName(id: string) { const item = ingredients.value.find(entry => entry.id === id); return item ? (props.locale === 'sk' ? item.nameSk : item.nameEn) : id; }
function lines(value: string) { return value.split('\n').map(item => item.trim()).filter(Boolean); }
function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
async function run(action: () => Promise<void>) {
  busy.value = true; feedback.value = undefined;
  try { await action(); } catch (error) { feedback.value = error instanceof RequestError && error.status === 409 ? 'versionConflict' : 'error'; }
  finally { busy.value = false; }
}
async function load() {
  await run(async () => { const [list, catalogueItems, pending, pref, types] = await Promise.all([recipes.list(), catalogue.ingredients(), recipes.imports(), recipes.preference(), plans.mealTypes()]); mealTypes.value = types.types; entries.value = list; ingredients.value = catalogueItems; imports.value = pending; defaultView.value = pref.view; view.value = pref.view; });
}
function startEdit(item?: Recipe, imported?: ImportReview) {
  selected.value = item; review.value = imported; scaled.value = undefined; draft.value = item ? clone(item.data) : blank();
  if (imported) {
    draft.value.source = imported.provenance;
    if (imported.payload && typeof imported.payload === 'object' && !Array.isArray(imported.payload)) {
      const metadata = imported.payload as Record<string, unknown>;
      if (typeof metadata.cuisine === 'string') draft.value.cuisine = metadata.cuisine.slice(0,120);
      if (Array.isArray(metadata.mealTypeIds)) draft.value.mealTypeIds = [...new Set(metadata.mealTypeIds.filter((id): id is string => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)))].slice(0,100);
    }
  }
  draft.value.cuisine ??= ''; draft.value.mealTypeIds ??= [];
  draft.value.ingredients.forEach(line => { line.substitutions ??= []; line.qualityHint ??= ''; });
  equipment.value = draft.value.equipment.join('\n');
  translationEn.value = clone(draft.value.translations.en ?? { title: '', instructions: { detailed: '', concise: '' } });
  translationSk.value = clone(draft.value.translations.sk ?? { title: '', instructions: { detailed: '', concise: '' } });
  editing.value = true; void nextTick(() => titleInput.value?.focus());
}
function addLine() { draft.value.ingredients.push({ ingredientId: '', quantity: '1', unit: 'g', scaling: { mode: 'linear' }, qualityHint: '', substitutions: [] }); }
function changeIngredient(line: Line) { line.unit = ingredients.value.find(item => item.id === line.ingredientId)?.canonicalUnit ?? 'g'; }
function setScaling(line: Line, nonlinear: boolean) { line.scaling = nonlinear ? { mode: 'nonlinear', note: '', overrideQuantity: '' } : { mode: 'linear' }; }
async function save() {
  await run(async () => {
    const data = clone(draft.value); data.equipment = lines(equipment.value);
    for (const key of timings) { if (typeof data.timing[key] !== 'number') data.timing[key] = null; }
    data.basePortions = data.basePortions.replace(',', '.'); data.ingredients.forEach(line => { line.quantity = line.quantity.replace(',', '.'); if (line.scaling.overrideQuantity) line.scaling.overrideQuantity = line.scaling.overrideQuantity.replace(',', '.'); });
    data.translations = {};
    if (translationEn.value.title || translationEn.value.instructions.detailed || translationEn.value.instructions.concise) data.translations.en = clone(translationEn.value);
    if (translationSk.value.title || translationSk.value.instructions.detailed || translationSk.value.instructions.concise) data.translations.sk = clone(translationSk.value);
    selected.value = review.value ? await recipes.acceptImport(review.value.id, data) : selected.value ? await recipes.edit(selected.value.id, selected.value.version, data) : await recipes.create(data);
    entries.value = await recipes.list(); imports.value = await recipes.imports(); editing.value = false; review.value = undefined; feedback.value = 'saved';
  });
}
async function setState(state: Recipe['state']) { if (!selected.value) return; await run(async () => { selected.value = await recipes.state(selected.value!.id, state); entries.value = await recipes.list(); feedback.value = 'saved'; }); }
async function setFlags(flags: {favourite?: boolean; needsImprovement?: boolean}) { if (!selected.value) return; await run(async () => { selected.value = await recipes.flags(selected.value!.id, flags); entries.value = await recipes.list(); feedback.value = 'saved'; }); }
async function setDefault() { await run(async () => { await recipes.savePreference(view.value); defaultView.value = view.value; feedback.value = 'defaultSaved'; }); }
async function scale() { if (!selected.value) return; await run(async () => { scaled.value = await recipes.scale(selected.value!.id, portions.value.replace(',', '.')); }); }
function select(item: Recipe) { historical.value = false; historyVersion.value = item.version; selected.value = item; scaled.value = undefined; editing.value = false; review.value = undefined; view.value = defaultView.value; portions.value = item.data.basePortions; }
async function loadVersion() { if (!selected.value) return; await run(async () => { selected.value = await recipes.version(selected.value!.id, historyVersion.value); historical.value = true; scaled.value = undefined; }); }
async function exportRecipe(format: 'json' | 'markdown') { if (!selected.value) return; await run(async () => { const result = await recipes.export(selected.value!.id, format); const url = URL.createObjectURL(new Blob([result.content], { type: format === 'json' ? 'application/json' : 'text/markdown' })); const link = document.createElement('a'); link.href = url; link.download = `recipe.${format === 'json' ? 'json' : 'md'}`; link.click(); URL.revokeObjectURL(url); }); }
async function exportCollection(format: 'json' | 'markdown', ingredientList: boolean) { await run(async () => { const result = await recipes.exportCollection(format, ingredientList); const url = URL.createObjectURL(new Blob([result.content], { type: format === 'json' ? 'application/json' : 'text/markdown' })); const link = document.createElement('a'); link.href = url; link.download = `${ingredientList ? 'ingredients' : 'recipes'}.${format === 'json' ? 'json' : 'md'}`; link.click(); URL.revokeObjectURL(url); }); }
function fileData(input: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error('Read failed')); reader.onload = () => resolve(String(reader.result).split(',')[1] ?? ''); reader.readAsDataURL(input); }); }
function uploadedPayload(value: unknown): value is {fileName: string; mimeType: string; encoding: string; content: string} {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.fileName === 'string' && typeof item.mimeType === 'string' && item.encoding === 'base64' && typeof item.content === 'string';
}
function downloadSource(value: unknown) {
  if (!uploadedPayload(value)) return;
  const bytes = Uint8Array.from(atob(value.content), char => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const link = document.createElement('a'); link.href = url; link.download = value.fileName; link.click(); URL.revokeObjectURL(url);
}
function selectFile(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0]; }
async function submitImport() {
  await run(async () => {
    if (file.value && file.value.size > 700_000) { feedback.value = 'fileTooLarge'; return; }
    const content = file.value ? { fileName: file.value.name, mimeType: file.value.type, encoding: 'base64', content: await fileData(file.value) } : raw.value;
    await recipes.submitImport({ source: importSource.value, provenance: provenance.value, raw: content });
    imports.value = await recipes.imports(); raw.value = ''; provenance.value = ''; file.value = undefined; feedback.value = 'saved';
  });
}
void load();
</script>

<template>
  <section id="recipes-panel" class="household-panel food-workspace" aria-labelledby="recipes-title" :aria-busy="busy">
    <h2 id="recipes-title">{{ t.title }}</h2>
    <p v-if="busy" role="status">{{ t.loading }}</p>
    <p v-if="feedback === 'saved' || feedback === 'defaultSaved'" role="status">{{ t[feedback] }}</p>
    <p v-else-if="feedback" class="error" role="alert">{{ t[feedback] }}</p>
    <div class="recipe-toolbar"><label>{{ props.locale === 'sk' ? 'Hľadať recepty' : 'Search recipes' }}<input v-model="recipeQuery" type="search"></label><button class="household-primary" type="button" :disabled="busy" @click="startEdit()">{{ t.create }}</button><div class="household-actions"><button type="button" @click="exportCollection('json', false)">{{ t.exportRecipes }} · JSON</button><button type="button" @click="exportCollection('markdown', false)">{{ t.exportRecipes }} · Markdown</button><button type="button" @click="exportCollection('json', true)">{{ t.exportIngredients }} · JSON</button><button type="button" @click="exportCollection('markdown', true)">{{ t.exportIngredients }} · Markdown</button></div>
    </div><p v-if="!filteredEntries.length">{{ t.empty }}</p>
    <ul class="household-list"><li v-for="item in filteredEntries" :key="item.id"><div><strong>{{ item.data.title }}</strong><span>{{ t[item.state] }} · {{ t.version }} {{ item.version }}</span></div><button type="button" :aria-label="`${t.details} ${item.data.title}`" @click="select(item)">{{ t.details }}</button></li></ul>
    <form v-if="editing" class="household-form" @submit.prevent="save">
      <h3>{{ selected ? t.edit : t.create }}</h3><p v-if="review">{{ t.importReviewHelp }}</p>
      <label>{{ t.name }}<input ref="titleInput" v-model.trim="draft.title" required maxlength="200"></label>
      <label>{{ t.cuisine }}<input v-model.trim="draft.cuisine" maxlength="120"></label>
      <fieldset><legend>{{ t.mealTypes }}</legend><label v-for="type in mealTypes" :key="type.id"><input v-model="draft.mealTypeIds" type="checkbox" :value="type.id"> {{ type.name }}</label><label v-for="id in (draft.mealTypeIds ?? []).filter(id => !mealTypes.some(type => type.id === id))" :key="id"><input v-model="draft.mealTypeIds" type="checkbox" :value="id"> {{ t.unavailableType }}: {{ id }}</label></fieldset>
      <div class="household-fields"><label>{{ t.originalLanguage }}<select v-model="draft.locale"><option value="en">English</option><option value="sk">Slovenčina</option></select></label><label>{{ t.source }}<input v-model.trim="draft.source"></label><label>{{ t.portions }}<input v-model.trim="draft.basePortions" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,6})?" required></label></div>
      <fieldset><legend>{{ t.ingredients }}</legend><div v-for="(line,index) in draft.ingredients" :key="index" class="household-fields">
        <label>{{ t.ingredient }}<select v-model="line.ingredientId" required @change="changeIngredient(line)"><option value="">{{ t.noIngredient }}</option><option v-for="item in ingredients" :key="item.id" :value="item.id">{{ ingredientName(item.id) }}</option></select></label>
        <label>{{ t.qualityHint }}<input v-model.trim="line.qualityHint"></label><fieldset><legend>{{ t.substitutions }}</legend><label v-for="item in ingredients.filter(entry => entry.id !== line.ingredientId)" :key="item.id" class="household-check"><input v-model="line.substitutions" type="checkbox" :value="item.id">{{ ingredientName(item.id) }}</label></fieldset><label>{{ t.quantity }}<input v-model.trim="line.quantity" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,6})?" required></label><label>{{ t.unit }}<select v-model="line.unit"><option v-for="unit in units" :key="unit">{{ unit }}</option></select></label>
        <label class="household-check"><input type="checkbox" :checked="line.scaling.mode === 'nonlinear'" @change="setScaling(line, ($event.target as HTMLInputElement).checked)">{{ t.nonlinear }}</label>
        <template v-if="line.scaling.mode === 'nonlinear'"><label>{{ t.nonlinearNote }}<input v-model.trim="line.scaling.note" required></label><label>{{ t.override }}<input v-model.trim="line.scaling.overrideQuantity" required inputmode="decimal"></label></template><button type="button" @click="draft.ingredients.splice(index, 1)">{{ t.remove }}</button>
      </div><button type="button" @click="addLine">{{ t.addIngredient }}</button></fieldset>
      <p>{{ t.requiredSafety }}</p><label>{{ t.detailedInstructions }}<textarea v-model="draft.instructions.detailed" rows="6" required></textarea></label><label>{{ t.conciseInstructions }}<textarea v-model="draft.instructions.concise" rows="4" required></textarea></label>
      <fieldset><legend>{{ t.timing }}</legend><div class="household-fields"><label v-for="key in timings" :key="key">{{ t[key] }}<input v-model.number="draft.timing[key]" type="number" min="0" max="100000"></label></div></fieldset>
      <label>{{ t.equipment }}<textarea v-model="equipment" :placeholder="t.linesHelp"></textarea></label><label>{{ t.yield }}<input v-model="draft.yield"></label><label>{{ t.storage }}<textarea v-model="draft.storage"></textarea></label><label>{{ t.reheat }}<textarea v-model="draft.reheat"></textarea></label>
      <details><summary>{{ t.translations }}</summary><label>{{ t.englishTitle }}<input v-model="translationEn.title"></label><label>{{ t.englishDetailed }}<textarea v-model="translationEn.instructions.detailed"></textarea></label><label>{{ t.englishConcise }}<textarea v-model="translationEn.instructions.concise"></textarea></label><label>{{ t.slovakTitle }}<input v-model="translationSk.title"></label><label>{{ t.slovakDetailed }}<textarea v-model="translationSk.instructions.detailed"></textarea></label><label>{{ t.slovakConcise }}<textarea v-model="translationSk.instructions.concise"></textarea></label></details>
      <div class="household-actions"><button type="submit" :disabled="busy">{{ review ? t.acceptImport : t.save }}</button><button type="button" @click="editing = false; review = undefined">{{ t.cancel }}</button></div>
    </form>
    <section class="recipe-detail" v-if="selected && !editing" aria-labelledby="recipe-detail-title"><h3 id="recipe-detail-title">{{ localized?.title }}</h3><p>{{ t.state }}: {{ t[selected.state] }} · {{ t.version }} {{ selected.version }}</p><p>{{ selected.data.source }}</p><p v-if="selected.tested">{{ t.tested }}</p><label class="household-check"><input type="checkbox" :disabled="historical || busy" :checked="selected.favourite" @change="setFlags({favourite: ($event.target as HTMLInputElement).checked})">{{ t.favourite }}</label><label class="household-check"><input type="checkbox" :disabled="historical || busy" :checked="selected.needsImprovement" @change="setFlags({needsImprovement: ($event.target as HTMLInputElement).checked})">{{ t.needsImprovement }}</label>
      <div class="household-actions"><button type="button" :disabled="historical" @click="startEdit(selected)">{{ t.edit }}</button><button v-if="!historical && selected.state !== 'accepted'" type="button" @click="setState('accepted')">{{ t.accept }}</button><button v-if="!historical && selected.state !== 'archived'" type="button" @click="setState('archived')">{{ t.archive }}</button><button v-if="!historical && selected.state !== 'rejected'" type="button" @click="setState('rejected')">{{ t.reject }}</button><button v-if="!historical && selected.state !== 'draft'" type="button" @click="setState('draft')">{{ t.restore }}</button></div>
      <form class="household-form" @submit.prevent="loadVersion"><label>{{ t.version }}<input v-model.number="historyVersion" type="number" min="1" required></label><button type="submit">{{ t.loadVersion }}</button></form><div class="household-actions"><button type="button" :disabled="historical" @click="exportRecipe('json')">{{ t.exportJson }}</button><button type="button" :disabled="historical" @click="exportRecipe('markdown')">{{ t.exportMarkdown }}</button></div><form class="household-form" @submit.prevent="scale"><label>{{ t.scale }}<input v-model.trim="portions" pattern="[0-9]+([.,][0-9]{1,6})?" required inputmode="decimal"></label><button type="submit" :disabled="historical">{{ t.scaleButton }}</button></form>
      <ul><li v-for="(line,index) in detail?.ingredients" :key="index">{{ ingredientName(line.ingredientId) }} · {{ line.quantity }} {{ line.unit }}</li></ul>
      <label>{{ t.view }}<select v-model="view"><option value="detailed">{{ t.detailed }}</option><option value="concise">{{ t.concise }}</option></select></label><button type="button" @click="setDefault">{{ t.saveDefault }}</button>
      <p class="recipe-instructions">{{ localized?.instructions[view] }}</p><p>{{ detail?.storage }}</p><p>{{ detail?.reheat }}</p>
    </section>
    <section aria-labelledby="recipe-import-title"><h3 id="recipe-import-title">{{ t.importTitle }}</h3><p>{{ t.importHelp }}</p><form class="household-form" @submit.prevent="submitImport"><label>{{ t.importSource }}<select v-model="importSource"><option value="url">{{ t.url }}</option><option value="photo">{{ t.photo }}</option><option value="document">{{ t.document }}</option></select></label><label>{{ t.provenance }}<input v-model.trim="provenance" required></label><label v-if="importSource !== 'url'">{{ t.chooseFile }}<input type="file" @change="selectFile"></label><label>{{ t.raw }}<textarea v-model="raw"></textarea></label><button type="submit" :disabled="busy">{{ t.submitImport }}</button></form>
      <h4>{{ t.imports }}</h4><p v-if="!imports.length">{{ t.noImports }}</p><ul class="household-list"><li v-for="item in imports" :key="item.id"><div><strong>{{ item.provenance }}</strong><p>{{ item.status }}</p><template v-if="uploadedPayload(item.payload)"><span>{{ item.payload.fileName }}</span><button type="button" @click="downloadSource(item.payload)">{{ t.downloadSource }}</button></template><pre v-else>{{ typeof item.payload === 'string' ? item.payload : JSON.stringify(item.payload, null, 2) }}</pre><p v-if="item.duplicates?.length">{{ t.duplicates }}: {{ item.duplicates.map(id => entries.find(recipe => recipe.id === id)?.data.title ?? id).join(', ') }}</p><p v-if="item.errors?.length">{{ item.errors.join(', ') }}</p></div><button v-if="item.status === 'pending'" type="button" @click="startEdit(undefined, item)">{{ t.review }}</button></li></ul>
    </section>
  </section>
</template>

<style scoped>
.food-workspace { display: grid; gap: 1rem; }
.food-workspace > h2 { margin: 0; }
.recipe-toolbar { display: flex; flex-wrap: wrap; align-items: end; gap: .75rem; }
.recipe-toolbar > label { display: grid; gap: .25rem; flex: 1 1 16rem; }
.recipe-toolbar .household-actions { flex-basis: 100%; }
.food-workspace > .household-list { margin: 0; }
.food-workspace > .household-form, .recipe-detail, .food-workspace > section { border-top: 1px solid var(--divider); padding-top: 1rem; }
.recipe-detail > .household-form { display: flex; flex-wrap: wrap; align-items: end; gap: .75rem; }
.recipe-detail > .household-form label { display: grid; gap: .25rem; }
.recipe-instructions { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
