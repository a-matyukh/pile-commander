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
    <span class="from">{{ gloss.from }}</span>
    <b class="src">pile commander</b>
    <span class="ipa">[paɪl kəˈmɑːndə]</span>
    <span class="tr"><i class="pos">{{ gloss.pos }}</i> {{ gloss.translation }}</span>
    <span class="mean">— {{ gloss.meaning }}</span>
    <button type="button" class="x" :aria-label="gloss.close" :tabindex="open ? 0 : -1" @click="close">
      <UIcon name="i-tabler-x" class="xi" />
    </button>
  </span>
</template>

<style scoped>
.card {
  display: inline-flex;
  max-width: 100%;
  box-sizing: border-box;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.15rem 0.55rem;
  padding: 0.15rem 0.25rem 0.15rem 0.7rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 6px 18px rgb(0 0 0 / 0.1), 0 1px 3px rgb(0 0 0 / 0.06);
  color: var(--lf-ink-2);
  font-family: var(--lf-font);
  font-size: 0.8125rem;
  line-height: 1.25;
  opacity: 0;
  visibility: hidden;
  transform: translateY(3px);
  transition: opacity 160ms ease, transform 160ms ease, visibility 0s linear 160ms;
}

/* The arrow, down to the middle of the name */
.card::after {
  position: absolute;
  bottom: -6px;
  left: var(--gloss-arrow, 6rem);
  width: 10px;
  height: 10px;
  border-right: 1px solid var(--lf-line-strong);
  border-bottom: 1px solid var(--lf-line-strong);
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
  font-size: 0.625rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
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

.tr {
  color: var(--lf-accent);
  font-weight: 600;
}

.pos {
  margin-right: 0.1rem;
  color: var(--lf-ink-3);
  font-weight: 400;
}

.x {
  display: grid;
  width: 1.25rem;
  height: 1.25rem;
  align-self: center;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--lf-ink-3);
  cursor: pointer;
}

.x:hover {
  background: rgb(0 0 0 / 0.05);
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

/* Narrow, the line wraps: the × keeps the top right corner */
@media (max-width: 1239px) {
  .card {
    padding: 0.4rem 1.9rem 0.45rem 0.75rem;
  }

  .x {
    position: absolute;
    top: 0.3rem;
    right: 0.3rem;
  }
}
</style>
