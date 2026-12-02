<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { auth, type ClaimState, type User } from './auth';
import type { Account } from './household';
import Workspace from './household/Workspace.vue';
import { formatDate, messages, type Locale } from './i18n';

type Theme = 'system' | 'light' | 'dark';
const useAppStore = defineStore('app', () => {
  const locale = ref<Locale>('en');
  const theme = ref<Theme>('system');
  return { locale, theme };
});
const app = useAppStore();
const t = computed(() => messages[app.locale]);
const user = ref<User | null>(null);
const email = ref('');
const canManage = computed(() => user.value?.role === 'ADMIN' || user.value?.role === 'ADULT');
const password = ref('');
const claimCode = ref('');
const claimState = ref<ClaimState>('claimed');
const busy = ref(false);
const loading = ref(true);
const error = ref<'loginError' | 'requestError' | 'claimError' | 'sessionExpired' | null>(null);
const today = computed(() => formatDate(new Date(), app.locale));

watch(() => app.theme, (theme) => { document.documentElement.dataset.theme = theme; }, { immediate: true });
watch(() => app.locale, (locale) => { document.documentElement.lang = locale; }, { immediate: true });

async function loadUser() {
  const current = await auth.me();
  user.value = current;
  app.locale = current.locale;
}
onMounted(async () => {
  try { await loadUser(); }
  catch {
    user.value = null;
    await loadClaimState();
  } finally { loading.value = false; }
});
async function loadClaimState() {
  try { claimState.value = (await auth.claimStatus()).state; }
  catch { error.value = 'requestError'; }
}
async function claim() {
  error.value = null;
  busy.value = true;
  try {
    await auth.claim(claimCode.value, email.value, password.value, app.locale);
    claimState.value = 'claimed';
    await login();
  } catch {
    error.value = 'claimError';
    await loadClaimState();
  } finally {
    password.value = '';
    claimCode.value = '';
    busy.value = false;
  }
}
async function login() {
  error.value = null;
  busy.value = true;
  try { await auth.login(email.value, password.value); password.value = ''; await loadUser(); }
  catch { password.value = ''; error.value = 'loginError'; }
  finally { busy.value = false; }
}
async function logout() {
  error.value = null;
  busy.value = true;
  try { await auth.logout(); user.value = null; email.value = ''; }
  catch { error.value = 'requestError'; }
  finally { busy.value = false; }
}
function accountChanged(account: Account, passwordChanged: boolean) {
  if (!user.value) return;
  app.locale = account.locale;
  if (passwordChanged || account.email !== user.value.email || account.role !== user.value.role) {
    email.value = account.email;
    user.value = null;
    error.value = 'sessionExpired';
    return;
  }
  user.value = account;
}
async function changeLocale(event: Event) {
  const selected = (event.target as HTMLSelectElement).value as Locale;
  const previous = app.locale;
  app.locale = selected;
  if (!user.value) return;
  try { user.value = await auth.setLocale(selected); }
  catch { app.locale = previous; error.value = 'requestError'; }
}
</script>

<template>
  <div class="shell">
    <header>
      <a class="brand" href="/" :aria-label="t.home">DALI<span aria-hidden="true">.</span></a>
      <div class="preferences">
        <label>{{ t.language }}
          <select :value="app.locale" @change="changeLocale"><option value="en">English</option><option value="sk">Slovenčina</option></select>
        </label>
        <label>{{ t.theme }}
          <select v-model="app.theme"><option value="system">{{ t.system }}</option><option value="light">{{ t.light }}</option><option value="dark">{{ t.dark }}</option></select>
        </label>
      </div>
    </header>
    <main :class="{ 'household-main': canManage }">
      <p v-if="loading" role="status">{{ t.loading }}</p>
      <template v-else-if="user">
        <p class="eyebrow">{{ t.today }} · {{ today }}</p>
        <h1>{{ t.welcome }}</h1>
        <p v-if="!canManage">{{ t.foundation }}</p>
        <div class="session-summary">
          <p data-testid="signed-in">{{ t.signedIn }}: <strong>{{ user.email }}</strong></p>
          <button type="button" :disabled="busy" @click="logout">{{ t.signOut }}</button>
        </div>
        <Workspace v-if="canManage" :key="user.id" :locale="app.locale" :user="user" @account-changed="accountChanged" />
      </template>
      <template v-else-if="claimState === 'claimable'">
        <h1>{{ t.claimTitle }}</h1>
        <p id="claim-help">{{ t.claimHelp }}</p>
        <form @submit.prevent="claim">
          <label for="claim-code">{{ t.claimCode }}</label>
          <input id="claim-code" v-model.trim="claimCode" name="claim-code" type="password"
                 autocomplete="off" aria-describedby="claim-help" pattern="[0-9a-f]{32}" required>
          <label for="claim-email">{{ t.email }}</label>
          <input id="claim-email" v-model.trim="email" name="email" type="email" autocomplete="username" maxlength="254" required>
          <label for="claim-password">{{ t.password }}</label>
          <input id="claim-password" v-model="password" name="password" type="password"
                 autocomplete="new-password" minlength="12" maxlength="1024" aria-describedby="claim-password-help" required>
          <p id="claim-password-help">{{ t.claimPasswordHelp }}</p>
          <button :disabled="busy" type="submit">{{ busy ? t.claiming : t.claimTitle }}</button>
        </form>
      </template>
      <template v-else-if="claimState === 'unconfigured'">
        <h1>{{ t.claimTitle }}</h1>
        <p>{{ t.claimUnconfigured }}</p>
        <button type="button" @click="loadClaimState">{{ t.retry }}</button>
      </template>
      <template v-else>
        <h1>{{ t.title }}</h1>
        <p>{{ t.subtitle }}</p>
        <form @submit.prevent="login">
          <label for="email">{{ t.email }}</label>
          <input id="email" v-model.trim="email" name="email" type="email" autocomplete="username" required>
          <label for="password">{{ t.password }}</label>
          <input id="password" v-model="password" name="password" type="password" autocomplete="current-password" required>
          <button :disabled="busy" type="submit">{{ busy ? t.signingIn : t.signIn }}</button>
        </form>
      </template>
      <p v-if="error" class="error" role="alert">{{ t[error] }}</p>
    </main>
  </div>
</template>
