<script setup lang="ts">
import { computed } from 'vue';
import type { Locale } from '../i18n';
import type { Household, Personal, Purchasing, Step, Storage, Store } from './client';
import { settingsMessages } from './messages';
import Lines from './Lines.vue';

const props = defineProps<{ locale: Locale; data: Household | Personal; step: Step }>();
const t = computed(() => settingsMessages[props.locale]);
const home = computed(() => 'purchasing' in props.data ? props.data : undefined);
const storeKinds: Store['kind'][] = ['primary', 'secondary', 'opportunistic', 'followed'];
const storageTypes: Storage['type'][] = ['freezer', 'fridge', 'pantry', 'other'];
const storageLevels: Storage['fullness'][] = ['available', 'limited', 'full'];
const storeFields = ['location', 'onlineUrl', 'loyalty'] as const;
const storageFields = ['capacity', 'temperature', 'seasonalNotes', 'limitations'] as const;
const productFields = ['product', 'brand', 'quality'] as const;
const stapleFields = ['name', 'minimum', 'unit'] as const;
let nextKey = 0;
const keys = new WeakMap<object, number>();
function rowKey(row: object) {
  const key = keys.get(row) ?? nextKey++;
  keys.set(row, key);
  return key;
}

function amount(value: string) {
  return value.trim().replace(',', '.');
}

function budget(event: Event, fields: Purchasing) {
  fields.budget = amount((event.target as HTMLInputElement).value) || null;
}

function minuteLimit(event: Event, field: 'activeMinutes' | 'totalMinutes') {
  if (home.value) {
    const input = event.target as HTMLInputElement;
    home.value.kitchen[field] = input.value ? input.valueAsNumber : null;
  }
}
</script>

<template>
  <template v-if="step === 'basics'">
    <Lines v-model="data.cuisines" :label="t.cuisines" :hint="t.lists" />
    <Lines v-model="data.objectives" :label="t.objectives" :hint="t.lists" />
    <fieldset class="settings-group">
      <legend>{{ t.rules }}</legend>
      <fieldset v-for="(rule, index) in data.rules" :key="rowKey(rule)" class="settings-entry">
        <legend>{{ t.rules }} {{ index + 1 }}</legend>
        <div class="household-fields">
          <label>{{ t.target }}<input v-model.trim="rule.target" required></label>
          <label>{{ t.effect }}
            <select v-model="rule.effect">
              <option value="require">{{ t.require }}</option>
              <option value="avoid">{{ t.avoid }}</option>
            </select>
          </label>
          <label>{{ t.priority }}
            <select v-model="rule.priority">
              <option value="mandatory">{{ t.mandatory }}</option>
              <option value="preferred">{{ t.preferred }}</option>
            </select>
          </label>
        </div>
        <button type="button" @click="data.rules.splice(index, 1)">{{ t.remove }}</button>
      </fieldset>
      <button type="button" @click="data.rules.push({ target: '', effect: 'avoid', priority: 'mandatory' })">{{ t.addRule }}</button>
    </fieldset>
  </template>
  <template v-else-if="home && step === 'purchasing'">
    <fieldset class="settings-group">
      <legend>{{ t.shoppingDays }}</legend>
      <div class="settings-days">
        <label v-for="(day, index) in t.weekdays" :key="index" class="household-check">
          <input v-model="home.purchasing.shoppingDays" type="checkbox" :value="index + 1">{{ day }}
        </label>
      </div>
    </fieldset>
    <div class="household-fields">
      <label>{{ t.budget }}
        <input :value="home.purchasing.budget ?? ''" inputmode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" @change="budget($event, home.purchasing)">
      </label>
      <label>{{ t.currency }}<input v-model.trim="home.purchasing.currency" required pattern="[A-Z]{3}" maxlength="3"></label>
    </div>
    <Lines v-model="home.purchasing.bulkExceptions" :label="t.bulk" :hint="t.lists" />
    <fieldset class="settings-group">
      <legend>{{ t.stores }}</legend>
      <fieldset v-for="(store, index) in home.purchasing.stores" :key="rowKey(store)" class="settings-entry">
        <legend>{{ store.name || t.storeName }}</legend>
        <div class="household-fields">
          <label>{{ t.storeName }}<input v-model.trim="store.name" required></label>
          <label>{{ t.kind }}
            <select v-model="store.kind">
              <option v-for="kind in storeKinds" :key="kind" :value="kind">{{ t[kind] }}</option>
            </select>
          </label>
          <label v-for="field in storeFields" :key="field">
            {{ t[field] }}<input v-model.trim="store[field]" :type="field === 'onlineUrl' ? 'url' : 'text'">
          </label>
        </div>
        <button type="button" @click="home.purchasing.stores.splice(index, 1)">{{ t.remove }}</button>
      </fieldset>
      <button type="button" @click="home.purchasing.stores.push({ name: '', kind: 'followed', location: '', onlineUrl: '', loyalty: '' })">{{ t.addStore }}</button>
    </fieldset>
    <fieldset class="settings-group">
      <legend>{{ t.staples }}</legend>
      <fieldset v-for="(staple, index) in home.purchasing.staples" :key="rowKey(staple)" class="settings-entry">
        <legend>{{ staple.name || t.stapleName }}</legend>
        <div class="household-fields">
          <label v-for="field in stapleFields" :key="field">
            {{ field === 'name' ? t.stapleName : t[field] }}
            <input v-model.trim="staple[field]" required :inputmode="field === 'minimum' ? 'decimal' : 'text'" :pattern="field === 'minimum' ? '[0-9]{1,9}([.,][0-9]{1,3})?' : undefined" @change="field === 'minimum' && (staple.minimum = amount(staple.minimum))">
          </label>
        </div>
        <button type="button" @click="home.purchasing.staples.splice(index, 1)">{{ t.remove }}</button>
      </fieldset>
      <button type="button" @click="home.purchasing.staples.push({ name: '', minimum: '', unit: '' })">{{ t.addStaple }}</button>
    </fieldset>
    <fieldset class="settings-group">
      <legend>{{ t.preferredProducts }}</legend>
      <fieldset v-for="(product, index) in home.purchasing.preferredProducts" :key="rowKey(product)" class="settings-entry">
        <legend>{{ product.product || t.product }}</legend>
        <div class="household-fields">
          <label v-for="field in productFields" :key="field">{{ t[field] }}<input v-model.trim="product[field]" :required="field === 'product'"></label>
          <Lines v-model="product.exclusions" :label="t.exclusions" :hint="t.lists" />
        </div>
        <button type="button" @click="home.purchasing.preferredProducts.splice(index, 1)">{{ t.remove }}</button>
      </fieldset>
      <button type="button" @click="home.purchasing.preferredProducts.push({ product: '', brand: '', quality: '', exclusions: [] })">{{ t.addProduct }}</button>
    </fieldset>
  </template>
  <template v-else-if="home && step === 'kitchen'">
    <Lines v-model="home.kitchen.equipment" :label="t.equipment" :hint="t.lists" />
    <label>{{ t.skill }}<input v-model.trim="home.kitchen.skill"></label>
    <div class="household-fields">
      <label v-for="field in (['activeMinutes', 'totalMinutes'] as const)" :key="field">
        {{ t[field] }}<input :value="home.kitchen[field] ?? ''" type="number" min="1" max="1440" step="1" @change="minuteLimit($event, field)">
      </label>
    </div>
    <fieldset class="settings-group">
      <legend>{{ t.storage }}</legend>
      <fieldset v-for="(storage, index) in home.kitchen.storage" :key="rowKey(storage)" class="settings-entry">
        <legend>{{ storage.name || t.storageName }}</legend>
        <div class="household-fields">
          <label>{{ t.storageName }}<input v-model.trim="storage.name" required></label>
          <label>{{ t.type }}
            <select v-model="storage.type">
              <option v-for="type in storageTypes" :key="type" :value="type">{{ t[type] }}</option>
            </select>
          </label>
          <label>{{ t.fullness }}
            <select v-model="storage.fullness">
              <option v-for="level in storageLevels" :key="level" :value="level">{{ t[level] }}</option>
            </select>
          </label>
          <label v-for="field in storageFields" :key="field">{{ t[field] }}<input v-model.trim="storage[field]"></label>
          <Lines v-model="storage.preferredCategories" :label="t.preferredCategories" :hint="t.lists" />
        </div>
        <button type="button" @click="home.kitchen.storage.splice(index, 1)">{{ t.remove }}</button>
      </fieldset>
      <button type="button" @click="home.kitchen.storage.push({ name: '', type: 'other', capacity: '', fullness: 'available', temperature: '', seasonalNotes: '', limitations: '', preferredCategories: [] })">{{ t.addStorage }}</button>
    </fieldset>
  </template>
  <template v-else-if="home && step === 'routines'">
    <label>{{ t.routineNotes }}<textarea v-model.trim="home.routines" rows="3"></textarea></label>
    <Lines v-model="home.recurringDishes" :label="t.dishes" :hint="t.lists" />
    <Lines v-model="home.recurringPurchases" :label="t.recurringPurchases" :hint="t.lists" />
  </template>
  <label v-else-if="home && step === 'garden'">{{ t.gardenNotes }}<textarea v-model.trim="home.garden" rows="3"></textarea></label>
</template>
