<script setup lang="ts">
import { computed, ref } from 'vue';
import { RequestError } from '../auth';
import { catalogue, type Ingredient, type Variant, type Product } from '../catalogue/client';
import { settingsApi, type Storage } from '../settings/client';
import { messages, type Locale } from '../i18n';
import { inventory, type Balance, type Batch, type BatchEvent, type Confidence, type Reservation, type StockEvent } from './client';
import { inventoryMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => inventoryMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const ingredients = ref<Ingredient[]>([]); const variants = ref<Variant[]>([]); const products = ref<Product[]>([]);
const locations = ref<Storage[]>([]); const balances = ref<Balance[]>([]); const events = ref<StockEvent[]>([]);
const reservations = ref<Reservation[]>([]); const batches = ref<Batch[]>([]); const batchHistory = ref<BatchEvent[]>([]);
const stockQuery = ref(''); const stockLocation = ref('');
const visibleBalances = computed(() => balances.value.filter(entry => (!stockLocation.value || entry.location === stockLocation.value) && (!stockQuery.value.trim() || [name(entry.ingredientId), ingredients.value.find(item => item.id === entry.ingredientId)?.nameEn, ingredients.value.find(item => item.id === entry.ingredientId)?.nameSk].some(value => value?.toLocaleLowerCase(props.locale).includes(stockQuery.value.trim().toLocaleLowerCase(props.locale))))));
const selectedBatch = ref(''); const busy = ref(false); const feedback = ref<'saved' | 'savedRefreshFailed' | 'error' | 'conflict'>();
const kind = ref('opening'); const ingredientId = ref(''); const variantId = ref(''); const location = ref('');
const unit = ref('g'); const quantity = ref(''); const confidence = ref<Confidence>('exact'); const reason = ref('');
const stockUncertainty = ref('');
const source = ref(''); const compensatesId = ref(''); const destination = ref('');
const batchName = ref(''); const actualYield = ref(''); const batchUnit = ref('g'); const preparedAt = ref('');
const consumeBy = ref(''); const batchSource = ref(''); const uncertainty = ref(''); const batchLocation = ref('');
const batchConfidence = ref<Confidence>('exact'); const batchAction = ref('consume'); const batchFrom = ref('');
const batchTo = ref(''); const batchQuantity = ref(''); const batchReason = ref('');
const eventKinds = ['opening','purchase','harvest','gift','waste','correction','consumption','preservation'] as const;
const actions = ['transfer','consume','discard','reserve','release'] as const;
const units = ['g','kg','ml','l','piece'];
const kinds = computed<Record<string, string>>(() => ({ ...Object.fromEntries(eventKinds.map(kind => [kind, t.value[kind]])), transfer: t.value.transferAction, consume: t.value.consume, discard: t.value.discard, reserve: t.value.reserveAction, release: t.value.releaseAction, create: t.value.createBatch }));
function kindLabel(value: string) { return kinds.value[value] ?? value; }
const chosenIngredient = computed(() => ingredients.value.find(item => item.id === ingredientId.value));
const matchingVariants = computed(() => variants.value.filter(item => item.ingredientId === ingredientId.value && item.mappingStatus === 'confirmed'));
const currentBatch = computed(() => batches.value.find(item => item.id === selectedBatch.value));
let pending: { signature: string; key: string } | undefined;
function keyed(action: string, body: object): object {
  const signature = JSON.stringify({ action, body });
  if (!pending || pending.signature !== signature) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    pending = { signature, key };
  }
  return { ...body, idempotencyKey: pending.key };
}
function decimal(value: string) { return value.trim().replace(',', '.'); }
function name(id: string) { const item = ingredients.value.find(entry => entry.id === id); return item ? (props.locale === 'sk' ? item.nameSk : item.nameEn) : id; }
function productName(id: string) { const variant = variants.value.find(item => item.id === id); const product = products.value.find(item => item.id === variant?.productId); return product ? `${product.brand} ${product.name} · ${variant?.packageQuantity} ${variant?.packageUnit}`.trim() : id; }
function storageDuration(preparedAt: string) {
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(preparedAt)) / 86400000));
  return `${days} ${t.value.days}`;
}
function changeIngredient() { variantId.value = ''; unit.value = chosenIngredient.value?.canonicalUnit ?? 'g'; }
function method(value: string) { return value === 'fridge' ? t.value.methodFridge : value === 'freezer' ? t.value.methodFreezer : value === 'pantry' ? t.value.methodPantry : t.value.methodOther; }
async function load() {
  busy.value = true; feedback.value = undefined;
  try {
    const [stock, history, holds, prepared, settings, ingredientList, variantList, productList] = await Promise.all([
      inventory.balances(), inventory.events(), inventory.reservations(), inventory.batches(), settingsApi.read(), catalogue.ingredients(), catalogue.variants(), catalogue.products(),
    ]);
    balances.value = stock; events.value = history; reservations.value = holds; batches.value = prepared;
    locations.value = settings.household.kitchen.storage; ingredients.value = ingredientList; variants.value = variantList; products.value = productList;
    return true;
  } catch (error) { feedback.value = error instanceof RequestError && error.status === 409 ? 'conflict' : 'error'; return false; }
  finally { busy.value = false; }
}
async function mutate(action: () => Promise<unknown>) {
  busy.value = true; feedback.value = undefined;
  try {
    await action();
    pending = undefined;
    let refreshed = await load();
    if (refreshed && selectedBatch.value) {
      try { batchHistory.value = await inventory.batchHistory(selectedBatch.value); }
      catch { refreshed = false; }
    }
    feedback.value = refreshed ? 'saved' : 'savedRefreshFailed';
  }
  catch (error) { feedback.value = error instanceof RequestError && error.status === 409 ? 'conflict' : 'error'; }
  finally { busy.value = false; }
}
function event() {
  const payload = { kind: kind.value, ingredientId: ingredientId.value, variantId: variantId.value || null, location: location.value,
    unit: unit.value, quantity: decimal(quantity.value), confidence: confidence.value, uncertainty: stockUncertainty.value, reason: reason.value, source: source.value,
    ...(compensatesId.value ? { compensatesId: compensatesId.value } : {}) };
  void mutate(() => inventory.event(keyed('event', payload)));
}
function transfer() {
  const payload = { ingredientId: ingredientId.value, variantId: variantId.value || null, fromLocation: location.value,
    toLocation: destination.value, unit: unit.value, quantity: decimal(quantity.value), reason: reason.value };
  void mutate(() => inventory.transfer(keyed('transfer', payload)));
}
function reserve() {
  const payload = { ingredientId: ingredientId.value, variantId: variantId.value || null, location: location.value,
    unit: unit.value, quantity: decimal(quantity.value), reason: reason.value };
  void mutate(() => inventory.reserve(keyed('reserve', payload)));
}
function release(id: string) { const payload = { reason: reason.value }; void mutate(() => inventory.release(id, keyed(`release:${id}`, payload))); }
function createBatch() {
  const storage = locations.value.find(entry => entry.name === batchLocation.value);
  const payload = { name: batchName.value, actualYield: decimal(actualYield.value), unit: batchUnit.value,
    preparedAt: new Date(preparedAt.value).toISOString(), source: batchSource.value, location: batchLocation.value,
    storageMethod: storage?.type ?? 'other', consumeBy: consumeBy.value ? new Date(consumeBy.value).toISOString() : null,
    confidence: batchConfidence.value, uncertainty: uncertainty.value };
  void mutate(() => inventory.batch(keyed('batch', payload)));
}
function operation() {
  const payload = { kind: batchAction.value, fromLocation: batchFrom.value, quantity: decimal(batchQuantity.value),
    reason: batchReason.value, ...(batchAction.value === 'transfer' ? { toLocation: batchTo.value } : {}) };
  void mutate(() => inventory.operation(selectedBatch.value, keyed(`batch:${selectedBatch.value}`, payload)));
}
async function showHistory(id: string) {
  selectedBatch.value = id; batchHistory.value = []; batchFrom.value = '';
  try { batchHistory.value = await inventory.batchHistory(id); }
  catch { feedback.value = 'error'; }
}
void load();
</script>

<template>
  <section id="inventory-panel" class="household-panel inventory-workspace" aria-labelledby="inventory-title" :aria-busy="busy">
    <h2 id="inventory-title" tabindex="-1">{{ t.title }}</h2>
    <p v-if="busy" role="status">{{ base.loading }}</p>
    <p v-if="feedback === 'saved' || feedback === 'savedRefreshFailed'" role="status">{{ t[feedback] }}</p>
    <p v-else-if="feedback" class="error" role="alert">{{ t[feedback] }}</p>
    <button v-if="feedback === 'error' || feedback === 'conflict' || feedback === 'savedRefreshFailed'" type="button" @click="load">{{ t.retry }}</button>
    <p v-if="!locations.length">{{ t.noStorage }}</p>
    <h3>{{ t.stock }}</h3>
    <div class="inventory-toolbar" role="search"><label>{{ props.locale === 'sk' ? 'Hľadať zásoby' : 'Search stock' }}<input v-model="stockQuery" type="search"></label><label>{{ t.location }}<select v-model="stockLocation"><option value="">{{ props.locale === 'sk' ? 'Všetky miesta' : 'All locations' }}</option><option v-for="item in locations" :key="item.name" :value="item.name">{{ item.name }}</option></select></label></div>
    <p v-if="!visibleBalances.length">{{ t.noStock }}</p>
    <ul class="household-list"><li v-for="entry in visibleBalances" :key="`${entry.ingredientId}:${entry.variantId}:${entry.location}:${entry.unit}`">
      <div><strong>{{ name(entry.ingredientId) }}</strong><span v-if="entry.variantId">{{ productName(entry.variantId) }}</span><span>{{ entry.location }} · {{ entry.quantity }} {{ entry.unit }} · {{ t.reserved }} {{ entry.reserved }} · {{ t.available }} {{ entry.available }}</span><span>{{ t.confidence }}: {{ t[entry.confidence] }}<template v-if="entry.confidence !== 'exact'"> · {{ t.lowConfidence }}</template><template v-if="entry.uncertainty?.length"> · {{ entry.uncertainty.join(', ') }}</template></span></div>
    </li></ul>
    <h3>{{ t.adjustment }}</h3>
    <form class="household-form" @submit.prevent="event">
      <div class="household-fields">
        <label>{{ t.kind }}<select v-model="kind"><option v-for="entry in eventKinds" :key="entry" :value="entry">{{ t[entry] }}</option></select></label>
        <label>{{ t.ingredient }}<select v-model="ingredientId" required @change="changeIngredient"><option value="">{{ t.choose }}</option><option v-for="item in ingredients" :key="item.id" :value="item.id">{{ name(item.id) }}</option></select></label>
        <label>{{ t.product }}<select v-model="variantId"><option value="">{{ t.generic }}</option><option v-for="item in matchingVariants" :key="item.id" :value="item.id">{{ productName(item.id) }}</option></select></label>
        <label>{{ t.location }}<select v-model="location" required><option value="">{{ t.choose }}</option><option v-for="item in locations" :key="item.name" :value="item.name">{{ item.name }}</option></select></label>
        <label>{{ t.quantity }}<input v-model.trim="quantity" inputmode="decimal" pattern="-?[0-9]+([.,][0-9]{1,6})?" required aria-describedby="inventory-quantity-help"></label>
        <label>{{ t.unit }}<select v-model="unit"><option v-for="entry in units" :key="entry" :value="entry">{{ entry }}</option></select></label>
        <label>{{ t.confidence }}<select v-model="confidence"><option v-for="entry in ['exact','estimated','unknown'] as const" :key="entry" :value="entry">{{ t[entry] }}</option></select></label>
        <label>{{ t.uncertainty }}<input v-model.trim="stockUncertainty" :required="confidence === 'estimated'" maxlength="500"></label>
        <label>{{ t.reason }}<input v-model.trim="reason" required maxlength="500"></label>
        <label>{{ t.source }}<input v-model.trim="source" required maxlength="500"></label>
        <label v-if="kind === 'correction'">{{ t.id }}<select v-model="compensatesId"><option value="">{{ t.none }}</option><option v-for="entry in events" :key="entry.id" :value="entry.id">{{ entry.createdAt }} · {{ entry.kind }} · {{ entry.quantity }} {{ entry.unit }}</option></select></label>
      </div>
      <p id="inventory-quantity-help">{{ t.quantityHelp }}</p>
      <div class="household-actions"><button type="submit" :disabled="busy || !locations.length">{{ t.save }}</button><button type="button" :disabled="busy || !ingredientId || !location || !quantity || !reason" @click="reserve">{{ t.reserve }}</button></div>
      <div class="household-fields"><label>{{ t.to }}<select v-model="destination"><option value="">{{ t.choose }}</option><option v-for="item in locations.filter(item => item.name !== location)" :key="item.name" :value="item.name">{{ item.name }}</option></select></label></div>
      <button type="button" :disabled="busy || !ingredientId || !location || !destination || !quantity || !reason" @click="transfer">{{ t.transfer }}</button>
    </form>
    <h3>{{ t.reservations }}</h3><p v-if="!reservations.length">{{ t.noReservations }}</p>
    <ul class="household-list"><li v-for="entry in reservations" :key="entry.id"><span>{{ name(entry.ingredientId) }} · {{ entry.location }} · {{ entry.quantity }} {{ entry.unit }} · {{ entry.status === 'active' ? t.reserveAction : entry.status }}</span><button type="button" :disabled="busy || !reason" @click="release(entry.id)">{{ t.release }}</button></li></ul>
    <h3>{{ t.history }}</h3><p v-if="!events.length">{{ t.noEvents }}</p>
    <ul class="household-list"><li v-for="entry in events" :key="entry.id"><div><strong>{{ kindLabel(entry.kind) }} · {{ name(entry.ingredientId) }}</strong><span>{{ entry.quantity }} {{ entry.unit }} · {{ entry.location }} · {{ entry.createdAt }}</span><span>{{ entry.reason }} · {{ entry.source }} · {{ t.confidence }}: {{ t[entry.confidence] }} {{ entry.uncertainty }} <template v-if="entry.compensatesId">· {{ t.id }} {{ entry.compensatesId }}</template></span></div></li></ul>
    <h3>{{ t.batch }}</h3><p>{{ t.guidance }}</p><p>{{ t.useBy }}</p>
    <p v-if="!batches.length">{{ t.noBatches }}</p>
    <ul class="household-list"><li v-for="entry in batches" :key="entry.id"><div><strong>{{ entry.name }}</strong><span>{{ t.preparedAt }}: {{ entry.preparedAt }} · {{ t.actualYield }}: {{ entry.actualYield }} {{ entry.unit }}</span><span>{{ t.safety }}: {{ entry.safety === 'within-window' ? t.withinWindow : t[entry.safety] }} · {{ t.confidence }}: {{ t[entry.confidence] }} {{ entry.uncertainty }}</span><span>{{ t.result }}: {{ entry.status === 'consumed' ? t.batchConsumed : entry.status === 'discarded' ? t.batchDiscarded : t.batchAvailable }} · {{ t.storageDuration }}: {{ storageDuration(entry.preparedAt) }} <template v-if="entry.consumeBy">· {{ t.consumeBy }}: {{ entry.consumeBy }}</template></span><span v-for="item in entry.locations" :key="item.location">{{ item.location }} · {{ method(item.storageMethod) }} · {{ item.quantity }} {{ entry.unit }} · {{ t.reserved }} {{ item.reserved }} · {{ t.available }} {{ item.available }}</span></div><button type="button" @click="showHistory(entry.id)">{{ t.viewHistory }}</button></li></ul>
    <form class="household-form" @submit.prevent="createBatch">
      <h4>{{ t.createBatch }}</h4><div class="household-fields">
        <label>{{ t.batchName }}<input v-model.trim="batchName" required></label><label>{{ t.actualYield }}<input v-model.trim="actualYield" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,6})?" required></label>
        <label>{{ t.unit }}<select v-model="batchUnit"><option v-for="entry in units" :key="entry">{{ entry }}</option></select></label>
        <label>{{ t.preparedAt }}<input v-model="preparedAt" type="datetime-local" required></label><label>{{ t.consumeBy }}<input v-model="consumeBy" type="datetime-local"></label>
        <label>{{ t.source }}<input v-model.trim="batchSource" required></label><label>{{ t.location }}<select v-model="batchLocation" required><option value="">{{ t.choose }}</option><option v-for="item in locations" :key="item.name" :value="item.name">{{ item.name }} · {{ method(item.type) }}</option></select></label>
        <label>{{ t.confidence }}<select v-model="batchConfidence"><option v-for="entry in ['exact','estimated','unknown'] as const" :key="entry" :value="entry">{{ t[entry] }}</option></select></label><label>{{ t.uncertainty }}<input v-model.trim="uncertainty"></label>
      </div><button type="submit" :disabled="busy || !locations.length">{{ t.createBatch }}</button>
    </form>
    <template v-if="currentBatch"><h4>{{ t.batchHistory }} · {{ currentBatch.name }}</h4>
      <ul class="household-list"><li v-for="entry in batchHistory" :key="entry.id">{{ entry.occurredAt }} · {{ kindLabel(entry.kind) }} · {{ entry.quantity }} {{ currentBatch.unit }} · {{ entry.location }} · {{ method(entry.storageMethod) }} · {{ entry.reason }}</li></ul>
      <form class="household-form" @submit.prevent="operation"><h4>{{ t.operations }}</h4><div class="household-fields">
        <label>{{ t.action }}<select v-model="batchAction"><option v-for="entry in actions" :key="entry" :value="entry">{{ kinds[entry] }}</option></select></label>
        <label>{{ t.from }}<select v-model="batchFrom" required><option value="">{{ t.choose }}</option><option v-for="item in currentBatch.locations" :key="item.location" :value="item.location">{{ item.location }}</option></select></label>
        <label v-if="batchAction === 'transfer'">{{ t.destination }}<select v-model="batchTo" required><option value="">{{ t.choose }}</option><option v-for="item in locations.filter(item => item.name !== batchFrom)" :key="item.name" :value="item.name">{{ item.name }}</option></select></label>
        <label>{{ t.quantity }}<input v-model.trim="batchQuantity" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,6})?" required></label><label>{{ t.reason }}<input v-model.trim="batchReason" required></label>
      </div><button type="submit" :disabled="busy">{{ t.save }}</button></form>
    </template>
  </section>
</template>

<style scoped>
.inventory-workspace { display: grid; gap: 1rem; }
.inventory-workspace > h2, .inventory-workspace > h3, .inventory-workspace > p { margin: 0; }
.inventory-workspace > h3 { border-top: 1px solid var(--divider); padding-top: 1rem; }
.inventory-toolbar { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; }
.inventory-toolbar label { display: grid; gap: .25rem; flex: 1 1 14rem; }
.inventory-workspace > .household-list { margin: 0; }
</style>
