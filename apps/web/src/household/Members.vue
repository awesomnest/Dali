<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { household, displayPortion, meals, normalizePortion, portionPattern, type Account, type Member, type MemberFields } from '../household';
import { householdMessages, requestMessage, type RequestMessage } from '../household-messages';
import { messages, type Locale } from '../i18n';

const props = defineProps<{ locale: Locale; admin: boolean; members: Member[]; accounts: Account[] }>();
const emit = defineEmits<{ saved: [member: Member] }>();
const t = computed(() => householdMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const editing = ref(false);
const memberId = ref<string>();
const name = ref('');
const ageGroup = ref('');
const portion = ref('');
const participation = ref<string[]>([]);
const constraints = ref('');
const preferences = ref('');
const accountId = ref('');
const nameInput = ref<HTMLInputElement>();
const busy = ref(false);
const feedback = ref<RequestMessage | 'saved'>();
let editButton: HTMLElement | null = null;

const availableAccounts = computed(() => props.accounts.filter(account =>
  !props.members.some(member => member.id !== memberId.value && member.accountId === account.id)));
const mealOptions = computed(() => [...new Set([...meals, ...participation.value])]);
const mealLabels = computed(() => new Map<string, string>(meals.map(meal => [meal, t.value[meal]])));

async function edit(event: Event, member?: Member) {
  editButton = event.currentTarget as HTMLElement;
  memberId.value = member?.id;
  name.value = member?.name ?? '';
  ageGroup.value = member?.ageGroup ?? '';
  portion.value = displayPortion(member?.portionEquivalent ?? '1.00', props.locale);
  participation.value = [...(member?.mealParticipation ?? [])];
  constraints.value = member?.dietaryConstraints.join('\n') ?? '';
  preferences.value = member?.dietaryPreferences.join('\n') ?? '';
  accountId.value = member?.accountId ?? '';
  editing.value = true;
  feedback.value = undefined;
  await nextTick();
  nameInput.value?.focus();
}

async function close() {
  editing.value = false;
  await nextTick();
  editButton?.focus();
}

function items(value: string) {
  return value.split('\n').map(item => item.trim()).filter(Boolean);
}

async function save() {
  const input: MemberFields = {
    name: name.value,
    ageGroup: ageGroup.value,
    portionEquivalent: normalizePortion(portion.value),
    mealParticipation: participation.value,
    dietaryConstraints: items(constraints.value),
    dietaryPreferences: items(preferences.value),
    ...(props.admin ? { accountId: accountId.value || null } : {}),
  };
  busy.value = true;
  feedback.value = undefined;
  try {
    emit('saved', await household.saveMember(input, memberId.value));
    feedback.value = 'saved';
    busy.value = false;
    await close();
  } catch (error) {
    feedback.value = requestMessage(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section id="household-members" class="household-panel" aria-labelledby="members-title">
    <div class="panel-heading">
      <h2 id="members-title" tabindex="-1">{{ t.members }}</h2>
      <button type="button" :disabled="busy" @click="edit($event)">{{ t.addMember }}</button>
    </div>
    <p v-if="!members.length">{{ t.noMembers }}</p>
    <ul v-else class="household-list">
      <li v-for="member in members" :key="member.id">
        <div>
          <strong>{{ member.name }}</strong>
          <span>{{ member.ageGroup }}</span>
        </div>
        <button type="button" :aria-label="`${t.editMember} — ${member.name}`" :disabled="busy" @click="edit($event, member)">{{ t.edit }}</button>
      </li>
    </ul>
    <form v-if="editing" class="household-form" @submit.prevent="save">
      <h3>{{ memberId ? t.editMember : t.addMember }}</h3>
      <div class="household-fields">
        <label>{{ t.memberName }}<input ref="nameInput" v-model.trim="name" maxlength="120" required></label>
        <label>{{ t.ageGroup }}<input v-model.trim="ageGroup" maxlength="64" required></label>
        <label>{{ t.portion }}<input v-model.trim="portion" :pattern="portionPattern" inputmode="decimal" required></label>
        <label v-if="admin">{{ t.linkedAccount }}
          <select v-model="accountId">
            <option value="">{{ t.noLink }}</option>
            <option v-for="account in availableAccounts" :key="account.id" :value="account.id">{{ account.email }}</option>
          </select>
        </label>
      </div>
      <fieldset>
        <legend>{{ t.mealParticipation }}</legend>
        <label v-for="meal in mealOptions" :key="meal" class="household-check">
          <input v-model="participation" type="checkbox" :value="meal">{{ mealLabels.get(meal) ?? meal }}
        </label>
      </fieldset>
      <div class="household-fields">
        <label>{{ t.dietaryConstraints }}<textarea v-model="constraints" rows="3" aria-describedby="member-items-help"></textarea></label>
        <label>{{ t.dietaryPreferences }}<textarea v-model="preferences" rows="3" aria-describedby="member-items-help"></textarea></label>
      </div>
      <p id="member-items-help" class="field-help">{{ t.onePerLine }}</p>
      <div class="household-actions">
        <button type="submit" class="household-primary" :disabled="busy">{{ busy ? t.saving : t.save }}</button>
        <button type="button" :disabled="busy" @click="close">{{ t.cancel }}</button>
      </div>
    </form>
    <p v-if="feedback === 'saved'" role="status">{{ t.saved }}</p>
    <p v-else-if="feedback" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
  </section>
</template>

<style scoped>
.household-panel { min-width:0; }
.household-form { padding:1rem; background:var(--canvas); border:1px solid var(--divider); border-radius:.5rem; }
.household-list li { gap:1rem; }
.household-list li span { color:var(--muted); font-size:.875rem; }
.household-actions { flex-wrap:wrap; }
</style>
