<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { authenticatedRead } from '../auth';
import type { Locale } from '../i18n';
import { monetMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => monetMessages[props.locale]);
type Capability = 'catalogue' | 'purchases' | 'prices' | 'offers';
interface Status { state: 'unsupported' | 'disconnected' | 'connected'; pinnedRevision: string; capabilities: Record<Capability, boolean>; reason?: string }
const status = ref<Status>();
const loading = ref(false);
const failed = ref(false);
const capabilities: Capability[] = ['catalogue', 'purchases', 'prices', 'offers'];

async function load() {
  loading.value = true;
  failed.value = false;
  try { status.value = await authenticatedRead<Status>('monet/status'); }
  catch { status.value = undefined; failed.value = true; }
  finally { loading.value = false; }
}
onMounted(load);
</script>

<template>
  <section id="monet-panel" class="household-panel" :aria-label="t.title">
    <h2 tabindex="-1">{{ t.title }}</h2>
    <p v-if="loading" role="status">{{ t.loading }}</p>
    <p v-else-if="failed" role="alert">{{ t.error }} <button type="button" @click="load">{{ t.retry }}</button></p>
    <template v-else-if="status">
      <p role="status">{{ status.state === 'connected' ? t.connected : t.disconnected }}</p>
      <p v-if="status.reason">{{ status.reason }}</p>
      <p>{{ t.localData }}</p>
      <ul>
        <li v-for="capability in capabilities" :key="capability">
          {{ t[capability] }}: {{ status.capabilities[capability] ? t.connected : t.unavailable }}
        </li>
      </ul>
      <p v-if="capabilities.some(capability => !status?.capabilities[capability])">{{ t.disabled }}</p>
    </template>
  </section>
</template>
