<!-- The translator's card for "Pile Commander.": one long line above the
     tagline, its arrow pointing down at the name, so it covers neither the
     tagline nor the app's window under the header. From English, the
     transcription, the translation and what it means, and a ×. Where it
     stands is the header's business (Header.vue, .gloss); the state is
     useNameGloss. -->
<script setup lang="ts">
const { gloss, open, close, enter, leave } = useNameGloss();
</script>

<template>
  <span
    v-if="gloss.translation"
    id="name-gloss"
    class="card"
    :class="{ open }"
    @mouseenter="enter"
    @mouseleave="leave"
  >
    <span class="body">
      <span class="from">{{ gloss.from }}</span>
      <span class="word">
        <b class="src">pile commander</b>
        <span class="ipa">[paɪl kəˈmɑːndə]</span>
      </span>
      <span class="sep" aria-hidden="true" />
      <span class="tr"><i class="pos">{{ gloss.pos }}</i>{{ gloss.translation }}</span>
      <span class="mean">— {{ gloss.meaning }}</span>
    </span>
    <button type="button" class="x" :aria-label="gloss.close" :tabindex="open ? 0 : -1" @click="close">
      <UIcon name="i-tabler-x" class="xi" />
    </button>
  </span>
</template>

<style scoped>
/* A pill: the language pair as a tinted chip, the word and how it sounds,
   a hairline, the translation and what it means, and the × */
.card {
  display: inline-flex;
  max-width: 100%;
  box-sizing: border-box;
  align-items: center;
  gap: 0.35rem;
  padding: 0.125rem 0.15rem 0.125rem 0.2rem;
  border: 1px solid rgb(0 0 0 / 0.09);
  border-radius: 999px;
  background: rgb(255 255 255 / 0.96);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.05),
    0 8px 24px -6px rgb(36 83 255 / 0.18);
  backdrop-filter: blur(8px);
  color: var(--lf-ink-2);
  font-family: var(--lf-font);
  font-size: 0.8125rem;
  line-height: 1.25;
  opacity: 0;
  visibility: hidden;
  transform: translateY(3px);
  transition: opacity 180ms ease, transform 180ms ease, visibility 0s linear 180ms;
}

/* The arrow, down to the middle of the name */
.card::after {
  position: absolute;
  bottom: -5px;
  left: var(--gloss-arrow, 6rem);
  width: 9px;
  height: 9px;
  border-right: 1px solid rgb(0 0 0 / 0.09);
  border-bottom: 1px solid rgb(0 0 0 / 0.09);
  background: #fff;
  content: "";
  transform: rotate(45deg);
}

.card.open {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition: opacity 180ms ease, transform 180ms ease, visibility 0s;
}

@media (prefers-reduced-motion: reduce) {
  .card,
  .card.open {
    transform: none;
    transition: none;
  }
}

.body {
  display: flex;
  min-width: 0;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.15rem 0.55rem;
}

.from {
  align-self: center;
  padding: 0.18rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lf-accent) 9%, transparent);
  color: var(--lf-accent);
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.word {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
}

.src {
  color: var(--lf-ink);
  font-weight: 700;
}

.ipa {
  color: var(--lf-ink-3);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.6875rem;
}

.sep {
  width: 1px;
  height: 0.9rem;
  align-self: center;
  background: rgb(0 0 0 / 0.12);
}

.tr {
  color: var(--lf-accent);
  font-weight: 650;
}

.pos {
  margin-right: 0.3rem;
  color: var(--lf-ink-3);
  font-weight: 400;
}

.mean {
  color: var(--lf-ink-2);
}

/* The ×: a round button, in the middle of the card's height */
.x {
  display: grid;
  flex: none;
  width: 1.3rem;
  height: 1.3rem;
  align-self: center;
  place-items: center;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--lf-ink-3);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.x:hover {
  background: rgb(0 0 0 / 0.06);
  color: var(--lf-ink);
}

.x:focus-visible {
  outline: 2px solid var(--lf-accent);
  outline-offset: 1px;
}

.xi {
  width: 0.85rem;
  height: 0.85rem;
}

/* Wide: one line, wider than the tagline's cell it hangs from */
@media (min-width: 1240px) {
  .body {
    flex-wrap: nowrap;
    white-space: nowrap;
  }
}

/* Narrow, the line wraps: a rounded card, the chip on its own line */
@media (max-width: 1239px) {
  .card {
    padding: 0.55rem 0.4rem 0.6rem 0.75rem;
    border-radius: 14px;
    gap: 0.5rem;
  }

  .body {
    gap: 0.3rem 0.5rem;
  }

  .from {
    margin-left: -0.1rem;
  }

  .sep {
    display: none;
  }
}
</style>
