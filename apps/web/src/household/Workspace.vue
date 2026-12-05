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
import { settingsMessages } from '../settings/messages';
import Catalogue from '../catalogue/Catalogue.vue';
import { catalogueMessages } from '../catalogue/messages';
import Inventory from '../inventory/Inventory.vue';
import { inventoryMessages } from '../inventory/messages';
import Recipes from '../recipes/Recipes.vue';
import { recipeMessages } from '../recipes/messages';
import MonetConnection from '../monet/Connection.vue';
import { monetMessages } from '../monet/messages';
import Planner from '../plans/Planner.vue';
import { planMessages } from '../plans/messages';
import Preparation from '../preparation/Preparation.vue';
import { preparationMessages } from '../preparation/messages';
import Shopping from '../shopping/Shopping.vue';
import { shoppingMessages } from '../shopping/messages';
import Feedback from '../feedback/Feedback.vue';
import { feedbackMessages } from '../feedback/messages';

const props = defineProps<{ locale: Locale; user: User }>();
const emit = defineEmits<{ accountChanged: [account: Account, passwordChanged: boolean] }>();
const t = computed(() => householdMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const admin = computed(() => props.user.role === 'ADMIN');
const profile = ref<Household>();
const preferences = ref(false);
const showCatalogue = ref(false);
const showInventory = ref(false);
const showRecipes = ref(false);
const showMonet = ref(false);
const showPlanner = ref(false);
const showPreparation = ref(false);
const showShopping = ref(false);
const showFeedback = ref(false);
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
      <nav class="household-nav" :aria-label="t.navigation">
        <a href="#settings-title">{{ t.settings }}</a>
        <a href="#members-title">{{ t.members }}</a>
        <a v-if="admin" href="#accounts-title">{{ t.accounts }}</a>
        <a href="#attendance-title">{{ t.attendance }}</a>
        <button type="button" :aria-controls="preferences ? 'preferences-panel' : undefined" :aria-expanded="preferences" @click="preferences = !preferences">{{ settingsMessages[locale][preferences ? 'close' : 'open'] }}</button>
        <button type="button" :aria-expanded="showCatalogue" :aria-controls="showCatalogue ? 'catalogue-panel' : undefined" @click="showCatalogue = !showCatalogue">{{ catalogueMessages[locale][showCatalogue ? 'close' : 'open'] }}</button>
        <button type="button" :aria-expanded="showInventory" :aria-controls="showInventory ? 'inventory-panel' : undefined" @click="showInventory = !showInventory">{{ inventoryMessages[locale][showInventory ? 'close' : 'open'] }}</button>
      <button type="button" :aria-expanded="showRecipes" :aria-controls="showRecipes ? 'recipes-panel' : undefined" @click="showRecipes = !showRecipes">{{ recipeMessages[locale][showRecipes ? 'close' : 'open'] }}</button>
      <button type="button" :aria-expanded="showPlanner" :aria-controls="showPlanner ? 'planner-panel' : undefined" @click="showPlanner = !showPlanner">{{ planMessages[locale][showPlanner ? 'close' : 'open'] }}</button>
      <button type="button" :aria-expanded="showPreparation" :aria-controls="showPreparation ? 'preparation-panel' : undefined" @click="showPreparation = !showPreparation">{{ preparationMessages[locale][showPreparation ? 'close' : 'open'] }}</button>
      <button type="button" :aria-expanded="showShopping" :aria-controls="showShopping ? 'shopping-panel' : undefined" @click="showShopping = !showShopping">{{ shoppingMessages[locale][showShopping ? 'close' : 'open'] }}</button>
      <button type="button" :aria-expanded="showFeedback" :aria-controls="showFeedback ? 'feedback-panel' : undefined" @click="showFeedback = !showFeedback">{{ feedbackMessages[locale][showFeedback ? 'close' : 'open'] }}</button>
      <button v-if="admin" type="button" :aria-expanded="showMonet" :aria-controls="showMonet ? 'monet-panel' : undefined" @click="showMonet = !showMonet">{{ monetMessages[locale][showMonet ? 'close' : 'open'] }}</button>
      </nav>
      <section id="household-settings" class="household-panel" aria-labelledby="settings-title">
        <h2 id="settings-title" tabindex="-1">{{ t.settings }}</h2>
        <form v-if="admin" class="household-form" @submit.prevent="saveName">
          <label>{{ t.householdName }}<input v-model.trim="name" maxlength="120" :disabled="saving" required></label>
          <button type="submit" class="household-primary" :disabled="saving">{{ saving ? t.saving : t.save }}</button>
        </form>
        <p v-else>{{ profile.name }}</p>
        <p v-if="feedback === 'saved'" role="status">{{ t.saved }}</p>
        <p v-else-if="feedback" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
      </section>
      <Preferences v-if="preferences" :locale="locale" />
      <Catalogue v-if="showCatalogue" :locale="locale" />
      <Inventory v-if="showInventory" :locale="locale" />
      <Recipes v-if="showRecipes" :locale="locale" />
      <MonetConnection v-if="admin && showMonet" :locale="locale" />
      <Planner v-if="showPlanner" :locale="locale" :members="members" />
      <Preparation v-if="showPreparation" :locale="locale" :members="members" />
      <Shopping v-if="showShopping" :locale="locale" />
      <Feedback v-if="showFeedback" :locale="locale" :user-id="user.id" :members="members" />
      <Members :locale="locale" :admin="admin" :members="members" :accounts="accounts" @saved="saveMember" />
      <Accounts v-if="admin" :locale="locale" :accounts="accounts" @saved="saveAccount" />
      <Attendance :locale="locale" :members="members" />
    </template>
    <template v-else>
      <p v-if="feedback && feedback !== 'saved'" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
      <button type="button" @click="load">{{ t.retry }}</button>
    </template>
  </div>
</template>
