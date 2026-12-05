<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { household, displayPortion, meals, normalizePortion, portionPattern, type Attendance, type Guest, type Member } from '../household';
import { householdMessages, requestMessage, type RequestMessage } from '../household-messages';
import { messages, type Locale } from '../i18n';

const props = defineProps<{ locale: Locale; members: Member[] }>();
const t = computed(() => householdMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const now = new Date();
const date = ref([now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-'));
const meal = ref('dinner');
const result = ref<Attendance>();
const attending = ref<string[]>([]);
const guests = ref<(Guest & { key: number })[]>([]);
const guestInputs = ref<HTMLInputElement[]>([]);
const addGuestButton = ref<HTMLButtonElement>();
const busy = ref(false);
const saving = ref(false);
const feedback = ref<RequestMessage | 'saved'>();
let guestKey = 0;
const mealOptions = computed(() => [...new Set([...meals, ...props.members.flatMap(member => member.mealParticipation), meal.value])]);
const mealLabels = computed(() => new Map<string, string>(meals.map(meal => [meal, t.value[meal]])));

function applyAttendance(attendance: Attendance) {
  result.value = attendance;
  attending.value = [...attendance.memberIds];
  guests.value = attendance.guests.map(guest => ({
    ...guest, portionEquivalent: displayPortion(guest.portionEquivalent, props.locale), key: guestKey++,
  }));
}

async function load() {
  result.value = undefined;
  feedback.value = undefined;
  busy.value = true;
  try { applyAttendance(await household.attendance(date.value, meal.value)); }
  catch (error) { feedback.value = requestMessage(error); }
  finally { busy.value = false; }
}

function clearAttendance() {
  result.value = undefined;
  feedback.value = undefined;
}

async function addGuest() {
  if (guests.value.length >= 100) return;
  const key = guestKey++;
  guests.value.push({ key, name: '', portionEquivalent: displayPortion('1.00', props.locale) });
  await nextTick();
  guestInputs.value.find(input => input.dataset.guestKey === String(key))?.focus();
}

async function removeGuest(index: number) {
  guests.value.splice(index, 1);
  const next = guests.value[index] ?? guests.value[index - 1];
  await nextTick();
  const nextInput = guestInputs.value.find(input => input.dataset.guestKey === String(next?.key));
  (nextInput ?? addGuestButton.value)?.focus();
}

async function save() {
  if (!result.value) return;
  saving.value = true;
  feedback.value = undefined;
  try {
    const attendance = await household.saveAttendance(result.value.date, result.value.meal, {
      memberIds: attending.value,
      guests: guests.value.map(({ name, portionEquivalent }) => ({
        name, portionEquivalent: normalizePortion(portionEquivalent),
      })),
    });
    result.value = attendance;
    feedback.value = 'saved';
  } catch (error) {
    feedback.value = requestMessage(error);
  } finally { saving.value = false; }
}
</script>

<template>
  <section id="household-attendance" class="household-panel" aria-labelledby="attendance-title">
    <h2 id="attendance-title" tabindex="-1">{{ t.attendance }}</h2>
    <form class="household-form" @submit.prevent="load">
      <div class="household-fields">
        <label>{{ t.date }}<input v-model="date" type="date" :disabled="busy || saving" required @change="clearAttendance"></label>
        <label>{{ t.meal }}
          <select v-model="meal" :disabled="busy || saving" @change="clearAttendance">
            <option v-for="option in mealOptions" :key="option" :value="option">{{ mealLabels.get(option) ?? option }}</option>
          </select>
        </label>
      </div>
      <button type="submit" :disabled="busy || saving">{{ busy ? base.loading : t.chooseAttendance }}</button>
    </form>
    <form v-if="result" class="household-form" @submit.prevent="save">
      <fieldset :disabled="saving">
        <legend>{{ t.members }}</legend>
        <p v-if="!members.length">{{ t.noMembers }}</p>
        <label v-for="member in members" :key="member.id" class="household-check">
          <input v-model="attending" type="checkbox" :value="member.id">{{ member.name }}
        </label>
      </fieldset>
      <fieldset :disabled="saving">
        <legend>{{ t.guests }}</legend>
        <div v-for="(guest, index) in guests" :key="guest.key" class="household-fields guest-row">
          <label>{{ t.guestName }}
            <input ref="guestInputs" v-model.trim="guest.name" :data-guest-key="guest.key" maxlength="120" required>
          </label>
          <label>{{ t.recipePortions }}
            <input v-model.trim="guest.portionEquivalent" :pattern="portionPattern" inputmode="decimal" required>
          </label>
          <button type="button" @click="removeGuest(index)">{{ t.removeGuest }}</button>
        </div>
        <button ref="addGuestButton" type="button" :disabled="guests.length >= 100" @click="addGuest">{{ t.addGuest }}</button>
      </fieldset>
      <dl class="attendance-summary" aria-live="polite">
        <div><dt>{{ t.peopleServed }}</dt><dd data-testid="people-served">{{ result.peopleServed }}</dd></div>
        <div><dt>{{ t.recipePortions }}</dt><dd data-testid="recipe-portions">{{ displayPortion(result.portionEquivalent, locale) }}</dd></div>
      </dl>
      <button type="submit" class="household-primary" :disabled="saving">{{ saving ? t.saving : t.save }}</button>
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
