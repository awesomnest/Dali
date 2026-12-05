<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { User } from '../auth';
import { household, type Account, type Household, type Member } from '../household';
import { householdMessages, requestMessage, type RequestMessage } from '../household-messages';
import { messages, type Locale } from '../i18n';
import Accounts from './Accounts.vue';
import Attendance from './Attendance.vue';
import Members from './Members.vue';
import Preferences from '../settings/Preferences.vue';
import Catalogue from '../catalogue/Catalogue.vue';
import Inventory from '../inventory/Inventory.vue';
import Recipes from '../recipes/Recipes.vue';
import MonetConnection from '../monet/Connection.vue';
import Planner from '../plans/Planner.vue';
import Preparation from '../preparation/Preparation.vue';
import Shopping from '../shopping/Shopping.vue';
import Feedback from '../feedback/Feedback.vue';
import type { Destination } from '../navigation';

const props = defineProps<{ locale: Locale; user: User; route: Destination }>();
const emit = defineEmits<{ accountChanged: [account: Account, passwordChanged: boolean] }>();
const t = computed(() => householdMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const admin = computed(() => props.user.role === 'ADMIN');
const profile = ref<Household>();
const visited = ref<Set<Destination>>(new Set([props.route]));
watch(() => props.route, route => visited.value.add(route));
const members = ref<Member[]>([]);
const accounts = ref<Account[]>([]);
const name = ref('');
const loading = ref(true);
const saving = ref(false);
const feedback = ref<RequestMessage | 'saved'>();

onMounted(load);
watch(() => props.user.locale, (locale) => {
  const account = accounts.value.find(item => item.id === props.user.id);
  if (account) account.locale = locale;
});

async function load() {
  loading.value = true;
  feedback.value = undefined;
  try {
    const [current, roster, logins] = await Promise.all([
      household.read(), household.members(), admin.value ? household.accounts() : Promise.resolve([]),
    ]);
    profile.value = current;
    name.value = current.name;
    members.value = roster;
    accounts.value = logins;
  } catch (error) {
    feedback.value = requestMessage(error);
  } finally { loading.value = false; }
}

async function saveName() {
  saving.value = true;
  feedback.value = undefined;
  try {
    profile.value = await household.update(name.value);
    name.value = profile.value.name;
    feedback.value = 'saved';
  } catch (error) {
    feedback.value = requestMessage(error);
  } finally { saving.value = false; }
}

function saveMember(member: Member) {
  const index = members.value.findIndex(item => item.id === member.id);
  if (index === -1) members.value.push(member);
  else members.value[index] = member;
}

function saveAccount(account: Account, passwordChanged: boolean) {
  const index = accounts.value.findIndex(item => item.id === account.id);
  if (index === -1) accounts.value.push(account);
  else accounts.value[index] = account;
  if (account.id === props.user.id) emit('accountChanged', account, passwordChanged);
}
</script>

<template>
  <div class="household-workspace">
    <p v-if="loading" role="status">{{ base.loading }}</p>
    <template v-else-if="profile">
      <section v-show="route === 'household'" id="household-settings" class="household-panel" aria-labelledby="settings-title">
        <h2 id="settings-title" tabindex="-1">{{ t.settings }}</h2>
        <form v-if="admin" class="household-form" @submit.prevent="saveName">
          <label>{{ t.householdName }}<input v-model.trim="name" maxlength="120" :disabled="saving" required></label>
          <button type="submit" class="household-primary" :disabled="saving">{{ saving ? t.saving : t.save }}</button>
        </form>
        <p v-else>{{ profile.name }}</p>
        <p v-if="feedback === 'saved'" role="status">{{ t.saved }}</p>
        <p v-else-if="feedback" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
      </section>
      <Preferences v-if="visited.has('settings')" v-show="route === 'settings'" :locale="locale" />
      <Catalogue v-if="visited.has('catalogue')" v-show="route === 'catalogue'" :locale="locale" />
      <Inventory v-if="visited.has('inventory')" v-show="route === 'inventory'" :locale="locale" />
      <Recipes v-if="visited.has('recipes')" v-show="route === 'recipes'" :locale="locale" />
      <MonetConnection v-if="admin && visited.has('monet')" v-show="route === 'monet'" :locale="locale" />
      <Planner v-if="visited.has('plan')" v-show="route === 'plan'" :locale="locale" :members="members" />
      <Preparation v-if="visited.has('preparation')" v-show="route === 'preparation'" :locale="locale" :members="members" />
      <Shopping v-if="visited.has('shopping')" v-show="route === 'shopping'" :locale="locale" />
      <Feedback v-if="visited.has('feedback')" v-show="route === 'feedback'" :locale="locale" :user-id="user.id" :members="members" />
      <div v-show="route === 'household'"><Members :locale="locale" :admin="admin" :members="members" :accounts="accounts" @saved="saveMember" />
      <Accounts v-if="admin" :locale="locale" :accounts="accounts" @saved="saveAccount" />
      <Attendance :locale="locale" :members="members" /></div>
    </template>
    <template v-else>
      <p v-if="feedback && feedback !== 'saved'" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
      <button type="button" @click="load">{{ t.retry }}</button>
    </template>
  </div>
</template>
