<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import type { Locale } from '../i18n';
import { catalogue, type Ingredient, type Product, type Variant, type Candidate } from './client';
import { catalogueMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => catalogueMessages[props.locale]);
const ingredientName = (item: Ingredient) => props.locale === 'sk' ? item.nameSk : item.nameEn;
const ingredients = ref<Ingredient[]>([]);
const allIngredients = ref<Ingredient[]>([]);
const variantMapping = ref<Record<string, string>>({});
const products = ref<Product[]>([]);
const variants = ref<Variant[]>([]);
const candidates = ref<Candidate[]>([]);
const query = ref('');
const units = ['g', 'kg', 'ml', 'l', 'piece'] as const;
const selected = ref<Ingredient>();
const editing = ref(false);
const id = ref<string>();
const nameEn = ref(''); const nameSk = ref('');
const aliasesEn = ref(''); const aliasesSk = ref('');
const category = ref(''); const unit = ref('g'); const shelfLife = ref('');
const seasonality = ref(''); const storage = ref(''); const substitutions = ref<string[]>([]);
type ConversionKey = 'pieceWeightGrams' | 'densityGramsPerMl' | 'edibleYield' | 'cookingYield';
const conversionKeys: ConversionKey[] = ['pieceWeightGrams', 'densityGramsPerMl', 'edibleYield', 'cookingYield'];
const conversions = ref<Record<ConversionKey, { value: string; uncertainty: string }>>(emptyConversions());
function emptyConversions() { return Object.fromEntries(conversionKeys.map(key => [key, { value: '', uncertainty: '' }])) as Record<ConversionKey, { value: string; uncertainty: string }>; }
const input = ref<HTMLInputElement>();
const mergeTarget = ref(''); const mergeConfirmed = ref(false);
const editingProductId = ref<string>();
const productName = ref(''); const brand = ref(''); const quality = ref(''); const retailers = ref('');
const productId = ref(''); const packageQuantity = ref(''); const packageUnit = ref('g'); const mapping = ref(''); const mappingConfirmed = ref(false);
const candidateDescription = ref(''); const candidateSource = ref<'purchase' | 'import'>('purchase');
const candidateMapping = ref<Record<string, string>>({});
const busy = ref(false); const feedback = ref<'saved' | 'error' | 'invalidJson'>();
const lines = (text: string) => text.split('\n').map(value => value.trim()).filter(Boolean);

async function run(action: () => Promise<void>) {
  busy.value = true; feedback.value = undefined;
  try { await action(); } catch { feedback.value = 'error'; } finally { busy.value = false; }
}
async function load() {
  await run(async () => {
    [ingredients.value, products.value, variants.value, candidates.value] = await Promise.all([
      catalogue.ingredients(), catalogue.products(), catalogue.variants(), catalogue.candidates(),
    ]);
    allIngredients.value = [...ingredients.value];
  });
}
async function search() { await run(async () => { ingredients.value = await catalogue.ingredients(query.value); }); }
async function edit(item?: Ingredient) {
  id.value = item?.id; nameEn.value = item?.nameEn ?? ''; nameSk.value = item?.nameSk ?? '';
  aliasesEn.value = item?.aliasesEn.join('\n') ?? ''; aliasesSk.value = item?.aliasesSk.join('\n') ?? '';
  category.value = item?.category ?? ''; unit.value = item?.canonicalUnit ?? 'g';
  shelfLife.value = item?.shelfLife ?? ''; seasonality.value = item?.seasonality ?? ''; storage.value = item?.storage ?? '';
  substitutions.value = [...(item?.substitutions ?? [])]; conversions.value = emptyConversions();
  for (const key of conversionKeys) {
    const entry = item?.conversions[key];
    if (entry && typeof entry === 'object' && 'value' in entry && 'uncertainty' in entry) {
      conversions.value[key] = { value: String(entry.value), uncertainty: String(entry.uncertainty) };
    }
  }
  editing.value = true; feedback.value = undefined; await nextTick(); input.value?.focus();
}
async function saveIngredient() {
  const parsed = Object.fromEntries(conversionKeys.filter(key => conversions.value[key].value.trim()).map(key => [key, {
    value: conversions.value[key].value.trim().replace(',', '.'), uncertainty: conversions.value[key].uncertainty.trim(),
  }]));
  await run(async () => {
    selected.value = await catalogue.saveIngredient({ nameEn: nameEn.value, nameSk: nameSk.value,
      aliasesEn: lines(aliasesEn.value), aliasesSk: lines(aliasesSk.value), category: category.value,
      canonicalUnit: unit.value, shelfLife: shelfLife.value, seasonality: seasonality.value,
      storage: storage.value, substitutions: substitutions.value, conversions: parsed }, id.value);
    allIngredients.value = await catalogue.ingredients(); ingredients.value = await catalogue.ingredients(query.value); editing.value = false; feedback.value = 'saved';
  });
}
async function merge() {
  if (!selected.value || !mergeConfirmed.value) return;
  await run(async () => { await catalogue.merge(selected.value!.id, mergeTarget.value); selected.value = undefined;
    allIngredients.value = await catalogue.ingredients(); ingredients.value = await catalogue.ingredients(query.value); mergeTarget.value = ''; mergeConfirmed.value = false; feedback.value = 'saved'; });
}
function editProduct(product: Product) {
  editingProductId.value = product.id; productName.value = product.name; brand.value = product.brand;
  quality.value = product.quality; retailers.value = product.retailerAliases.join('\n');
}
async function createProduct() {
  await run(async () => { const product = await catalogue.saveProduct({ name: productName.value, brand: brand.value, quality: quality.value, retailerAliases: lines(retailers.value) }, editingProductId.value);
    products.value = await catalogue.products(); productId.value = product.id; editingProductId.value = undefined; productName.value = ''; brand.value = ''; quality.value = ''; retailers.value = ''; feedback.value = 'saved'; });
}
async function createVariant() {
  await run(async () => { await catalogue.saveVariant({ productId: productId.value, packageQuantity: packageQuantity.value.replace(',', '.'), packageUnit: packageUnit.value,
    ingredientId: mapping.value || null, mappingStatus: mapping.value ? mappingConfirmed.value ? 'confirmed' : 'pending' : 'unmapped', ...(mappingConfirmed.value ? { confirmed: true } : {}) });
    variants.value = await catalogue.variants(); packageQuantity.value = ''; mapping.value = ''; mappingConfirmed.value = false; feedback.value = 'saved'; });
}
async function createCandidate() {
  await run(async () => { await catalogue.saveCandidate({ description: candidateDescription.value, source: candidateSource.value });
    candidates.value = await catalogue.candidates(); candidateDescription.value = ''; feedback.value = 'saved'; });
}
async function confirmCandidate(candidate: Candidate) {
  const ingredientId = candidateMapping.value[candidate.id];
  if (!ingredientId) return;
  await run(async () => { await catalogue.saveCandidate({ ingredientId, status: 'confirmed', confirmed: true }, candidate.id);
    candidates.value = await catalogue.candidates(); feedback.value = 'saved'; });
}
async function confirmVariant(variant: Variant) {
  const ingredientId = variantMapping.value[variant.id];
  if (!ingredientId) return;
  await run(async () => { await catalogue.saveVariant({ ingredientId, mappingStatus: 'confirmed', confirmed: true }, variant.id);
    variants.value = await catalogue.variants(); feedback.value = 'saved'; });
}
function productLabel(id: string) { const product = products.value.find(item => item.id === id); return product ? [product.brand, product.name].filter(Boolean).join(' ') : id; }
function ingredientLabel(id: string | null) { const ingredient = allIngredients.value.find(item => item.id === id); return ingredient ? ingredientName(ingredient) : id ?? t.value.unmapped; }
void load();
</script>

<template>
  <section id="catalogue-panel" class="household-panel catalogue-workspace" aria-labelledby="catalogue-title" :aria-busy="busy">
    <h2 id="catalogue-title" tabindex="-1">{{ t.title }}</h2>
    <p v-if="feedback === 'saved'" role="status">{{ t.saved }}</p>
    <p v-else-if="feedback" class="error" role="alert">{{ t[feedback] }}</p>
    <h3>{{ t.ingredients }}</h3>
    <form class="household-form catalogue-search" role="search" @submit.prevent="search">
      <label>{{ t.search }}<input v-model.trim="query" type="search"></label>
      <div class="household-actions"><button type="submit" :disabled="busy">{{ t.searchButton }}</button><button type="button" :disabled="busy" @click="edit()">{{ t.add }}</button></div>
    </form>
    <p v-if="!ingredients.length">{{ t.noIngredients }}</p>
    <ul v-else class="household-list"><li v-for="item in ingredients" :key="item.id">
      <span>{{ ingredientName(item) }} · {{ item.canonicalUnit }}</span>
      <button type="button" :aria-label="`${t.choose} ${ingredientName(item)}`" @click="selected = item; editing = false">{{ t.choose }}</button>
    </li></ul>
    <form v-if="editing" class="household-form" @submit.prevent="saveIngredient">
      <h3>{{ id ? t.edit : t.add }}</h3>
      <div class="household-fields">
        <label>{{ t.english }}<input ref="input" v-model.trim="nameEn" required maxlength="120"></label>
        <label>{{ t.slovak }}<input v-model.trim="nameSk" required maxlength="120"></label>
        <label>{{ t.aliasesEn }}<textarea v-model="aliasesEn" rows="3" :aria-label="t.aliasesEn" :placeholder="t.oneLine"></textarea></label>
        <label>{{ t.aliasesSk }}<textarea v-model="aliasesSk" rows="3" :aria-label="t.aliasesSk" :placeholder="t.oneLine"></textarea></label>
        <label>{{ t.category }}<input v-model.trim="category" required></label>
        <label>{{ t.unit }}<select v-model="unit" required><option v-for="entry in units" :key="entry" :value="entry">{{ entry }}</option></select></label>
        <label>{{ t.shelfLife }}<input v-model.trim="shelfLife"></label>
        <label>{{ t.seasonality }}<input v-model.trim="seasonality"></label>
        <label>{{ t.storage }}<input v-model.trim="storage"></label>
        <fieldset><legend>{{ t.substitutions }}</legend><label v-for="item in allIngredients.filter(item => item.id !== id)" :key="item.id" class="household-check"><input v-model="substitutions" type="checkbox" :value="item.id">{{ ingredientName(item) }}</label></fieldset>
      </div>
      <fieldset><legend>{{ t.approximate }}</legend><p class="field-help">{{ t.approximateHelp }}</p>
        <div v-for="key in conversionKeys" :key="key" class="household-fields">
          <label>{{ t[key] }}<input v-model.trim="conversions[key].value" inputmode="decimal" pattern="[0-9]+([.,][0-9]+)?"></label>
          <label>{{ t.uncertainty }} · {{ t[key] }}<input v-model.trim="conversions[key].uncertainty"></label>
        </div>
      </fieldset>
      <div class="household-actions"><button type="submit" :disabled="busy">{{ t.save }}</button><button type="button" @click="editing = false">{{ t.cancel }}</button></div>
    </form>
    <div v-if="selected && !editing" class="catalogue-details">
      <h3>{{ ingredientName(selected) }}</h3>
      <p>{{ selected.category }} · {{ selected.canonicalUnit }}</p>
      <p>{{ t.approximate }} · {{ t.approximateHelp }}</p>
      <dl><template v-for="key in conversionKeys" :key="key"><template v-if="selected.conversions[key] && typeof selected.conversions[key] === 'object'"><dt>{{ t[key] }}</dt><dd>{{ (selected.conversions[key] as {value: string}).value }} · {{ t.uncertainty }}: {{ (selected.conversions[key] as {uncertainty: string}).uncertainty }}</dd></template></template></dl>
      <button type="button" @click="edit(selected)">{{ t.edit }}</button>
      <form class="household-form" @submit.prevent="merge">
        <h3>{{ t.merge }}</h3>
        <label>{{ t.mergeTarget }}<select v-model="mergeTarget" required><option value="">{{ t.noSelection }}</option><option v-for="item in allIngredients.filter(item => item.id !== selected?.id)" :key="item.id" :value="item.id">{{ ingredientName(item) }}</option></select></label>
        <label class="household-check"><input v-model="mergeConfirmed" type="checkbox" required>{{ t.mergeConfirm }}</label>
        <button type="submit" :disabled="busy || !mergeConfirmed">{{ t.mergeButton }}</button>
      </form>
    </div>
    <h3>{{ t.products }}</h3>
    <ul class="household-list"><li v-for="product in products" :key="product.id"><span>{{ [product.brand, product.name].filter(Boolean).join(' ') }}</span><button type="button" :aria-label="`${t.edit} ${productLabel(product.id)}`" @click="editProduct(product)">{{ t.edit }}</button></li></ul>
    <form class="household-form" @submit.prevent="createProduct">
      <h3>{{ editingProductId ? t.edit : t.addProduct }}</h3><div class="household-fields">
        <label>{{ t.name }}<input v-model.trim="productName" required></label><label>{{ t.brand }}<input v-model.trim="brand"></label>
        <label>{{ t.quality }}<input v-model.trim="quality"></label><label>{{ t.retailers }}<textarea v-model="retailers" :placeholder="t.oneLine"></textarea></label>
      </div><button type="submit" :disabled="busy">{{ editingProductId ? t.save : t.create }}</button>
    </form>
    <h3>{{ t.variants }}</h3>
    <ul class="household-list"><li v-for="variant in variants" :key="variant.id">
      <span>{{ productLabel(variant.productId) }} · {{ variant.packageQuantity }} {{ variant.packageUnit }} · {{ ingredientLabel(variant.ingredientId) }} · {{ t[variant.mappingStatus] }}</span>
      <form class="catalogue-review" @submit.prevent="confirmVariant(variant)"><label>{{ t.mapping }}<select v-model="variantMapping[variant.id]" required><option value="">{{ t.noSelection }}</option><option v-for="item in allIngredients" :key="item.id" :value="item.id">{{ ingredientName(item) }}</option></select></label><button type="submit" :disabled="busy || !variantMapping[variant.id]">{{ t.confirmMapping }}</button></form>
    </li></ul>
    <form class="household-form" @submit.prevent="createVariant">
      <h3>{{ t.addVariant }}</h3><div class="household-fields">
        <label>{{ t.product }}<select v-model="productId" required><option value="">{{ t.choose }}</option><option v-for="product in products" :key="product.id" :value="product.id">{{ productLabel(product.id) }}</option></select></label>
        <label>{{ t.quantity }}<input v-model.trim="packageQuantity" inputmode="decimal" pattern="[0-9]+([.,][0-9]+)?" required></label>
        <label>{{ t.packageUnit }}<select v-model="packageUnit" required><option v-for="entry in units" :key="entry" :value="entry">{{ entry }}</option></select></label>
        <label>{{ t.mapping }}<select v-model="mapping"><option value="">{{ t.unmapped }}</option><option v-for="item in allIngredients" :key="item.id" :value="item.id">{{ ingredientName(item) }}</option></select></label>
      </div><label v-if="mapping" class="household-check"><input v-model="mappingConfirmed" type="checkbox">{{ t.confirmMapping }}</label>
      <button type="submit" :disabled="busy">{{ t.create }}</button>
    </form>
    <h3>{{ t.review }}</h3>
    <form class="household-form" @submit.prevent="createCandidate">
      <div class="household-fields"><label>{{ t.description }}<input v-model.trim="candidateDescription" required></label>
        <label>{{ t.source }}<select v-model="candidateSource"><option value="purchase">{{ t.purchase }}</option><option value="import">{{ t.imported }}</option></select></label></div>
      <button type="submit" :disabled="busy">{{ t.addCandidate }}</button>
    </form>
    <ul class="household-list"><li v-for="candidate in candidates" :key="candidate.id">
      <div><strong>{{ candidate.description }}</strong><span>{{ candidate.source === 'purchase' ? t.purchase : t.imported }} · {{ candidate.status === 'unmatched' ? t.unmapped : t[candidate.status] }}</span></div>
      <form v-if="candidate.status !== 'confirmed'" class="catalogue-review" @submit.prevent="confirmCandidate(candidate)">
        <label>{{ t.mapping }}<select v-model="candidateMapping[candidate.id]" required><option value="">{{ t.noSelection }}</option><option v-for="item in allIngredients" :key="item.id" :value="item.id">{{ ingredientName(item) }}</option></select></label>
        <button type="submit" :disabled="busy || !candidateMapping[candidate.id]">{{ t.confirmMapping }}</button>
      </form><span v-else>{{ ingredientLabel(candidate.ingredientId) }}</span>
    </li></ul>
  </section>
</template>

<style scoped>
.catalogue-workspace { display: grid; gap: 1rem; }
.catalogue-workspace > h2, .catalogue-workspace > h3, .catalogue-workspace > p { margin: 0; }
.catalogue-workspace > h3, .catalogue-details { border-top: 1px solid var(--divider); padding-top: 1rem; }
.catalogue-search { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; }
.catalogue-search > label { display: grid; gap: .25rem; flex: 1 1 16rem; }
.catalogue-workspace > .household-list { margin: 0; }
.catalogue-review { display: flex; flex-wrap: wrap; gap: .5rem; align-items: end; }
.catalogue-review > label { display: grid; gap: .25rem; }
.catalogue-details dl { display: grid; grid-template-columns: max-content 1fr; gap: .4rem 1rem; }
.catalogue-details dd { margin: 0; overflow-wrap: anywhere; }
</style>
