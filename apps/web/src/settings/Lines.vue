<script setup lang="ts">
import { ref, watch } from 'vue';

const props = defineProps<{ label: string; hint: string }>();
const model = defineModel<string[]>({ required: true });
const text = ref(model.value.join('\n'));

watch(model, (value) => {
  if (split(text.value).join('\n') !== value.join('\n')) text.value = value.join('\n');
});

function split(value: string) {
  return value.split('\n').map(line => line.trim()).filter(Boolean);
}
</script>

<template>
  <label>{{ props.label }}
    <textarea v-model="text" rows="2" @input="model = split(($event.target as HTMLTextAreaElement).value)"></textarea>
    <small>{{ props.hint }}</small>
  </label>
</template>
