<!-- Block 3, AI. The folder's four AI actions, named as the app names them
     (AiItems.vue: verb and object), on the person's own model or their
     agent. A tour like blocks 1 and 2: each action first shows the ✨ menu
     with its item, then what the app opens for it — a dialog to check, or
     idea cards on the board — since nothing changes until the person
     confirms. Then Settings → AI with a model on this computer, and an agent
     whose plan opens in the app's own dialog. Facts as on /alt2, checked
     against the app: any OpenAI-compatible provider; Ollama and LM Studio in
     the desktop app; the MCP server in the desktop app on macOS and Linux.
     Pile Commander AI (PileAiSection.vue): the balance, the plan's month,
     bought credits and the packs, shown once credits are on sale
     (AI_CREDITS_OPEN). -->
<script setup lang="ts">
import { homeBookmarks, homeTree } from "~/utils/finalFolder";
import type { Crumb } from "./AppWindow.vue";
import { AI_CREDITS_OPEN } from "~/utils/aiCredits";

type AiStep = "summarize" | "rename" | "sort" | "ideas" | "pile" | "model" | "agent";

const crumbs: Crumb[] = [{ glyph: "home" }, { name: "Pictures" }];

const t = useT();

/** The tour's steps; their labels and captions are in i18n (ai.steps) */
const steps: { id: AiStep; icon: string }[] = [
  { id: "summarize", icon: "i-tabler-file-description" },
  { id: "rename", icon: "i-tabler-forms" },
  { id: "sort", icon: "i-tabler-folders" },
  { id: "ideas", icon: "i-tabler-bulb" },
  ...(AI_CREDITS_OPEN ? [{ id: "pile" as const, icon: "i-lucide-sparkles" }] : []),
  { id: "model", icon: "i-lucide-plug" },
  { id: "agent", icon: "i-lucide-terminal" },
];

/** The steps shown in Settings → AI rather than in a folder */
const inSettings = computed(() => step.value === "model" || step.value === "pile");

/** The ✨ menu (AiItems.vue), in the app's order; its items are named as
 *  the steps */
const menu: { id: AiStep; icon: string }[] = [
  { id: "summarize", icon: "i-tabler-file-description" },
  { id: "rename", icon: "i-tabler-forms" },
  { id: "sort", icon: "i-tabler-folders" },
  { id: "ideas", icon: "i-tabler-bulb" },
];

const step = ref<AiStep>("summarize");
const playing = ref(true);

/** An action first shows the menu with its item, then what it opens */
const phase = ref<"menu" | "result">("menu");
let phaseTimer: number | undefined;

function show(id: AiStep) {
  step.value = id;
  window.clearTimeout(phaseTimer);
  const action = menu.some(m => m.id === id);
  phase.value = action ? "menu" : "result";
  if (action) phaseTimer = window.setTimeout(() => { phase.value = "result"; }, 1300);
}

function pick(id: AiStep) {
  playing.value = false;
  show(id);
}

function next() {
  const i = steps.findIndex(s => s.id === step.value);
  show(steps[(i + 1) % steps.length]!.id);
}

function toggle() {
  playing.value = !playing.value;
  if (playing.value) next();
}

const root = useTemplateRef<HTMLElement>("root");

onMounted(() => {
  show(step.value);
  let visible = false;
  const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; }, { threshold: 0.35 });
  if (root.value) io.observe(root.value);
  const timer = window.setInterval(() => {
    if (visible && playing.value) next();
  }, 4600);
  onBeforeUnmount(() => {
    io.disconnect();
    window.clearInterval(timer);
    window.clearTimeout(phaseTimer);
  });
});

const menuOpen = computed(() => phase.value === "menu" && menu.some(m => m.id === step.value));
const dialog = computed(() => {
  if (phase.value !== "result") return null;
  if (step.value === "summarize" || step.value === "rename" || step.value === "sort" || step.value === "agent") return step.value;
  return null;
});

/* Generate ideas: the app's idea cards (IdeaGhosts.vue), checked or not */
const ideaPlaces = [
  { on: true, x: 4, y: 62 },
  { on: true, x: 21.5, y: 62 },
  { on: false, x: 39, y: 62 },
];
const ideas = computed(() => ideaPlaces.map((p, i) => ({ ...p, ...t.value.ai.ideas[i]! })));
</script>

<template>
  <section id="ai" ref="root" class="sec" aria-labelledby="ai-title">
    <div class="lf-wrap">
      <header class="head">
        <span class="lf-marker" aria-hidden="true">3</span>
        <div class="trow">
          <h2 id="ai-title" class="title">{{ t.ai.title }}</h2>
          <button type="button" class="play" :aria-pressed="playing" @click="toggle">
            <UIcon :name="playing ? 'i-tabler-player-pause' : 'i-tabler-player-play'" class="pi" />
            {{ playing ? t.tour.pause : t.tour.play }}
          </button>
          <p class="hint"><UIcon name="i-tabler-pointer" class="pi" />{{ t.tour.pickOne }}</p>
        </div>
        <!-- The space between the sentences stays on this line: Vue drops a
             line break between two tags, and the sentences would join -->
        <p class="lede"><span class="sentence">{{ t.ai.lede1 }}</span> <span class="sentence">{{ t.ai.lede2 }}</span></p>

        <div class="steps" role="group" :aria-label="t.ai.stepsLabel">
          <button
            v-for="s in steps"
            :key="s.id"
            type="button"
            class="chip"
            :aria-pressed="step === s.id"
            @click="pick(s.id)"
          >
            <UIcon :name="s.icon" class="ci" />{{ t.ai.steps[s.id].label }}
          </button>
        </div>
        <p class="caption" aria-live="polite">{{ t.ai.steps[step].caption }}</p>
      </header>

      <div class="stage">
        <FinalAppWindow
          class="shot"
          :crumbs="inSettings ? [] : crumbs"
          :title="inSettings ? t.app.settings : t.folder.name"
          :bookmarks="homeBookmarks(t, 'board')"
          :tree="homeTree(t, 'board')"
          :markers="inSettings ? [] : [3]"
          :actions="!inSettings"
          :open="menuOpen ? 'ai' : null"
        >
          <!-- Settings → AI → Pile Commander AI (PileAiSection.vue): a Pro
               account with a pack bought -->
          <div v-if="step === 'pile'" class="settings">
            <div class="modes">
              <span class="mode on"><UIcon name="i-lucide-sparkles" class="vi" />{{ t.ai.pile.modes[0] }}</span>
              <span class="mode"><UIcon name="i-tabler-server-2" class="vi" />{{ t.ai.pile.modes[1] }}</span>
              <span class="mode"><UIcon name="i-lucide-terminal" class="vi" />{{ t.ai.pile.modes[2] }}</span>
            </div>
            <p class="mode-d">{{ t.ai.pile.modeNote }}</p>
            <div class="wallet">
              <p class="bal"><span class="big">{{ t.ai.pile.balance }}</span><span class="unit">{{ t.ai.pile.unit }}</span></p>
              <div class="part"><span>{{ t.ai.pile.plan }}</span><span>{{ t.ai.pile.planValue }}</span></div>
              <div class="part"><span>{{ t.ai.pile.bought }}</span><span>{{ t.ai.pile.boughtValue }}</span></div>
              <p class="lb">{{ t.ai.pile.topUp }}</p>
              <div class="packs">
                <span v-for="p in t.ai.pile.packs" :key="p" class="tbtn"><UIcon name="i-tabler-plus" class="vi" />{{ p }}</span>
              </div>
              <p class="custom"><span class="link">{{ t.ai.pile.custom }}</span> <span class="muted">{{ t.ai.pile.customNote }}</span></p>
            </div>
          </div>

          <!-- Settings → AI (AiSettingsSection.vue) with a model on this computer -->
          <div v-else-if="step === 'model'" class="settings">
            <p class="sh">{{ t.ai.settings.section }}</p>
            <div class="sr"><span class="k">{{ t.ai.settings.provider }}</span><span class="v select">Ollama<UIcon name="i-tabler-chevron-down" class="vi" /></span></div>
            <div class="sr"><span class="k">{{ t.ai.settings.address }}</span><span class="v field">http://localhost:11434/v1</span></div>
            <div class="sr"><span class="k">{{ t.ai.settings.key }}</span><span class="v field muted">{{ t.ai.settings.optional }}</span></div>
            <div class="sr">
              <span class="k">{{ t.ai.settings.connection }}</span>
              <span class="v test"><span class="tbtn">{{ t.ai.settings.test }}</span><span class="ok"><UIcon name="i-tabler-circle-check" class="vi" />{{ t.ai.settings.ok }}</span></span>
            </div>
            <div class="sr"><span class="k">{{ t.ai.settings.model }}</span><span class="v field">gemma3</span></div>
            <p class="providers">{{ t.ai.settings.providers }}</p>
          </div>

          <div v-else class="board-wrap">
            <FinalFolderViews view="board" />

            <!-- Generate ideas: cards to check, and the bar under them -->
            <template v-if="step === 'ideas' && phase === 'result'">
              <div
                v-for="(idea, i) in ideas"
                :key="idea.title"
                class="ghost"
                :class="{ off: !idea.on }"
                :style="{ left: `${idea.x}%`, top: `${idea.y}%`, '--i': i }"
              >
                <span class="gh"><span class="gb"><UIcon name="i-lucide-sparkles" class="gbi" />AI</span><span class="gc" :class="{ on: idea.on }"><UIcon v-if="idea.on" name="i-lucide-check" class="gci" /></span></span>
                <p class="gt">{{ idea.title }}</p>
                <p class="gx">{{ idea.text }}</p>
              </div>
              <div class="ibar">
                <span class="ifield"><UIcon name="i-lucide-sparkles" class="ifi" />{{ t.ai.ideasPrompt }}</span>
                <span class="ib outline"><UIcon name="i-lucide-sparkles" class="ifi" />{{ t.ai.more }}</span>
                <span class="ib ghost-btn">{{ t.ai.cancel }}</span>
                <span class="ib primary">{{ t.ai.add2 }}</span>
              </div>
            </template>
          </div>

          <template #over>
            <!-- The ✨ menu under its button: AI is followed by sync, share and more -->
            <div v-if="menuOpen" class="am aim">
              <div v-for="m in menu" :key="m.id" class="am-i" :class="{ hl: m.id === step }">
                <UIcon :name="m.icon" class="am-ic" />{{ t.ai.steps[m.id].label }}
              </div>
            </div>
          </template>

          <template #modal>
            <FinalAiDialog v-if="dialog" :kind="dialog" />
          </template>
        </FinalAppWindow>

        <!-- Your agent: its terminal on the desktop, beside the app -->
        <div v-if="step === 'agent'" class="term" aria-hidden="true">
          <div class="tbar"><span class="dot" /><span class="dot" /><span class="dot" /><span class="tname">Claude Code</span></div>
          <div class="tbody">
            <p><span class="pr">&gt;</span> {{ t.ai.agentPrompt }}</p>
            <p class="tool"><span class="bul">●</span> pile-commander · <b>propose_move</b></p>
            <p class="said">{{ t.ai.agentSaid }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sec {
  padding: var(--lf-section) 0 0;
  scroll-margin-top: 1rem;
}

.head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 0.25rem 0.75rem;
  margin-bottom: 1.75rem;
}

.trow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

.title {
  margin: 0;
  font-size: clamp(1.75rem, 2.6vw, 2.25rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.lede,
.caption {
  grid-column: 2;
  margin: 0.625rem 0 0;
  color: var(--lf-ink-2);
  font-size: 1.0625rem;
  line-height: 1.5;
}

/* One row on a computer where the column holds it. While the menu on the
   left leaves less room (up to about 1310px), a row per sentence instead of
   a row past the column, which scrolled the page sideways */
@media (min-width: 1100px) {
  .sentence {
    white-space: nowrap;
  }
}

.steps {
  display: flex;
  grid-column: 2;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 6px;
  background: transparent;
  padding: 0.25rem 0.625rem 0.25rem 0.5rem;
  color: var(--lf-ink-2);
  font: inherit;
  font-size: 0.9375rem;
  cursor: pointer;
}

.chip:hover {
  border-color: rgb(0 0 0 / 0.3);
  color: var(--lf-ink);
}

.chip[aria-pressed="true"] {
  background: var(--lf-surface);
  color: var(--lf-ink);
  font-weight: 600;
}

.ci {
  width: 1.125rem;
  height: 1.125rem;
  flex: none;
}

.play {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.375rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 999px;
  background: var(--lf-surface);
  padding: 0.375rem 0.875rem;
  color: var(--lf-ink);
  font: inherit;
  font-size: 0.875rem;
  cursor: pointer;
}

.play:hover {
  border-color: rgb(0 0 0 / 0.3);
}

.hint {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  margin: 0;
  border: 1px solid var(--lf-line-strong);
  border-radius: 999px;
  padding: 0.375rem 0.875rem;
  color: var(--lf-ink-3);
  font-size: 0.875rem;
  line-height: 1.5;
}

.pi {
  width: 1rem;
  height: 1rem;
}

/* Room under the window for the agent's terminal, on every step, so the
   page does not jump when it shows */
.stage {
  position: relative;
  padding-bottom: 5.5rem;
}

.board-wrap {
  position: relative;
}

.board-wrap :deep(.fv),
.settings {
  --fv-h: 32em;
}

/* The ✨ menu: 300px; AI is followed by sync, share and more */
.aim {
  position: absolute;
  top: 3.25em;
  right: calc(1.25em + 3 * 2.6em);
  z-index: 3;
  width: 23em;
}

/* ── Settings → AI ───────────────────────────────────── */

.settings {
  height: var(--fv-h);
  box-sizing: border-box;
  background: #fff;
  padding: 1.6em 2.4em;
  color: #1f1f1e;
}

.sh {
  margin: 0 0 0.8em;
  font-size: 1.25em;
  font-weight: 600;
}

.sr {
  display: grid;
  grid-template-columns: 9em minmax(0, 26em);
  align-items: center;
  gap: 1em;
  border-bottom: 1px solid rgb(0 0 0 / 0.08);
  padding: 0.7em 0;
}

.k {
  color: #5f5e5a;
}

.v {
  display: flex;
  align-items: center;
  gap: 0.6em;
}

.field,
.select {
  justify-content: space-between;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.54em;
  padding: 0.5em 0.7em;
}

.muted {
  color: #9a9893;
}

.vi {
  width: 1.15em;
  height: 1.15em;
  flex: none;
}

.tbtn {
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.54em;
  padding: 0.45em 0.9em;
  font-weight: 500;
  white-space: nowrap;
}

.ok {
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
  color: #3b6d11;
  white-space: nowrap;
}

.providers {
  margin: 1.2em 0 0;
  color: #9a9893;
}

/* ── Settings → AI → Pile Commander AI (PileAiSection.vue) ── */

.modes {
  display: inline-flex;
  gap: 0.2em;
  border-radius: 0.6em;
  background: rgb(0 0 0 / 0.05);
  padding: 0.2em;
}

.mode {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  border-radius: 0.45em;
  padding: 0.4em 0.8em;
  color: #5f5e5a;
  white-space: nowrap;
}

.mode.on {
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  color: #1f1f1e;
  font-weight: 500;
}

.mode-d {
  margin: 0.7em 0 1em;
  max-width: 40em;
  color: #9a9893;
}

.wallet {
  max-width: 46em;
  border: 1px solid rgb(0 0 0 / 0.08);
  border-radius: 0.8em;
  padding: 1em 1.3em;
}

.bal {
  display: flex;
  align-items: baseline;
  gap: 0.5em;
  margin: 0 0 0.5em;
}

.big {
  font-size: 2.4em;
  font-weight: 700;
  line-height: 1.1;
}

.unit {
  color: #5f5e5a;
}

.part {
  display: flex;
  justify-content: space-between;
  gap: 1em;
  padding: 0.35em 0;
}

.part span:first-child {
  color: #5f5e5a;
}

.lb {
  margin: 0.9em 0 0.5em;
  font-weight: 600;
}

.packs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
}

.packs .tbtn {
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
}

.custom {
  margin: 0.7em 0 0;
}

.link {
  color: #1f1f1e;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

/* ── Generate ideas: cards and the bar (IdeaGhosts.vue, IdeasBar.vue) ── */

.ghost {
  position: absolute;
  z-index: 2;
  display: flex;
  width: 16%;
  box-sizing: border-box;
  flex-direction: column;
  gap: 0.3em;
  border: 1.5px dashed rgb(33 130 248 / 0.6);
  border-radius: 0.77em;
  background: #f1f7ff;
  padding: 0.6em 0.77em 0.77em;
  box-shadow: 0 0 0 0.3em rgb(33 130 248 / 0.08), 0 0.9em 1.8em -1.2em rgb(33 130 248 / 0.7);
}

@media (prefers-reduced-motion: no-preference) {
  .ghost {
    animation: ghost-in 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.15) both;
    animation-delay: calc(var(--i) * 70ms);
  }
}

@keyframes ghost-in {
  from {
    opacity: 0;
    scale: 0.92;
  }
}

.ghost.off {
  opacity: 0.45;
  border-color: rgb(0 0 0 / 0.15);
  box-shadow: none;
}

.gh {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.gb {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
  border-radius: 99em;
  background: rgb(33 130 248 / 0.12);
  padding: 0.08em 0.54em;
  color: #2182f8;
  font-size: 0.85em;
  font-weight: 600;
}

.gbi {
  width: 0.92em;
  height: 0.92em;
}

.gc {
  display: grid;
  width: 1.23em;
  height: 1.23em;
  box-sizing: border-box;
  place-items: center;
  border: 1px solid rgb(0 0 0 / 0.25);
  border-radius: 0.3em;
  background: #fff;
  color: #fff;
}

.gc.on {
  border-color: #2182f8;
  background: #2182f8;
}

.gci {
  width: 0.92em;
  height: 0.92em;
}

.gt {
  margin: 0;
  font-weight: 600;
  line-height: 1.3;
}

.gx {
  margin: 0;
  color: #5f5e5a;
  font-size: 0.92em;
  line-height: 1.4;
}

.ibar {
  position: absolute;
  bottom: 0.7em;
  left: 50%;
  z-index: 3;
  display: flex;
  width: min(52em, 92%);
  box-sizing: border-box;
  align-items: center;
  gap: 0.77em;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 2em;
  background: #fff;
  padding: 0.46em 0.46em 0.46em 0.92em;
  box-shadow: 0 0.62em 1.85em rgb(0 0 0 / 0.1), 0 0.15em 0.46em rgb(0 0 0 / 0.06);
  translate: -50% 0;
}

.ifield {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 0.5em;
  color: #1f1f1e;
}

.ifi {
  width: 1.15em;
  height: 1.15em;
  flex: none;
  color: #9a9893;
}

.ib {
  display: inline-flex;
  height: 2.3em;
  align-items: center;
  gap: 0.35em;
  border-radius: 99em;
  padding: 0 1em;
  font-size: 0.92em;
  font-weight: 500;
  white-space: nowrap;
}

.ib.outline {
  border: 1px solid rgb(0 0 0 / 0.15);
}

.ib.primary {
  background: #2182f8;
  color: #fff;
}

/* ── Your agent: its terminal beside the app ─────────── */


.term {
  position: absolute;
  bottom: 0;
  left: -1.25rem;
  z-index: 6;
  width: min(23rem, 70%);
  overflow: hidden;
  border-radius: 12px;
  background: #16181d;
  box-shadow: 0 24px 60px -24px rgb(0 0 0 / 0.5);
  color: #d6d9e0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
}

/* On a phone the terminal would cover the app: it goes under the window */
@media (max-width: 760px) {
  .stage {
    padding-bottom: 0;
  }

  .term {
    position: relative;
    left: 0;
    width: auto;
    margin-top: 0.75rem;
  }
}

.tbar {
  display: flex;
  align-items: center;
  gap: 0.4em;
  border-bottom: 1px solid rgb(255 255 255 / 0.08);
  padding: 0.6em 0.8em;
}

.dot {
  width: 0.7em;
  height: 0.7em;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.2);
}

.tname {
  margin-left: 0.5em;
  color: rgb(255 255 255 / 0.6);
}

.tbody {
  padding: 0.8em 1em 1em;
  line-height: 1.5;
}

.tbody p {
  margin: 0 0 0.5em;
}

.pr {
  color: #9aa3b5;
}

.tool {
  color: #9aa3b5;
}

.bul {
  color: #6ee7a8;
}

.tool b {
  color: #fff;
  font-weight: 600;
}

.said {
  color: #fff;
}
</style>
