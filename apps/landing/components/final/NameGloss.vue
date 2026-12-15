<!-- "Pile Commander." in the tagline, looked up as a word: a dotted
     underline, and under the pointer or on focus the translator's card
     above the tagline (NameGlossCard.vue, state in useNameGloss). Only where
     the page is not in English (i18n nameGloss is empty in en.ts). -->
<script setup lang="ts">
const { gloss, restore, close, enter, leave, pinned, suppressed } = useNameGloss();

onMounted(restore);

function escape() {
  if (pinned.value) close();
  else suppressed.value = true;
}
</script>

<template>
  <span
    v-if="gloss.translation"
    class="ng"
    tabindex="0"
    aria-describedby="name-gloss"
    @mouseenter="enter"
    @mouseleave="leave"
    @focus="enter"
    @blur="leave"
    @keydown.esc="escape"
  ><slot /></span>
  <span v-else><slot /></span>
</template>

<style scoped>
/* A dotted underline, as a word a translator can look up */
.ng {
  outline: none;
  cursor: help;
  text-decoration: underline dotted;
  text-decoration-thickness: 0.06em;
  text-underline-offset: 0.18em;
  text-decoration-color: color-mix(in srgb, currentColor 55%, transparent);
}

.ng:focus-visible {
  outline: 2px solid var(--lf-accent);
  outline-offset: 0.15em;
  border-radius: 0.2em;
}
</style>
