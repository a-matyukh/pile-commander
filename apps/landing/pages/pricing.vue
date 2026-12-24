<script setup lang="ts">
definePageMeta({ layout: "final" })

const { clientUrl, desktopAppLink } = useAppLinks();
const t = useT();
const p = computed(() => t.value.pricing);

/**
 * The page's copy of the grid (pile-commander-product, «Монетизация/План
 * запуска тарифов.md»). Polar holds the prices people pay and
 * private.plan_defaults the limits; change all three together.
 */
type Interval = "year" | "month";

/** Until Polar approves the account the paid buttons lead to sign-up */
const PAYMENTS_OPEN = true;

/** One file size on every paid plan (the plan's open question 1) */
const PAID_FILE = "1 GB";

/** Pile Commander AI credits on the cards: utils/aiCredits.ts (AI_CREDITS_OPEN) */

const interval = ref<Interval>("year");

/**
 * Every card names its room first, on a line of its own with the number in
 * bold, then "Everything in Pro" where a plan has it: the room is what the
 * plans differ in
 */
type Plan = {
  id: "pro" | "studio" | "max" | "ultra";
  name: string;
  month: number;
  year: number;
  storage: string;
  /** "Everything in Pro" */
  inherits?: boolean;
  /** Pro's own lines: the file size and the Hub */
  pro?: boolean;
};

/** What every cloud plan has: chips above the grid, so the cards list only what differs */
const everyPlan = computed(() => [
  { icon: "i-tabler-devices", text: p.value.everyPlan.devices },
  { icon: "i-tabler-refresh", text: p.value.everyPlan.sync },
  { icon: "i-tabler-users", text: p.value.everyPlan.people },
  { icon: "i-tabler-link", text: p.value.everyPlan.link },
]);

const locale = useLocale();
/** A size as the page's language writes it: "100 МБ" in Russian, "100 Mo" in
 *  French (Spanish and German write MB as English does) */
const size = (value: string) =>
  locale.value === "ru"
    ? value.replace("MB", "МБ").replace("GB", "ГБ").replace("TB", "ТБ")
    : locale.value === "fr"
      ? value.replace("MB", "Mo").replace("GB", "Go").replace("TB", "To")
      : value;

const free = computed(() => ({
  storage: size("100 MB"),
  feats: [fmt(p.value.filesUpTo, { size: size("25 MB") }), p.value.hubFree],
}));

const number = (value: number) => new Intl.NumberFormat(locale.value).format(value);

/** A plan's monthly AI credits, shown under its room: the number and "≈ N actions" */
function ai(plan: Plan) {
  if (!AI_CREDITS_OPEN) return null;
  const credits = AI_PLAN_CREDITS[plan.id];
  // "≈ N actions" rounded down to tens: a round number that still holds
  const actions = Math.floor(credits / CREDITS_PER_ACTION / 10) * 10;
  return { credits: number(credits), actions: fmt(p.value.aiActionsApprox, { actions: number(actions) }) };
}

/** The credit packs: the price, the credits and what they come to in actions */
const packs = computed(() =>
  AI_PACKS.map((pack) => ({
    price: `$${pack.usd}`,
    credits: fmt(p.value.aiTopUp.credits, { credits: number(pack.credits) }),
    actions: fmt(p.value.aiTopUp.actions, { actions: number(pack.credits / CREDITS_PER_ACTION) }),
  })),
);
/** The starter pack, first in the row: the app opens on its credits screen, after sign-in when needed */
const starter = computed(() => ({
  price: `$${AI_STARTER.usd}`,
  credits: fmt(p.value.aiTopUp.credits, { credits: number(AI_STARTER.credits) }),
  actions: fmt(p.value.aiTopUp.actions, { actions: number(AI_STARTER.credits / CREDITS_PER_ACTION) }),
  cta: fmt(p.value.aiTopUp.starterCta, { price: `$${AI_STARTER.usd}` }),
  href: `${clientUrl}/?credits=starter`,
}));
const perkIcons = ["i-lucide-infinity", "i-lucide-users", "i-lucide-layers"];
const perks = computed(() => p.value.aiTopUp.perks.map((x, i) => ({ ...x, icon: perkIcons[i]! })));
const faq = computed(() => (AI_CREDITS_OPEN ? [...p.value.faq, ...p.value.aiTopUp.faq] : p.value.faq));

/** A plan's lines after its room */
function feats(plan: Plan): string[] {
  const lines: string[] = [];
  if (plan.inherits) lines.push(p.value.everythingInPro);
  if (plan.pro) lines.push(fmt(p.value.filesUpTo, { size: size(PAID_FILE) }), p.value.hubUnlimited);
  return lines;
}

const paid: Plan[] = [
  {
    id: "pro",
    name: "Pro",
    month: 10,
    year: 96,
    storage: "50 GB",
    pro: true,
  },
  {
    id: "studio",
    name: "Studio",
    month: 16,
    year: 156,
    storage: "200 GB",
    inherits: true,
  },
  {
    id: "max",
    name: "Max",
    month: 24,
    year: 228,
    storage: "500 GB",
    inherits: true,
  },
];

/** Under the grid, a card of its own: the most room, not a fifth column */
const ultra: Plan = {
  id: "ultra",
  name: "Ultra",
  month: 36,
  year: 348,
  storage: "1 TB",
  inherits: true,
};

/** The big number: a month's price, for a year it is the year split by 12 */
function perMonth(plan: { month: number; year: number }) {
  return interval.value === "year" ? plan.year / 12 : plan.month;
}

function money(value: number) {
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
}

function billed(plan: { year: number }) {
  return interval.value === "year" ? fmt(p.value.billedYearly, { amount: `$${plan.year}` }) : p.value.billedMonthly;
}

/**
 * The web app with the plan and interval picked here: it opens Polar's
 * checkout, after sign-in when needed. Until paid plans open in the app, it
 * drops the two parameters and opens as before
 */
function paidHref(planId: string): string {
  return `${clientUrl}/?plan=${encodeURIComponent(planId)}&interval=${interval.value}`;
}

const noteIcons = ["i-lucide-user-check", "i-lucide-calendar-check", "i-lucide-undo-2", "i-lucide-shield-check"];
const notes = computed(() => p.value.notes.map((n, i) => ({ ...n, icon: noteIcons[i]! })));

useSeoMeta({
  title: () => p.value.metaTitle,
  description: () => p.value.metaDescription,
  ogTitle: () => p.value.ogTitle,
  ogDescription: () => p.value.ogDescription,
  ogImage: "/app-icon.png",
  twitterCard: "summary",
});
</script>

<template>
  <div class="lf-page">
    <div class="lf-wrap">
      <header class="head">
        <h1 class="rule">{{ p.rule }}</h1>

        <div class="split">
          <section class="half" aria-labelledby="local-title">
            <div class="half-top">
              <span class="ptile free"><UIcon name="i-tabler-device-desktop" class="pti" /></span>
              <span class="ptile free"><UIcon name="i-tabler-database" class="pti" /></span>
              <span class="tag free">{{ p.freeForever }}</span>
            </div>
            <h2 id="local-title" class="half-h">{{ p.localTitle }}</h2>
            <p class="half-b">{{ p.localText }}</p>
            <div class="half-acts">
              <NuxtLink v-bind="desktopAppLink" class="lf-btn lf-btn-sm lf-btn-secondary">
                <UIcon name="i-lucide-download" class="size-[1.05em]" />
                {{ p.download }}
              </NuxtLink>
              <a :href="clientUrl" target="_blank" rel="noopener noreferrer" class="lf-btn lf-btn-sm lf-btn-secondary">{{ p.webApp }}</a>
            </div>
          </section>
          <section class="half" aria-labelledby="cloud-tile-title">
            <div class="half-top">
              <span class="ptile paid"><UIcon name="i-tabler-cloud" class="pti" /></span>
              <span class="tag paid">{{ p.cloudFree }}</span>
            </div>
            <h2 id="cloud-tile-title" class="half-h">{{ p.cloudTitle }}</h2>
            <p class="half-b">{{ p.cloudText }}</p>
            <div class="half-acts">
              <a href="#plans" class="lf-btn lf-btn-sm lf-btn-secondary">
                {{ p.seePlans }}
                <UIcon name="i-lucide-arrow-down" class="size-[1.05em]" />
              </a>
            </div>
          </section>
        </div>
      </header>

      <section id="plans" class="cloud" aria-labelledby="cloud-title">
        <div class="cloud-head">
          <h2 id="cloud-title" class="cloud-h">{{ p.inCloudTitle }}</h2>
          <div class="every">
            <p id="every-label" class="every-label">{{ p.onAllPlans }}</p>
            <ul class="every-list" aria-labelledby="every-label">
              <li v-for="item in everyPlan" :key="item.text" class="every-chip">
                <UIcon :name="item.icon" class="every-i" />{{ item.text }}
              </li>
            </ul>
          </div>
          <fieldset class="toggle">
            <legend class="sr-only">{{ p.period }}</legend>
            <label :class="{ on: interval === 'year' }">
              <input v-model="interval" type="radio" name="interval" value="year">
              {{ p.yearly }} <span class="save">{{ p.save }}</span>
            </label>
            <label :class="{ on: interval === 'month' }">
              <input v-model="interval" type="radio" name="interval" value="month">
              {{ p.monthly }}
            </label>
          </fieldset>
          <p v-if="!PAYMENTS_OPEN" class="soon">
            <UIcon name="i-lucide-clock" class="soon-i" />
            {{ p.soon }}
          </p>
        </div>

        <div class="plans">
          <article class="lf-card plan">
            <p class="pname">{{ p.free }}</p>
            <p class="tagline">{{ p.freeTagline }}</p>
            <p class="price"><span class="amt">$0</span></p>
            <p class="lf-small per">{{ p.lasting }}</p>
            <a :href="clientUrl" target="_blank" rel="noopener noreferrer" class="lf-btn lf-btn-secondary cta">{{ p.webApp }}</a>
            <ul class="feats">
              <li class="room">
                <span class="room-chip"><UIcon name="i-tabler-cloud" class="room-i" />{{ free.storage }}</span>
                <span>{{ p.inTheCloud }}</span>
              </li>
              <li v-for="item in free.feats" :key="item">
                <UIcon name="i-lucide-check" class="ck" />
                <span>{{ item }}</span>
              </li>
            </ul>
          </article>

          <article v-for="plan in paid" :key="plan.id" class="lf-card plan">
            <p class="pname">{{ plan.name }}</p>
            <p class="tagline">{{ p.taglines[plan.id] }}</p>
            <p class="price">
              <span class="amt">{{ money(perMonth(plan)) }}</span>
              <span class="unit">{{ p.perMonth }}</span>
            </p>
            <p class="lf-small per">{{ billed(plan) }}</p>
            <a :href="paidHref(plan.id)" target="_blank" rel="noopener noreferrer" class="lf-btn lf-btn-primary cta">{{ fmt(p.get, { plan: plan.name }) }}</a>
            <ul class="feats">
              <li class="room">
                <span class="room-chip"><UIcon name="i-tabler-cloud" class="room-i" />{{ size(plan.storage) }}</span>
                <span>{{ p.inTheCloud }}</span>
              </li>
              <li v-if="ai(plan)" class="room ai">
                <span class="room-chip ai-chip"><UIcon name="i-tabler-sparkles" class="room-i" />{{ ai(plan)!.credits }}</span>
                <span>{{ p.aiCreditsLabel }}</span>
                <span class="ai-sub">{{ ai(plan)!.actions }}</span>
              </li>
              <li v-for="item in feats(plan)" :key="item">
                <UIcon name="i-lucide-check" class="ck" />
                <span>{{ item }}</span>
              </li>
            </ul>
          </article>
        </div>

        <article class="lf-card ultra">
          <div class="u-name">
            <p class="pname">{{ ultra.name }}</p>
            <p class="tagline">{{ p.taglines[ultra.id] }}</p>
          </div>
          <div class="u-price">
            <p class="price">
              <span class="amt">{{ money(perMonth(ultra)) }}</span>
              <span class="unit">{{ p.perMonth }}</span>
            </p>
            <p class="lf-small per">{{ billed(ultra) }}</p>
          </div>
          <ul class="feats">
            <li class="room">
              <span class="room-chip"><UIcon name="i-tabler-cloud" class="room-i" />{{ size(ultra.storage) }}</span>
              <span>{{ p.inTheCloud }}</span>
            </li>
            <li v-if="ai(ultra)" class="room ai">
              <span class="room-chip ai-chip"><UIcon name="i-tabler-sparkles" class="room-i" />{{ ai(ultra)!.credits }}</span>
              <span>{{ p.aiCreditsLabel }}</span>
              <span class="ai-sub">{{ ai(ultra)!.actions }}</span>
            </li>
            <li v-for="item in feats(ultra)" :key="item">
              <UIcon name="i-lucide-check" class="ck" />
              <span>{{ item }}</span>
            </li>
          </ul>
          <a :href="paidHref(ultra.id)" target="_blank" rel="noopener noreferrer" class="lf-btn lf-btn-primary cta">{{ fmt(p.get, { plan: ultra.name }) }}</a>
        </article>
      </section>

      <section v-if="AI_CREDITS_OPEN" class="lf-card topup" aria-labelledby="topup-title">
        <div class="tu-head">
          <span class="ptile paid"><UIcon name="i-tabler-sparkles" class="pti" /></span>
          <div>
            <h2 id="topup-title" class="tu-h">{{ p.aiTopUp.title }}</h2>
            <p class="tu-b">{{ p.aiTopUp.text }}</p>
          </div>
        </div>
        <div class="starter">
          <div class="st-text">
            <p class="st-h"><UIcon name="i-tabler-coffee" class="pack-i" />{{ p.aiTopUp.starter }}</p>
            <p class="st-line">
              <span class="pack-price">{{ starter.price }}</span>
              <span class="room-chip ai-chip"><UIcon name="i-tabler-sparkles" class="room-i" />{{ starter.credits }}</span>
              <span class="pack-actions">{{ starter.actions }}</span>
            </p>
            <p class="st-once">{{ p.aiTopUp.starterOnce }}</p>
          </div>
          <a :href="starter.href" target="_blank" rel="noopener noreferrer" class="lf-btn lf-btn-primary">{{ starter.cta }}</a>
        </div>
        <ul class="packs" :aria-label="p.aiTopUp.packs">
          <li v-for="pack in packs" :key="pack.price" class="pack">
            <span class="pack-price">{{ pack.price }}</span>
            <span class="room-chip ai-chip"><UIcon name="i-tabler-sparkles" class="room-i" />{{ pack.credits }}</span>
            <span class="pack-actions">{{ pack.actions }}</span>
          </li>
          <li class="pack custom">
            <span class="pack-price"><UIcon name="i-tabler-adjustments-horizontal" class="pack-i" />{{ p.aiTopUp.custom }}</span>
            <span class="pack-actions">{{ p.aiTopUp.customHint }}</span>
          </li>
        </ul>
        <ul class="perks">
          <li v-for="perk in perks" :key="perk.title" class="perk">
            <span class="nic"><UIcon :name="perk.icon" class="nii" /></span>
            <span>
              <span class="nt">{{ perk.title }}</span>
              <span class="nb">{{ perk.body }}</span>
            </span>
          </li>
        </ul>
        <p class="tu-where">{{ p.aiTopUp.where }}</p>
      </section>

      <ul class="notes">
        <li v-for="note in notes" :key="note.title" class="note">
          <span class="nic"><UIcon :name="note.icon" class="nii" /></span>
          <span>
            <span class="nt">{{ note.title }}</span>
            <span class="nb">{{ note.body }}</span>
          </span>
        </li>
      </ul>

      <section class="faq" aria-labelledby="faq-title">
        <h2 id="faq-title" class="faq-h">{{ p.questions }}</h2>
        <details v-for="item in faq" :key="item.q" class="qa">
          <summary>
            <span>{{ item.q }}</span>
            <UIcon name="i-lucide-chevron-down" class="chev" />
          </summary>
          <p>{{ item.a }}</p>
        </details>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lf-page {
  --free-bg: rgb(22 163 74 / 0.1);
  --free-ink: #15803d;
  --paid-bg: rgb(36 83 255 / 0.08);
  --paid-ink: var(--lf-accent);
}

/* The header: one line of the rule, then two tiles — free and the cloud */
.head {
  max-width: 60rem;
  margin: 0 auto;
  text-align: center;
}

.rule {
  margin: 0;
  color: var(--lf-ink);
  font-size: clamp(1.0625rem, 1.6vw, 1.25rem);
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.45;
  text-wrap: balance;
}

.split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 1.75rem;
  text-align: left;
}

@media (max-width: 700px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.half {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--lf-line-strong);
  border-radius: 12px;
  background: var(--lf-surface);
  padding: 1.25rem;
}

.half-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.half-top .tag {
  margin-left: auto;
}

.ptile {
  display: inline-grid;
  width: 2.75rem;
  height: 2.75rem;
  flex: none;
  place-items: center;
  border-radius: 10px;
}

.ptile.free {
  background: var(--free-bg);
  color: var(--free-ink);
}

.ptile.paid {
  background: var(--paid-bg);
  color: var(--paid-ink);
}

.pti {
  width: 1.4rem;
  height: 1.4rem;
}

.tag {
  display: inline-block;
  border-radius: 99em;
  padding: 0.15rem 0.6rem;
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
}

.tag.free {
  background: var(--free-bg);
  color: var(--free-ink);
}

.tag.paid {
  background: var(--paid-bg);
  color: var(--paid-ink);
}

.half-h {
  margin: 1rem 0 0;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.half-b {
  flex: 1;
  margin: 0.35rem 0 0;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  line-height: 1.5;
}

.half-acts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
}

/* The cloud: its title, what every plan has, Yearly / Monthly, and the note
   while payments are not open yet */
.cloud-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: clamp(2.75rem, 5vw, 3.75rem) auto 1.5rem;
  text-align: center;
}

.cloud-h {
  margin: 0;
  font-size: clamp(1.75rem, 3vw, 2.25rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.1;
}

/* What every cloud plan has: "On all plans", then white chips with an
   accent icon each; the label goes above the chips when they wrap */
.every {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 0.75rem;
  width: 100%;
  max-width: 72rem;
  margin: 1.25rem 0 0;
}

.every-label {
  margin: 0;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  font-weight: 600;
}

.every-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.every-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 99em;
  background: var(--lf-surface);
  padding: 0.35rem 0.85rem 0.35rem 0.7rem;
  color: var(--lf-ink);
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.3;
}

.every-i {
  width: 1.05rem;
  height: 1.05rem;
  flex: none;
  color: var(--lf-accent);
}

.toggle {
  display: inline-flex;
  margin: 1.5rem 0 0;
  border: 1px solid var(--lf-line-strong);
  border-radius: 999px;
  background: var(--lf-surface);
  padding: 0.25rem;
}

.toggle label {
  display: inline-flex;
  min-height: 2.25rem;
  align-items: center;
  gap: 0.4rem;
  border-radius: 999px;
  padding: 0 1rem;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.toggle label.on {
  background: var(--lf-ink);
  color: #fff;
}

.toggle label:has(input:focus-visible) {
  outline: 2px solid var(--lf-accent);
  outline-offset: 2px;
}

.toggle input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.save {
  border-radius: 99em;
  background: rgb(36 83 255 / 0.1);
  padding: 0.05rem 0.45rem;
  color: var(--lf-accent);
  font-size: 0.75rem;
  font-weight: 600;
}

.toggle label.on .save {
  background: rgb(255 255 255 / 0.18);
  color: #fff;
}

.soon {
  display: inline-flex;
  align-items: flex-start;
  gap: 0.5rem;
  max-width: 40rem;
  margin: 0.875rem 0 0;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  line-height: 1.45;
  text-align: left;
}

.soon-i {
  width: 1.05rem;
  height: 1.05rem;
  flex: none;
  margin-top: 0.15rem;
  color: var(--lf-accent);
}

/* Four cards; two by two on a tablet, one column on a phone */
.plans {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
  max-width: 72rem;
  margin-inline: auto;
}

@media (max-width: 1080px) {
  .plans {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .plans {
    grid-template-columns: minmax(0, 1fr);
  }
}

.plan {
  display: flex;
  flex-direction: column;
}

.pname {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.tagline {
  margin: 0.2rem 0 0;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
}

.price {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  margin: 1.25rem 0 0.15rem;
}

.amt {
  font-size: 2.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.unit {
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  font-weight: 500;
}

.per {
  min-height: 1.3em;
}

.cta {
  margin-top: 1.25rem;
}

.feats {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 0.65rem;
  margin: 1.25rem 0 0;
  border-top: 1px solid var(--lf-line);
  padding: 1.25rem 0 0;
  list-style: none;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  line-height: 1.45;
}

.feats li {
  display: flex;
  gap: 0.55rem;
}

.ck {
  width: 1.1rem;
  height: 1.1rem;
  flex: none;
  margin-top: 0.1rem;
  color: var(--lf-accent);
}

/* The room of a plan: the amount with the cloud on a blue chip, the words
   right after it */
.room {
  align-items: center;
  gap: 0.4rem;
}

.room-chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.35rem;
  border-radius: 999px;
  background: var(--paid-bg);
  padding: 0.25rem 0.7rem 0.25rem 0.55rem;
  color: var(--paid-ink);
  font-size: 1.0625rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
  line-height: 1.25;
  white-space: nowrap;
}

.room-i {
  width: 1.05rem;
  height: 1.05rem;
}

/* Ultra: a white card under the grid, its parts in the grid's four columns */
.ultra {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  gap: 1rem;
  max-width: 72rem;
  margin: 1rem auto 0;
}

.ultra .price {
  margin-top: 0;
}

.ultra .feats {
  margin: 0;
  border-top: 0;
  padding: 0;
}

.ultra .cta {
  margin-top: 0;
}

@media (max-width: 1080px) {
  .ultra {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 1.25rem;
  }
}

@media (max-width: 600px) {
  .ultra {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .ultra .price {
    margin-top: 1.25rem;
  }

  .ultra .cta {
    margin-top: 1.25rem;
  }

  .ultra .feats {
    order: 1;
    margin-top: 1.25rem;
    border-top: 1px solid var(--lf-line);
    padding-top: 1.25rem;
  }
}

/* The AI credits of a plan: the number on a blue-violet chip like the room,
   "≈ N actions" under it */
.ai {
  flex-wrap: wrap;
}

.ai-chip {
  background: linear-gradient(135deg, rgb(36 83 255 / 0.1), rgb(139 92 246 / 0.16));
}

.ai-sub {
  flex-basis: 100%;
  margin-top: -0.3rem;
  color: var(--lf-ink-3);
  font-size: 0.875rem;
}

/* Top-up: a white card under the plans, the packs in a row */
.topup {
  max-width: 72rem;
  margin: clamp(2.5rem, 5vw, 3.5rem) auto 0;
  background:
    radial-gradient(60rem 14rem at 0% 0%, rgb(139 92 246 / 0.07), transparent 70%),
    var(--lf-surface);
}

.tu-head {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}

.tu-h {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.tu-b {
  max-width: 46rem;
  margin: 0.4rem 0 0;
  color: var(--lf-ink-2);
  line-height: 1.5;
}

/* The starter pack: the one card here with a button */
.starter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2rem;
  margin: 1.5rem 0 0;
  border: 1px solid rgb(139 92 246 / 0.35);
  border-radius: 12px;
  background: rgb(139 92 246 / 0.05);
  padding: 1.25rem;
}

.st-text {
  display: flex;
  flex: 1 1 20rem;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
}

.st-text p {
  margin: 0;
}

.st-h {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
}

.st-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.9rem;
}

.st-once {
  color: var(--lf-ink-3);
  font-size: 0.875rem;
}

.packs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}

@media (max-width: 1080px) {
  .packs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .packs {
    grid-template-columns: minmax(0, 1fr);
  }
}

.pack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  border: 1px solid var(--lf-line-strong);
  border-radius: 12px;
  background: var(--lf-surface);
  padding: 1.1rem 1.25rem;
}

.pack-price {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 2rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.pack.custom {
  justify-content: center;
  border-style: dashed;
  background: transparent;
}

.pack.custom .pack-price {
  font-size: 1.25rem;
  letter-spacing: -0.01em;
}

.pack-i {
  width: 1.4rem;
  height: 1.4rem;
  color: var(--lf-accent);
}

.pack-actions {
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
}

.perks {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.25rem;
  margin: 1.5rem 0 0;
  border-top: 1px solid var(--lf-line);
  padding: 1.5rem 0 0;
  list-style: none;
}

@media (max-width: 800px) {
  .perks {
    grid-template-columns: minmax(0, 1fr);
  }
}

.perk {
  display: flex;
  gap: 0.875rem;
}

.tu-where {
  margin: 1.25rem 0 0;
  color: var(--lf-ink-3);
  font-size: 0.875rem;
}

/* The notes: as the landing's facts, an icon tile and two lines */
.notes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.5rem;
  max-width: 72rem;
  margin: clamp(2.5rem, 5vw, 3.5rem) auto 0;
  padding: 0;
  list-style: none;
}

@media (max-width: 1080px) {
  .notes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .notes {
    grid-template-columns: minmax(0, 1fr);
  }
}

.note {
  display: flex;
  gap: 0.875rem;
}

.nic {
  display: grid;
  width: 2.25rem;
  height: 2.25rem;
  flex: none;
  place-items: center;
  border: 1px solid var(--lf-line-strong);
  border-radius: 8px;
  background: var(--lf-surface);
}

.nii {
  width: 1.15rem;
  height: 1.15rem;
}

.nt {
  display: block;
  font-weight: 600;
}

.nb {
  display: block;
  margin-top: 0.2rem;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  line-height: 1.5;
}

/* Questions: one white card of rows that open */
.faq {
  max-width: 46rem;
  margin: clamp(3rem, 6vw, 4.5rem) auto 0;
}

.faq-h {
  margin: 0 0 1rem;
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-align: center;
}

.qa {
  border: 1px solid var(--lf-line-strong);
  border-bottom-width: 0;
  background: var(--lf-surface);
}

.qa:first-of-type {
  border-radius: 12px 12px 0 0;
}

.qa:last-of-type {
  border-bottom-width: 1px;
  border-radius: 0 0 12px 12px;
}

.qa summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.25rem;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}

.qa summary::-webkit-details-marker {
  display: none;
}

.qa summary:focus-visible {
  outline: 2px solid var(--lf-accent);
  outline-offset: -2px;
}

.chev {
  width: 1.1rem;
  height: 1.1rem;
  flex: none;
  color: var(--lf-ink-3);
  transition: transform 0.15s ease;
}

.qa[open] .chev {
  transform: rotate(180deg);
}

.qa p {
  margin: 0;
  padding: 0 1.25rem 1.1rem;
  color: var(--lf-ink-2);
  font-size: 0.9375rem;
  line-height: 1.55;
}

@media (prefers-reduced-motion: reduce) {
  .toggle label,
  .chev {
    transition: none;
  }
}
</style>
