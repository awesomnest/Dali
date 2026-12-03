<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { authenticatedRead, authenticatedWrite } from '../auth';
import type { Locale } from '../i18n';
import { monetMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => monetMessages[props.locale]);
type Capability = 'catalogue' | 'purchases' | 'prices' | 'offers';
interface Status { state: string; pinnedRevision: string; origin?: string; capabilities: Record<Capability, boolean>; reason?: string }
interface Review { lineId: string; version: number; productId: string | null; variantId: string | null; quantity: string | null; unit: string | null; purchaseDate: string | null; merchantLabel: string | null; reason: string }
interface Ingredient { id: string; nameEn: string; nameSk: string }
interface Location {name: string}
const status = ref<Status>();
const origin = ref(''); const secret = ref(''); const approveLocal = ref(false); const consent = ref(false);
const reviews = ref<Review[]>([]); const ingredients = ref<Ingredient[]>([]); const locations = ref<Location[]>([]);
const selected = ref<Record<string, { ingredientId: string; location: string }>>({});
const loading = ref(false); const busy = ref(false); const failed = ref(false); const notice = ref(''); const testState = ref('');
const capabilities: Capability[] = ['catalogue', 'purchases', 'prices', 'offers'];
async function load() {
  loading.value = true; failed.value = false;
  try {
    status.value = await authenticatedRead<Status>('monet/status'); origin.value = status.value.origin ?? '';
    if (status.value.state !== 'unsupported') {
      const consents = await authenticatedRead<{scope:string;enabled:boolean}[]>('privacy/consents');
      consent.value = consents.find(item => item.scope === 'monet')?.enabled ?? false;
    }
  }
  catch { status.value = undefined; failed.value = true; }
  finally { loading.value = false; }
}
async function loadReview() {
  try {
    const [lines, catalog, storage] = await Promise.all([
      authenticatedRead<Review[]>('monet/review'), authenticatedRead<Ingredient[]>('catalogue/ingredients'), authenticatedRead<Location[]>('inventory/options'),
    ]);
    reviews.value = lines; ingredients.value = catalog; locations.value = storage;
    for (const line of lines) selected.value[line.lineId] ??= {ingredientId: '', location: ''};
  } catch { notice.value = t.value.reviewError; }
}
async function act(action: 'save' | 'test' | 'disconnect' | 'sync') {
  busy.value = true; notice.value = '';
  try {
    let more = false;
    if (action === 'save') await authenticatedWrite('monet/connection', 'PUT', {origin:origin.value,secret:secret.value,approveLocal:approveLocal.value});
    else if (action === 'test') {
      const result = await authenticatedWrite<{state: string}>('monet/test', 'POST', {});
      testState.value = result.state;
    } else if (action === 'sync') { const result = await authenticatedWrite<{hasMore: boolean}>('monet/sync', 'POST', {}); more = result.hasMore === true; }
    else await authenticatedWrite(`monet/${action}`, 'POST', {});
    secret.value = '';
    notice.value = action === 'save' ? t.value.saved : action === 'test' ? (testState.value === 'connected' ? t.value.tested : testState.value === 'revoked' ? t.value.revoked : t.value.testFailed) : action === 'disconnect' ? t.value.disconnectedNotice : more ? t.value.syncMore : t.value.synced;
    await load();
    if (action === 'disconnect') reviews.value = [];
    else if (action === 'sync') await loadReview();
  } catch { secret.value = ''; notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function saveConsent() {
  busy.value = true; notice.value = '';
  try { await authenticatedWrite('privacy/consents/monet', 'PUT', {enabled:consent.value}); notice.value = t.value.consentSaved; }
  catch { notice.value = t.value.actionError; await load(); }
  finally { busy.value = false; }
}
async function confirm(line: Review) {
  const choice = selected.value[line.lineId]; if (!choice) return;
  busy.value = true; notice.value = '';
  try {
    await authenticatedWrite(`monet/review/${encodeURIComponent(line.lineId)}/confirm`, 'POST', {ingredientId: choice.ingredientId,variantId:null,location:choice.location});
    notice.value = t.value.confirmed; await loadReview();
  } catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <section id="monet-panel" class="household-panel" :aria-label="t.title">
    <h2 tabindex="-1">{{ t.title }}</h2>
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <p v-else-if="failed" role="alert">{{ t.error }} <button type="button" @click="load">{{ t.retry }}</button></p>
    <template v-else-if="status">
      <p role="status">{{ status.state === 'connected' ? t.connected : status.state === 'configured' ? t.configured : status.state === 'revoked' ? t.revoked : status.state === 'unavailable' ? t.unavailable : t.disconnected }}</p>
      <p v-if="status.reason">{{ status.reason }}</p>
      <p>{{ t.localData }}</p>
      <ul><li v-for="capability in capabilities" :key="capability">{{ t[capability] }}: {{ status.capabilities[capability] ? t.connected : t.unavailable }}</li></ul>
      <p v-if="capabilities.some(capability => !status?.capabilities[capability])">{{ t.disabled }}</p>
      <form v-if="status.state !== 'unsupported'" @submit.prevent="saveConsent">
        <label><input v-model="consent" type="checkbox"> {{ t.consent }}</label>
        <button type="submit" :disabled="busy">{{ t.saveConsent }}</button>
      </form>
      <form v-if="status.state !== 'unsupported'" @submit.prevent="act('save')">
        <label for="monet-origin">{{ t.origin }}</label><input id="monet-origin" v-model.trim="origin" type="url" required autocomplete="url">
        <label for="monet-secret">{{ t.secret }}</label><input id="monet-secret" v-model="secret" type="password" required autocomplete="off">
        <label><input v-model="approveLocal" type="checkbox"> {{ t.approveLocal }}</label>
        <button type="submit" :disabled="busy">{{ t.save }}</button>
      </form>
      <div v-if="status.state !== 'unsupported' && status.state !== 'disconnected'">
        <button type="button" :disabled="busy" @click="act('test')">{{ t.test }}</button>
        <button type="button" :disabled="busy" @click="act('sync')">{{ t.sync }}</button>
        <button type="button" :disabled="busy" @click="act('disconnect')">{{ t.disconnect }}</button>
        <button type="button" :disabled="busy" @click="loadReview">{{ t.review }}</button>
      </div>
      <p v-if="notice" role="status">{{ notice }}</p>
      <div v-if="reviews.length">
        <h3>{{ t.review }}</h3>
        <article v-for="line in reviews" :key="line.lineId">
          <p>{{ line.productId }} · {{ line.quantity }} {{ line.unit }} · {{ line.merchantLabel }} · {{ line.purchaseDate }}</p><p>{{ line.reason }}</p>
          <form v-if="selected[line.lineId]" @submit.prevent="confirm(line)">
            <label :for="`ingredient-${line.lineId}`">{{ t.ingredient }}</label>
            <select :id="`ingredient-${line.lineId}`" v-model="selected[line.lineId].ingredientId" required><option value="">{{ t.choose }}</option><option v-for="item in ingredients" :key="item.id" :value="item.id">{{ locale === 'sk' ? item.nameSk : item.nameEn }}</option></select>
            <label :for="`location-${line.lineId}`">{{ t.location }}</label>
            <select :id="`location-${line.lineId}`" v-model="selected[line.lineId].location" required><option value="">{{ t.choose }}</option><option v-for="place in locations" :key="place.name" :value="place.name">{{ place.name }}</option></select>
            <button type="submit" :disabled="busy">{{ t.confirm }}</button>
          </form>
        </article>
      </div>
    </template>
  </section>
</template>
