<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { destinationFromPath, type Destination } from './navigation';
import NavIcon from './components/NavIcon.vue';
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
const route = ref<Destination>(destinationFromPath(location.pathname));
const menu = ref<HTMLDialogElement>();
const profileMenu = ref<HTMLDetailsElement>();
const hasEdits = ref(false);
function noteEdit(event: Event) { if ((event.target as Element | null)?.closest('.household-workspace form')) hasEdits.value = true; }
function warnUnload(event: BeforeUnloadEvent) { if (hasEdits.value) { event.preventDefault(); event.returnValue = ''; } }
function closeProfile(event: KeyboardEvent) { if (event.key === 'Escape' && profileMenu.value?.open) { profileMenu.value.open = false; profileMenu.value.querySelector('summary')?.focus(); } }
window.addEventListener('beforeunload', warnUnload);
window.addEventListener('keydown', closeProfile);
const navLabels: Record<Locale, Record<Destination, string>> = {
 en: {plan:'Plan',shopping:'Shopping',recipes:'Recipes',inventory:'Inventory',preparation:'Preparation',feedback:'Feedback & history',catalogue:'Catalogue',settings:'Settings',household:'Household',monet:'MONET connection'},
 sk: {plan:'Plán',shopping:'Nákupy',recipes:'Recepty',inventory:'Zásoby',preparation:'Príprava',feedback:'Spätná väzba a história',catalogue:'Katalóg',settings:'Nastavenia',household:'Domácnosť',monet:'Pripojenie MONET'},
};
const primary: Destination[] = ['plan','shopping','recipes','inventory'];
const moreLinks = computed<Destination[]>(() => ['preparation','feedback','catalogue','household','settings', ...(user.value?.role === 'ADMIN' ? ['monet' as const] : [])]);
function navigate(destination: Destination) {
  if (destination === 'monet' && user.value?.role !== 'ADMIN') return;
  history.pushState({}, '', `/${destination}`); route.value = destination; menu.value?.close();
  void nextTick(() => document.getElementById('main-content')?.focus());
}
function onPop() { route.value = destinationFromPath(location.pathname); }
const media = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() { document.documentElement.dataset.theme = app.theme === 'system' ? (media.matches ? 'dark' : 'light') : app.theme; }
try { const stored = localStorage.getItem('dali-theme'); if (stored === 'light' || stored === 'dark' || stored === 'system') app.theme = stored; } catch { /* storage is optional */ }
media.addEventListener('change', applyTheme);
window.addEventListener('popstate', onPop);
onUnmounted(() => { media.removeEventListener('change', applyTheme); window.removeEventListener('popstate', onPop); window.removeEventListener('beforeunload', warnUnload); window.removeEventListener('keydown', closeProfile); });

watch(() => app.theme, (theme) => { try { localStorage.setItem('dali-theme', theme); } catch { /* storage is optional */ } applyTheme(); }, { immediate: true });
watch(() => app.locale, (locale) => { document.documentElement.lang = locale; }, { immediate: true });

async function loadUser() {
  const current = await auth.me();
  user.value = current;
  app.locale = current.locale;
  if (current.role !== 'ADMIN' && route.value === 'monet') { history.replaceState({}, '', '/settings'); route.value = 'settings'; }
  if (location.pathname === '/' && (current.role === 'ADMIN' || current.role === 'ADULT')) history.replaceState({}, '', '/plan');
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
  if (hasEdits.value && !window.confirm(app.locale === 'sk' ? 'Môžete mať neuložené zmeny. Odhlásiť sa?' : 'You may have unsaved changes. Sign out?')) return;
  error.value = null;
  busy.value = true;
  try { await auth.logout(); user.value = null; email.value = ''; hasEdits.value = false; }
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
  <div class="shell" :class="{ 'signed-shell': canManage }">
    <a class="skip-link" href="#main-content">{{ app.locale === 'sk' ? 'Preskočiť na obsah' : 'Skip to content' }}</a>
    <aside v-if="canManage" class="rail" :aria-label="app.locale === 'sk' ? 'Hlavná navigácia' : 'Primary navigation'">
      <a class="rail-brand" href="/plan" @click.prevent="navigate('plan')">DALI<span>.</span></a>
      <nav :aria-label="app.locale === 'sk' ? 'Hlavná navigácia' : 'Primary navigation'"><a v-for="item in [...primary, ...moreLinks]" :key="item" :href="`/${item}`" :aria-current="route === item ? 'page' : undefined" @click.prevent="navigate(item)"><NavIcon :name="item" />{{ navLabels[app.locale][item] }}</a></nav>
    </aside>
    <div class="shell-body">
    <header class="topbar">
      <a v-if="!canManage" class="brand" href="/" :aria-label="t.home">DALI<span aria-hidden="true">.</span></a>
      <span v-else class="top-title">{{ navLabels[app.locale][route] }}</span>
      <details ref="profileMenu" class="profile-menu">
        <summary>{{ user ? user.email : (app.locale === 'sk' ? 'Možnosti' : 'Preferences') }}</summary>
        <div class="preferences">
          <label>{{ t.language }}<select :value="app.locale" @change="changeLocale"><option value="en">English</option><option value="sk">Slovenčina</option></select></label>
          <label>{{ t.theme }}<select v-model="app.theme"><option value="system">{{ t.system }}</option><option value="light">{{ t.light }}</option><option value="dark">{{ t.dark }}</option></select></label>
          <button v-if="canManage" type="button" @click="navigate('settings'); profileMenu!.open = false">{{ navLabels[app.locale].settings }}</button>
          <button v-if="user" type="button" :disabled="busy" @click="logout">{{ t.signOut }}</button>
        </div>
      </details>
    </header>
    <main id="main-content" tabindex="-1" :class="{ 'household-main': canManage }">
      <p v-if="loading" role="status">{{ t.loading }}</p>
      <template v-else-if="user">
        <template v-if="!canManage"><p class="eyebrow">{{ t.today }} · {{ today }}</p><h1>{{ t.welcome }}</h1><p>{{ t.foundation }}</p></template>
        <p class="visually-hidden" data-testid="signed-in">{{ t.signedIn }}: {{ user.email }}</p>
        <Workspace v-if="canManage" :key="user.id" @input.capture="noteEdit" @change.capture="noteEdit" :locale="app.locale" :user="user" :route="route" @account-changed="accountChanged" />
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
    <nav v-if="canManage" class="mobile-dock" :aria-label="app.locale === 'sk' ? 'Hlavná navigácia' : 'Primary navigation'">
      <a v-for="item in primary" :key="item" :href="`/${item}`" :aria-current="route === item ? 'page' : undefined" @click.prevent="navigate(item)"><NavIcon :name="item" />{{ navLabels[app.locale][item] }}</a>
      <button type="button" @click="menu?.showModal()"><NavIcon name="more" />{{ app.locale === 'sk' ? 'Viac' : 'More' }}</button>
    </nav>
    <dialog v-if="canManage" ref="menu" class="more-sheet" :aria-label="app.locale === 'sk' ? 'Ďalšie stránky' : 'More pages'" @click.self="menu?.close()"><div class="sheet-content"><h2>{{ app.locale === 'sk' ? 'Viac' : 'More' }}</h2><nav><a v-for="item in moreLinks" :key="item" :href="`/${item}`" :aria-current="route === item ? 'page' : undefined" @click.prevent="navigate(item)">{{ navLabels[app.locale][item] }}</a></nav><button type="button" @click="menu?.close()">{{ app.locale === 'sk' ? 'Zavrieť' : 'Close' }}</button></div></dialog>
  </div>
</template>
