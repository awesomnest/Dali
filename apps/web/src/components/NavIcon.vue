<script setup lang="ts">
import type { Destination } from '../navigation';
const props = defineProps<{ name: Destination | 'more' }>();
const paths: Record<Destination | 'more', string> = {
 plan:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M7 14h3 M14 14h3 M7 18h3',
 shopping:'M3 4h2l2 11h11l3-8H6 M9 20h.01 M17 20h.01',
 recipes:'M4 4c3-1 6-.5 8 1v15c-2-1.5-5-2-8-1z M20 4c-3-1-6-.5-8 1v15c2-1.5 5-2 8-1z',
 inventory:'M3 7l9-4 9 4-9 4z M3 7v10l9 4 9-4V7 M12 11v10',
 preparation:'M4 10h16v5a8 8 0 0 1-16 0z M2 10h20 M8 3v3 M12 3v3 M16 3v3',
 feedback:'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z',
 catalogue:'M3 4h9l9 9-8 8-10-10z M7.5 8h.01',
 settings:'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6l1.4 1.4 M17 17l1.4 1.4 M18.4 5.6L17 7 M7 17l-1.4 1.4 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
 household:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
 monet:'M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1 M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1',
 more:'M5 12h.01 M12 12h.01 M19 12h.01',
};
</script>
<template><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[props.name]" /></svg></template>
