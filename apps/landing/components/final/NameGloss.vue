<!-- The name in the tagline, with a card as a pop-up translator draws one:
     "pile commander" from English, its transcription, the translation and
     what it means. Only where the page is not in English (i18n nameGloss is
     empty in en.ts): there the name is plain English to the reader.
     The card opens under the whole tagline.
     It peeks once a visit, a moment after the page opens, and shows again
     under the pointer or on focus; the dotted underline says it is there. -->
<script setup lang="ts">
const t = useT();
const g = computed(() => t.value.nameGloss);

const open = ref(false);
/** The pointer or the focus is on the name: the peek does not close it */
const held = ref(false);

function show() {
  held.value = true;
  open.value = true;
}

function hide() {
  held.value = false;
  open.value = false;
}

onMounted(() => {
  if (!g.value.translation) return;
  const KEY = "pc-name-gloss-peeked";
  try {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, "1");
  } catch {}
  const start = window.setTimeout(() => { open.value = true; }, 1400);
  const end = window.setTimeout(() => { if (!held.value) open.value = false; }, 7400);
  onBeforeUnmount(() => {
    window.clearTimeout(start);
    window.clearTimeout(end);
  });
});
</script>

<template>
  <span
    v-if="g.translation"
    class="ng"
    tabindex="0"
    aria-describedby="name-gloss"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown.esc="hide"
  >
    <span class="word"><slot /></span>
    <span id="name-gloss" role="tooltip" class="card" :class="{ open }">
      <span class="from">{{ g.from }}</span>
      <span class="head">
        <b class="src">pile commander</b>
        <span class="ipa">[paɪl kəˈmɑːndə]</span>
      </span>
      <span class="tr"><i class="pos">{{ g.pos }}</i> {{ g.translation }}</span>
      <span class="mean">{{ g.meaning }}</span>
    </span>
  </span>
  <span v-else><slot /></span>
</template>

<style scoped>
/* Static: the card sits under the whole tagline (the h1 is its box, see
   Header.vue), not under the name's line, so it never covers the tagline */
.ng {
  display: inline-block;
  outline: none;
  cursor: help;
}

/* A dotted underline, as a word a translator can look up */
.word {
  text-decoration: underline dotted;
  text-decoration-thickness: 0.06em;
  text-underline-offset: 0.18em;
  text-decoration-color: color-mix(in srgb, currentColor 55%, transparent);
}

.ng:focus-visible .word {
  outline: 2px solid var(--lf-accent);
  outline-offset: 0.15em;
  border-radius: 0.2em;
}

/* The translator's card: under the tagline, its arrow pointing at the name */
.card {
  position: absolute;
  top: calc(100% + 0.55rem);
  left: 0;
  z-index: 20;
  display: flex;
  width: 19rem;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.8rem 0.95rem 0.85rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.14), 0 2px 6px rgb(0 0 0 / 0.06);
  color: var(--lf-ink-2);
  font-family: var(--lf-font);
  font-size: 0.875rem;
  font-weight: 400;
  letter-spacing: normal;
  line-height: 1.4;
  text-align: left;
  white-space: normal;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-4px);
  transition: opacity 160ms ease, transform 160ms ease, visibility 0s linear 160ms;
}

.card::before {
  position: absolute;
  top: -6px;
  left: 1.4rem;
  width: 10px;
  height: 10px;
  border-top: 1px solid var(--lf-line-strong);
  border-left: 1px solid var(--lf-line-strong);
  background: #fff;
  content: "";
  transform: rotate(45deg);
}

.card.open {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition: opacity 160ms ease, transform 160ms ease, visibility 0s;
}

@media (prefers-reduced-motion: reduce) {
  .card,
  .card.open {
    transform: none;
    transition: none;
  }
}

.from {
  color: var(--lf-ink-3);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.1rem 0.5rem;
}

.src {
  color: var(--lf-ink);
  font-size: 1rem;
  font-weight: 700;
}

.ipa {
  color: var(--lf-ink-3);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
}

.tr {
  color: var(--lf-accent);
  font-size: 1rem;
  font-weight: 600;
}

.pos {
  margin-right: 0.15rem;
  color: var(--lf-ink-3);
  font-size: 0.8125rem;
  font-weight: 400;
}

.mean {
  color: var(--lf-ink-2);
}

/* The tagline is centred on a narrow screen: so is the card */
@media (max-width: 1239px) {
  .card {
    left: 50%;
    transform: translate(-50%, -4px);
  }

  .card.open {
    transform: translateX(-50%);
  }

  .card::before {
    left: calc(50% - 5px);
  }
}

@media (max-width: 1239px) and (prefers-reduced-motion: reduce) {
  .card,
  .card.open {
    transform: translateX(-50%);
  }
}
</style>
