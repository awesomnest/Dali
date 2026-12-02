<script setup lang="ts">
import { defineStore } from 'pinia';

const useAppStore = defineStore('app', {
  state: () => ({ locale: 'en' as 'en' | 'sk' }),
});
const app = useAppStore();
const text = {
  en: { title: 'Household food, thoughtfully organised.', description: 'DALI is being prepared for your household. Food management and planning features will arrive in later milestones.', language: 'Language', status: 'Foundation in progress' },
  sk: { title: 'Potraviny v domácnosti prehľadne.', description: 'DALI sa pripravuje pre vašu domácnosť. Správa potravín a plánovanie pribudnú v ďalších etapách.', language: 'Jazyk', status: 'Základy vo vývoji' },
};
</script>

<template>
  <div class="shell" :lang="app.locale">
    <header>
      <a class="brand" href="/" aria-label="DALI home">DALI<span aria-hidden="true">.</span></a>
      <label class="language">{{ text[app.locale].language }}
        <select v-model="app.locale">
          <option value="en">English</option>
          <option value="sk">Slovenčina</option>
        </select>
      </label>
    </header>
    <main>
      <p class="eyebrow">{{ text[app.locale].status }}</p>
      <h1>{{ text[app.locale].title }}</h1>
      <p class="description">{{ text[app.locale].description }}</p>
    </main>
  </div>
</template>
