<!-- What the app shows for an AI action, drawn after apps/client/src/ui/ai
     (BulkRenameDialog.vue, SortDialog.vue, SummaryDialog.vue on the kit's
     Modal, aiDialog.css, AiReachBadge.vue) with the app's own strings
     (i18n en.ts: bulk_rename, ai_sort, summary). An agent's plan opens in
     the same dialog, titled with the agent's name and its reason.
     Over the whole window: a dim layer and the dialog in its middle.
     Sizes are em of the window (13px in the app). -->
<script setup lang="ts">
defineProps<{ kind: "summarize" | "rename" | "sort" | "agent" }>();

const t = useT();
const d = computed(() => t.value.ai.dialog);

/** The files as they are named now; the new names come from i18n */
const renameFrom = [
  { from: "IMG_2041.jpg", on: true },
  { from: "IMG_2057.jpg", on: true },
  { from: "photo (3).jpg", on: true },
  { from: "DSC_0192.jpg", on: true },
  { from: "New note 3.md", on: false },
];
const renames = computed(() => renameFrom.map((r, i) => ({ ...r, to: d.value.renames[i]! })));

const groups = computed(() => [
  { name: d.value.photos, isNew: true, files: ["sea-horizon.jpg", "jellyfish.jpg"] },
  { name: d.value.fruit, isNew: true, files: ["lemon-tea.jpg", "raspberries.jpg"] },
  { name: t.value.folder.references, isNew: false, files: [t.value.folder.moodFile] },
]);
</script>

<template>
  <div class="ov" aria-hidden="true">
    <div class="dlg">
      <!-- ── Summarize this folder ───────────────────── -->
      <template v-if="kind === 'summarize'">
        <p class="dt">{{ fmt(d.summaryTitle, { name: t.folder.name }) }}</p>
        <p class="dd">{{ d.items8 }}</p>
        <div class="st"><span class="badge"><UIcon name="i-tabler-lock" class="bi" />{{ d.thisComputer }}</span></div>
        <div class="pv">
          <p>
            <template v-for="(part, i) in d.summaryLead.split('{title}')" :key="i"><b v-if="i > 0">{{ t.folder.title }}</b>{{ part }}</template>
          </p>
          <ul>
            <li v-for="point in d.summaryPoints" :key="point">{{ point }}</li>
          </ul>
        </div>
        <div class="ft">
          <span class="aside">{{ d.summaryFooter }}</span>
          <span class="btn">{{ d.discard }}</span>
          <span class="btn primary">{{ d.addNote }}</span>
        </div>
      </template>

      <!-- ── Rename files by content ─────────────────── -->
      <template v-else-if="kind === 'rename'">
        <p class="dt">{{ d.renameTitle }}</p>
        <p class="dd">{{ d.items5 }}</p>
        <div class="st">
          <span class="badge"><UIcon name="i-tabler-lock" class="bi" />{{ d.thisComputer }}</span>
          <span>{{ d.renameHint }}</span>
        </div>
        <ul class="list">
          <li v-for="r in renames" :key="r.from" class="row">
            <span class="cb" :class="{ on: r.on }"><UIcon v-if="r.on" name="i-tabler-check" class="cbi" /></span>
            <span class="cell muted">{{ r.from }}</span>
            <UIcon name="i-tabler-arrow-right" class="ai" />
            <span class="cell" :class="{ struck: !r.on }">{{ r.to }}</span>
          </li>
        </ul>
        <div class="ft">
          <span class="aside">{{ d.toRename }}</span>
          <span class="btn">{{ t.ai.cancel }}</span>
          <span class="btn primary">{{ d.rename4 }}</span>
        </div>
      </template>

      <!-- ── Sort into folders: the model's plan, or an agent's ── -->
      <template v-else>
        <p class="dt">{{ kind === 'agent' ? "Claude Code" : fmt(d.sortTitle, { name: t.folder.name }) }}</p>
        <p class="dd">{{ kind === 'agent' ? d.agentReason : d.items8 }}</p>
        <div v-if="kind === 'sort'" class="st"><span class="badge"><UIcon name="i-tabler-lock" class="bi" />{{ d.thisComputer }}</span></div>
        <p class="hint">{{ d.sortHint }}</p>
        <ul class="cards">
          <li v-for="g in groups" :key="g.name" class="card">
            <div class="row head">
              <span class="cb on"><UIcon name="i-tabler-check" class="cbi" /></span>
              <UIcon name="i-tabler-folder" class="ai" />
              <span class="cell gname">{{ g.name }}</span>
              <span class="tag" :class="{ new: g.isNew }">{{ g.isNew ? d.tagNew : d.tagExists }}</span>
            </div>
            <div v-for="f in g.files" :key="f" class="row sub">
              <span class="cb on"><UIcon name="i-tabler-check" class="cbi" /></span>
              <UIcon name="i-tabler-file" class="ai" />
              <span class="cell">{{ f }}</span>
            </div>
          </li>
        </ul>
        <div class="ft">
          <span class="aside">{{ d.toMove }}</span>
          <span class="btn">{{ t.ai.cancel }}</span>
          <span class="btn primary">{{ d.sort5 }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* Modal.vue: a dim layer and the dialog */
.ov {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 0.28);
}

.dlg {
  display: flex;
  width: min(49em, 90%);
  box-sizing: border-box;
  flex-direction: column;
  gap: 0.77em;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.92em;
  background: #fff;
  padding: 1.38em 1.38em 1.23em;
  box-shadow: 0 1.5em 3.8em rgb(0 0 0 / 0.18);
  color: #1f1f1e;
}

.dt {
  margin: 0;
  font-size: 1.15em;
  font-weight: 500;
}

.dd {
  margin: -0.3em 0 0.15em;
  color: #5f5e5a;
  font-size: 0.92em;
}

.st {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.62em;
  color: #5f5e5a;
  font-size: 0.92em;
}

/* AiReachBadge.vue, a model on this computer */
.badge {
  display: inline-flex;
  height: 1.7em;
  align-items: center;
  gap: 0.3em;
  border-radius: 0.46em;
  background: #eaf3de;
  padding: 0 0.62em;
  color: #3b6d11;
  font-weight: 500;
}

.bi {
  width: 1.15em;
  height: 1.15em;
}

.hint {
  margin: 0;
  color: #5f5e5a;
  font-size: 0.92em;
}

/* The summary, as a note will show it */
.pv {
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.62em;
  padding: 0.92em;
  line-height: 1.5;
}

.pv p {
  margin: 0 0 0.4em;
}

.pv ul {
  margin: 0;
  padding-left: 1.2em;
  list-style: disc;
}

/* aiDialog.css: a list with thin rules, 34px rows */
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.62em;
}

.list > li + li {
  border-top: 1px solid rgb(0 0 0 / 0.08);
}

.row {
  display: flex;
  min-height: 2.6em;
  align-items: center;
  gap: 0.62em;
  padding: 0.3em 0.77em;
}

.cell {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.muted {
  color: #5f5e5a;
}

.struck {
  color: #9a9893;
  text-decoration: line-through;
}

.ai {
  width: 1.15em;
  height: 1.15em;
  flex: none;
  color: #9a9893;
}

/* Checkbox.vue */
.cb {
  display: grid;
  width: 1.38em;
  height: 1.38em;
  flex: none;
  box-sizing: border-box;
  place-items: center;
  border: 1px solid rgb(0 0 0 / 0.36);
  border-radius: 0.38em;
  background: #fff;
  color: #fff;
}

.cb.on {
  border-color: #378add;
  background: #378add;
}

.cbi {
  width: 1.05em;
  height: 1.05em;
}

.cards {
  display: flex;
  flex-direction: column;
  gap: 0.62em;
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  overflow: hidden;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.62em;
}

.row.head {
  background: #f8f8f7;
}

.row.sub {
  min-height: 2em;
  padding-left: 2.6em;
}

.gname {
  font-weight: 500;
}

.tag {
  flex: none;
  border-radius: 0.46em;
  background: #f8f8f7;
  padding: 0.08em 0.54em;
  color: #5f5e5a;
  font-size: 0.85em;
  font-weight: 500;
}

.tag.new {
  background: #e6f1fb;
  color: #185fa5;
}

/* The footer: what will change on the left, the buttons on the right */
.ft {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.62em;
  margin-top: 0.46em;
}

.aside {
  flex: 1 1 auto;
  color: #5f5e5a;
  font-size: 0.92em;
}

/* Button.vue: 32px, 7px corners; the primary one dark */
.btn {
  display: inline-flex;
  height: 2.46em;
  align-items: center;
  border: 1px solid rgb(0 0 0 / 0.15);
  border-radius: 0.54em;
  background: #fff;
  padding: 0 1.08em;
  font-weight: 500;
  white-space: nowrap;
}

.btn.primary {
  border-color: transparent;
  background: #1f1f1e;
  color: #fff;
}
</style>
