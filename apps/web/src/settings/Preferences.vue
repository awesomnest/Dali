<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RequestError } from '../auth';
import { messages, type Locale } from '../i18n';
import { settingsApi, steps, stepValues, type Household, type Onboarding, type Path, type Personal, type Scope, type Settings, type Step, type StepStatus } from './client';
import Fields from './Fields.vue';
import { settingsMessages } from './messages';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => settingsMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const paths: Path[] = ['quick', 'comprehensive'];
const scopes: Scope[] = ['household', 'personal'];
type View = { path: Path; step: Step } | { scope: Scope; step: Step };
const view = ref<View>();
const draft = ref<Personal | Household>();
const settings = ref<Settings>();
const progress = ref<Onboarding>();
const busy = ref(false);
const notice = ref<'saved' | 'setupDone'>();
const error = ref<'changed' | 'invalid' | 'requestError'>();
const title = ref<HTMLElement>();
const stepTitle = ref<HTMLElement>();
const isOnboarding = computed(() => view.value && 'path' in view.value);
const stepOrder = steps.comprehensive;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function report(cause: unknown) {
  const status = cause instanceof RequestError ? cause.status : undefined;
  error.value = status === 409 ? 'changed' : status === 400 ? 'invalid' : 'requestError';
}

async function load() {
  error.value = undefined;
  busy.value = true;
  try {
    [settings.value, progress.value] = await Promise.all([settingsApi.read(), settingsApi.progress()]);
    if (view.value) open(view.value, false);
  } catch (cause) {
    report(cause);
  } finally {
    busy.value = false;
  }
}

function open(target: View, focus = true) {
  if (!settings.value) return;
  error.value = undefined;
  notice.value = undefined;
  view.value = target;
  draft.value = clone(settings.value['scope' in target ? target.scope : 'household']);
  if (focus) void nextTick(() => stepTitle.value?.focus());
}

function start(path: Path) {
  if (!progress.value) return;
  const step = steps[path].find(item => !progress.value?.[path].steps[item]) ?? steps[path][0];
  open({ path, step });
}

function overview() {
  view.value = undefined;
  draft.value = undefined;
  error.value = undefined;
  void nextTick(() => title.value?.focus());
}

async function submit(status: StepStatus) {
  const target = view.value;
  if (!target || !settings.value || !progress.value || !draft.value) return;
  busy.value = true;
  error.value = undefined;
  notice.value = undefined;
  const values = stepValues(target.step, draft.value);
  try {
    if ('scope' in target) {
      settings.value = await settingsApi.edit(target.scope, settings.value.revisions[target.scope], values);
      draft.value = clone(settings.value[target.scope]);
      notice.value = 'saved';
    } else {
      progress.value = await settingsApi.advance(target.path, {
        step: target.step,
        status,
        revision: progress.value[target.path].revision,
        ...(status === 'saved' ? { settingsRevision: settings.value.revisions.household, values } : {}),
      });
      if (status === 'saved') settings.value = await settingsApi.read();
      if (progress.value[target.path].complete) {
        overview();
        notice.value = 'setupDone';
      } else {
        start(target.path);
      }
    }
  } catch (cause) {
    report(cause);
  } finally {
    busy.value = false;
  }
}

void load();
</script>

<template>
  <section id="preferences-panel" class="household-panel settings-panel" aria-labelledby="preferences-title" :aria-busy="busy">
    <h2 id="preferences-title" ref="title" tabindex="-1">{{ t.title }}</h2>
    <p v-if="busy && !settings" role="status">{{ base.loading }}</p>
    <div v-if="settings && progress && !view" class="settings-menu">
      <a class="settings-household-link" href="/household">{{ t.setupHousehold }} →</a>
      <div class="settings-grid">
      <section v-for="path in paths" :key="path" class="settings-path">
        <h3>{{ t[path] }}</h3>
        <ol class="settings-steps">
          <li v-for="step in steps[path]" :key="step">
            <span>{{ t[step] }}</span>
            <span>{{ t[progress[path].steps[step] ?? 'pending'] }}</span>
          </li>
        </ol>
        <button type="button" class="household-primary" :disabled="busy" @click="start(path)">
          {{ progress[path].complete ? t.review : progress[path].revision ? t.resume : t.start }} {{ t[path] }}
        </button>
      </section>
      </div>
      <div class="settings-grid">
      <section v-for="scope in scopes" :key="scope" class="settings-path">
        <h3>{{ t[scope] }}</h3>
        <div class="household-actions">
          <button v-for="step in scope === 'household' ? stepOrder : (['basics'] as const)" :key="step" type="button" :disabled="busy" @click="open({ scope, step })">
            {{ t.edit }} · {{ t[step] }}
          </button>
        </div>
      </section>
      </div>
    </div>
    <template v-else-if="view && draft && progress">
      <p>{{ 'path' in view ? t[view.path] : t[view.scope] }}</p>
      <h3 ref="stepTitle" tabindex="-1">{{ t[view.step] }}</h3>
      <div v-if="'path' in view" class="household-actions settings-step-switch">
        <button v-for="step in steps[view.path]" :key="step" type="button" :disabled="busy" :aria-current="step === view.step ? 'step' : undefined" @click="open({ path: view.path, step })">{{ t[step] }}</button>
      </div>
      <form class="household-form" @submit.prevent="submit('saved')">
        <fieldset :key="view.step" class="settings-body" :disabled="busy || error === 'changed'">
          <Fields :locale="locale" :data="draft" :step="view.step" />
          <div class="household-actions">
            <button type="submit" class="household-primary">{{ isOnboarding ? t.next : t.save }}</button>
            <button v-if="isOnboarding" type="button" @click="submit('skipped')">{{ t.skip }}</button>
          </div>
        </fieldset>
      </form>
      <button type="button" class="settings-back" :disabled="busy" @click="overview">{{ t.cancel }}</button>
    </template>
    <p v-if="notice" role="status">{{ t[notice] }}</p>
    <p v-if="settings?.effective.conflicts.length" class="error" role="status">{{ t.conflict }} · {{ settings.effective.conflicts.join(', ') }}</p>
    <template v-if="error">
      <p role="alert" class="error">{{ error === 'requestError' ? base.requestError : t[error] }}</p>
      <button v-if="error === 'changed' || error === 'requestError'" type="button" :disabled="busy" @click="load">{{ t.retry }}</button>
    </template>
  </section>
</template>

<style scoped>
.settings-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr)); gap:1rem; }
.settings-path { display:flex; flex-direction:column; gap:.75rem; min-width:0; padding:1rem; background:var(--canvas); border:1px solid var(--divider); border-radius:.5rem; }
.settings-path h3 { margin:0; }
.settings-path > button { align-self:start; margin-top:auto; }
.settings-steps { display:grid; gap:0; list-style:none; margin:0; padding:0; }
.settings-steps li { display:flex; justify-content:space-between; gap:1rem; padding:.55rem 0; border-bottom:1px solid var(--divider); }
.settings-steps li span:last-child { color:var(--muted); font-size:.875rem; }
.settings-household-link { justify-self:start; min-height:44px; display:inline-flex; align-items:center; }
.settings-step-switch button[aria-current='step'] { color:var(--accent); border-color:var(--accent); background:var(--selection); font-weight:700; }
.settings-back { margin-top:1rem; }
</style>
