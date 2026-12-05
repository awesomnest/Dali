<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { authenticatedRead, authenticatedWrite } from '../auth';
import type { Locale } from '../i18n';
import { monetMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => monetMessages[props.locale]);
type Capability = 'catalogue' | 'purchases' | 'prices' | 'offers';
interface Status { state: string; pinnedRevision: string; origin?: string; capabilities: Record<Capability, boolean>; reason?: string }
interface Review { recoveryPending?: boolean; suggestedIngredientId?: string | null; lineId: string; version: number; productId: string | null; variantId: string | null; quantity: string | null; unit: string | null; purchaseDate: string | null; merchantLabel: string | null; reason: string }
interface CatalogueReview {recoveryPending?:boolean;productId:string; data:{name:string;brand:string|null;category:{nameEn:string;nameSk:string}|null};ingredientId:string|null;variantId:string|null}
interface Candidate {id:string;ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;reason:string;createdAt:string}
interface Ingredient { id: string; nameEn: string; nameSk: string }
interface Location {name: string}
const status = ref<Status>();
const origin = ref(''); const secret = ref(''); const approveLocal = ref(false); const consent = ref(false);
const catalogueReviews = ref<CatalogueReview[]>([]); const catalogueSelected = ref<Record<string,string>>({});
const reviews = ref<Review[]>([]); const ingredients = ref<Ingredient[]>([]); const locations = ref<Location[]>([]);
const selected = ref<Record<string, { ingredientId: string; location: string }>>({});
const candidates = ref<Record<string,Candidate[]>>({}); const selectedCandidate = ref<Record<string,string>>({});
const schedule = ref({enabled:false, intervalMinutes:60}); const scheduleLoaded = ref(false); const confirmBootstrap = ref(false);
const loading = ref(false); const busy = ref(false); const failed = ref(false); const notice = ref(''); const testState = ref('');
const capabilities: Capability[] = ['catalogue', 'purchases', 'prices', 'offers'];
async function load() {
  loading.value = true; failed.value = false;
  try {
    status.value = await authenticatedRead<Status>('monet/status'); origin.value = status.value.origin ?? '';
    if (status.value.state !== 'unsupported') {
      const consents = await authenticatedRead<{scope:string;enabled:boolean}[]>('privacy/consents');
      consent.value = consents.find(item => item.scope === 'monet')?.enabled ?? false;
      try { schedule.value = await authenticatedRead<{enabled:boolean;intervalMinutes:number}>('monet/schedule'); scheduleLoaded.value = true; }
      catch { scheduleLoaded.value = false; }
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
    for (const line of lines) selected.value[line.lineId] ??= {ingredientId: line.suggestedIngredientId ?? '', location: ''};
  } catch { notice.value = t.value.reviewError; }
}
async function loadCatalogueReview() {
  try {
    const [items, catalog] = await Promise.all([authenticatedRead<CatalogueReview[]>('monet/catalogue/review'), authenticatedRead<Ingredient[]>('catalogue/ingredients')]);
    catalogueReviews.value = items; ingredients.value = catalog;
    for (const item of items) catalogueSelected.value[item.productId] ??= item.ingredientId ?? '';
  } catch { notice.value = t.value.reviewError; }
}
async function syncCatalogue() {
  busy.value = true; notice.value = '';
  try {
    let more = true; let pages = 0;
    while (more && pages < 100) { const result = await authenticatedWrite<{hasMore:boolean}>('monet/catalogue/sync', 'POST', {}); more = result.hasMore; pages++; }
    notice.value = more ? t.value.syncIncomplete : t.value.synced;
    await loadCatalogueReview();
  } catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function confirmCatalogue(item: CatalogueReview) {
  const ingredientId = catalogueSelected.value[item.productId]; if (!ingredientId) return;
  busy.value = true; notice.value = '';
  try {
    await authenticatedWrite(`monet/catalogue/${encodeURIComponent(item.productId)}/confirm`, 'POST', {ingredientId,variantId:null,confirmed:true});
    notice.value = t.value.catalogueConfirmed; await loadCatalogueReview();
  } catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function act(action: 'save' | 'test' | 'disconnect' | 'sync') {
  busy.value = true; notice.value = '';
  try {
    let more = false;
    if (action === 'save') await authenticatedWrite('monet/connection', 'PUT', {origin:origin.value,secret:secret.value,approveLocal:approveLocal.value});
    else if (action === 'test') {
      const result = await authenticatedWrite<{state: string}>('monet/test', 'POST', {});
      testState.value = result.state;
    } else if (action === 'sync') {
      let pages = 0; more = true;
      while (more && pages < 100) { const result = await authenticatedWrite<{hasMore:boolean}>('monet/sync', 'POST', {}); more = result.hasMore; pages++; }
    } else await authenticatedWrite(`monet/${action}`, 'POST', {});
    secret.value = '';
    notice.value = action === 'save' ? t.value.saved : action === 'test' ? (testState.value === 'connected' ? t.value.tested : testState.value === 'revoked' ? t.value.revoked : t.value.testFailed) : action === 'disconnect' ? t.value.disconnectedNotice : more ? t.value.syncMore : t.value.synced;
    await load();
    if (action === 'disconnect') { reviews.value = []; catalogueReviews.value = []; }
    else if (action === 'sync') await loadReview();
  } catch { secret.value = ''; notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function saveSchedule() {
  busy.value = true; notice.value = '';
  try { await authenticatedWrite('monet/schedule', 'PUT', schedule.value); notice.value = t.value.scheduleSaved; }
  catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function rebootstrap() {
  if (!confirmBootstrap.value) return;
  busy.value = true; notice.value = '';
  try { await authenticatedWrite('monet/rebootstrap', 'POST', {confirmed:true}); confirmBootstrap.value = false; notice.value = t.value.bootstrapSaved; }
  catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function saveConsent() {
  busy.value = true; notice.value = '';
  try { await authenticatedWrite('privacy/consents/monet', 'PUT', {enabled:consent.value}); notice.value = t.value.consentSaved; }
  catch { notice.value = t.value.actionError; await load(); }
  finally { busy.value = false; }
}
async function loadCandidates(line: Review) {
  busy.value = true; notice.value = '';
  try { candidates.value[line.lineId] = await authenticatedRead<Candidate[]>(`monet/review/${encodeURIComponent(line.lineId)}/candidates`); }
  catch { notice.value = t.value.actionError; }
  finally { busy.value = false; }
}
async function linkCandidate(line: Review) {
  const eventId = selectedCandidate.value[line.lineId]; if (!eventId) return;
  busy.value = true; notice.value = '';
  try { await authenticatedWrite(`monet/review/${encodeURIComponent(line.lineId)}/link`, 'POST', {eventId,confirmed:true}); notice.value = t.value.linked; delete candidates.value[line.lineId]; await loadReview(); }
  catch { notice.value = t.value.actionError; }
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
  <section id="monet-panel" class="household-panel monet-panel" :aria-label="t.title">
    <h2 tabindex="-1">{{ t.title }}</h2>
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <p v-else-if="failed" role="alert">{{ t.error }} <button type="button" @click="load">{{ t.retry }}</button></p>
    <template v-else-if="status">
      <p role="status">{{ status.state === 'connected' ? t.connected : status.state === 'configured' ? t.configured : status.state === 'revoked' ? t.revoked : status.state === 'unavailable' ? t.unavailable : t.disconnected }}</p>
      <p v-if="status.reason">{{ status.reason }}</p>
      <p>{{ t.localData }}</p>
      <ul class="capability-list"><li v-for="capability in capabilities" :key="capability">{{ t[capability] }}: {{ status.capabilities[capability] ? t.connected : t.unavailable }}</li></ul>
      <p v-if="capabilities.some(capability => !status?.capabilities[capability])">{{ t.disabled }}</p>
      <form v-if="status.state !== 'unsupported'" class="monet-card monet-consent" @submit.prevent="saveConsent">
        <label><input v-model="consent" type="checkbox"> {{ t.consent }}</label>
        <button type="submit" :disabled="busy">{{ t.saveConsent }}</button>
      </form>
      <form v-if="status.state !== 'unsupported'" class="monet-card monet-form" @submit.prevent="act('save')">
        <label for="monet-origin">{{ t.origin }}</label><input id="monet-origin" v-model.trim="origin" type="url" required autocomplete="url">
        <label for="monet-secret">{{ t.secret }}</label><input id="monet-secret" v-model="secret" type="password" required autocomplete="off">
        <label><input v-model="approveLocal" type="checkbox"> {{ t.approveLocal }}</label>
        <button type="submit" :disabled="busy">{{ t.save }}</button>
      </form>
      <div v-if="status.state !== 'unsupported' && status.state !== 'disconnected'" class="monet-actions">
        <button type="button" :disabled="busy" @click="act('test')">{{ t.test }}</button>
        <button type="button" :disabled="busy" @click="syncCatalogue">{{ t.syncCatalogue }}</button>
        <button type="button" :disabled="busy" @click="loadCatalogueReview">{{ t.reviewCatalogue }}</button>
        <button type="button" :disabled="busy" @click="act('sync')">{{ t.sync }}</button>
        <button type="button" :disabled="busy" @click="act('disconnect')">{{ t.disconnect }}</button>
        <button type="button" :disabled="busy" @click="loadReview">{{ t.review }}</button>
      </div>
      <form v-if="scheduleLoaded" class="monet-card monet-form" @submit.prevent="saveSchedule">
        <h3>{{ t.schedule }}</h3>
        <label><input v-model="schedule.enabled" type="checkbox"> {{ t.scheduleEnabled }}</label>
        <label for="monet-interval">{{ t.scheduleInterval }}</label>
        <input id="monet-interval" v-model.number="schedule.intervalMinutes" type="number" min="15" max="1440" step="1" required>
        <button type="submit" :disabled="busy">{{ t.scheduleSave }}</button>
      </form>
      <form v-if="status.state !== 'unsupported' && status.state !== 'disconnected'" class="monet-card monet-form" @submit.prevent="rebootstrap">
        <h3>{{ t.bootstrap }}</h3>
        <p>{{ t.bootstrapExplanation }}</p>
        <label><input v-model="confirmBootstrap" type="checkbox"> {{ t.bootstrapConfirm }}</label>
        <button type="submit" :disabled="busy || !confirmBootstrap">{{ t.bootstrap }}</button>
      </form>
      <p v-if="notice" role="status">{{ notice }}</p>
      <div v-if="catalogueReviews.length">
        <h3>{{ t.reviewCatalogue }}</h3>
        <article v-for="item in catalogueReviews" class="monet-card monet-review" :key="item.productId">
          <p>{{ item.data.name }} · {{ item.data.brand }} · {{ locale === 'sk' ? item.data.category?.nameSk : item.data.category?.nameEn }}</p>
          <p v-if="item.recoveryPending" role="status">{{ t.recoveryPending }}</p>
          <form @submit.prevent="confirmCatalogue(item)">
            <label :for="`catalogue-${item.productId}`">{{ t.ingredient }}</label>
            <select :id="`catalogue-${item.productId}`" v-model="catalogueSelected[item.productId]" required><option value="">{{ t.choose }}</option><option v-for="ingredient in ingredients" :key="ingredient.id" :value="ingredient.id">{{ locale === 'sk' ? ingredient.nameSk : ingredient.nameEn }}</option></select>
            <button type="submit" :disabled="busy || item.recoveryPending">{{ t.confirmCatalogue }}</button>
          </form>
        </article>
      </div>
      <div v-if="reviews.length">
        <h3>{{ t.review }}</h3>
        <article v-for="line in reviews" class="monet-card monet-review" :key="line.lineId">
          <p>{{ line.productId }} · {{ line.quantity }} {{ line.unit }} · {{ line.merchantLabel }} · {{ line.purchaseDate }}</p><p v-if="line.recoveryPending" role="status">{{ t.recoveryPending }}</p><p v-else>{{ line.reason }}</p>
          <div v-if="!line.recoveryPending">
            <button type="button" :disabled="busy" @click="loadCandidates(line)">{{ t.findLocal }}</button>
            <form v-if="candidates[line.lineId]?.length" @submit.prevent="linkCandidate(line)">
              <p>{{ t.verifyCandidate }}</p>
              <label :for="`candidate-${line.lineId}`">{{ t.localPurchase }}</label>
              <select :id="`candidate-${line.lineId}`" v-model="selectedCandidate[line.lineId]" required><option value="">{{ t.choose }}</option><option v-for="candidate in candidates[line.lineId]" :key="candidate.id" :value="candidate.id">{{ (locale === 'sk' ? ingredients.find(item => item.id === candidate.ingredientId)?.nameSk : ingredients.find(item => item.id === candidate.ingredientId)?.nameEn) ?? candidate.ingredientId }} · {{ candidate.quantity }} {{ candidate.unit }} · {{ candidate.location }} · {{ candidate.createdAt }} · {{ candidate.reason }}</option></select>
              <button type="submit" :disabled="busy">{{ t.linkPurchase }}</button>
            </form>
            <p v-else-if="candidates[line.lineId]">{{ t.noCandidates }}</p>
          </div>
          <form v-if="selected[line.lineId]" @submit.prevent="confirm(line)">
            <label :for="`ingredient-${line.lineId}`">{{ t.ingredient }}</label>
            <select :id="`ingredient-${line.lineId}`" v-model="selected[line.lineId].ingredientId" required><option value="">{{ t.choose }}</option><option v-for="item in ingredients" :key="item.id" :value="item.id">{{ locale === 'sk' ? item.nameSk : item.nameEn }}</option></select>
            <label :for="`location-${line.lineId}`">{{ t.location }}</label>
            <select :id="`location-${line.lineId}`" v-model="selected[line.lineId].location" required><option value="">{{ t.choose }}</option><option v-for="place in locations" :key="place.name" :value="place.name">{{ place.name }}</option></select>
            <button type="submit" :disabled="busy || line.recoveryPending">{{ t.confirm }}</button>
          </form>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.monet-panel { overflow-wrap:anywhere; }
.capability-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); gap:.5rem; list-style:none; padding:0; }
.capability-list li { padding:.65rem .75rem; border:1px solid var(--divider); border-radius:.4rem; background:var(--canvas); }
.monet-card { margin-block:1rem; padding:1rem; border:1px solid var(--divider); border-radius:.5rem; background:var(--canvas); }
.monet-form, .monet-review form { display:grid; grid-template-columns:minmax(0,1fr); gap:.5rem; }
.monet-form > input, .monet-review select { width:100%; max-width:32rem; }
.monet-form button, .monet-consent button, .monet-review button { justify-self:start; }
.monet-form h3, .monet-form p { margin:0; }
.monet-consent, .monet-actions { display:flex; flex-wrap:wrap; align-items:center; gap:.75rem; }
.monet-review form + form { margin-top:1rem; }
</style>
