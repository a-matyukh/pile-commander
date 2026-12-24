<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { Icon } from '@iconify/vue'
import { intl_locale, t } from '@/i18n'
import { actions_for, credits_available, ledger_change, PLAN_CREDITS, plan_credits_now, type AiLedgerRow } from '@/services/ai/credits'
import { format_money } from '@/services/billing'
import { ai_signed_in } from '@/store/ai'
import { ai_wallet, buy_ai_pack, clear_ai_purchase_notes, record_ai_step, refresh_ai_wallet, starter_offer } from '@/store/aiWallet'
import cloud_store from '@/store/cloud'
import { explorer_navigation } from '@/store/explorer/navigation'
import Button from '@/ui/kit/Button.vue'

/**
 * "Pile Commander AI" in the settings' AI tab: AI without a key, paid in
 * credits. The balance (the plan's month, then bought packs), how many
 * actions it is about, the pack to buy, and the last entries of the journal.
 * Read again when the window comes back, so a pack paid in another tab or
 * the system browser shows up. The starter pack comes first for an account
 * that never bought credits, and is gone after any purchase
 */

const number = (value: number) => new Intl.NumberFormat(intl_locale()).format(value)
const date = (value: string) => new Intl.DateTimeFormat(intl_locale(), { day: 'numeric', month: 'long' }).format(new Date(value))
const date_time = (value: string) => new Intl.DateTimeFormat(intl_locale(), {
	day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
}).format(new Date(value))

const plan = computed(() => cloud_store.billing?.plan ?? 'free')
const available = computed(() => credits_available(ai_wallet.wallet))
const plan_now = computed(() => plan_credits_now(ai_wallet.wallet))
const plan_month = computed(() => PLAN_CREDITS[plan.value] ?? 0)
const custom_note = computed(() => {
	const custom = ai_wallet.custom
	if (!custom) return null
	// what a dollar brings, and the smallest amount Polar takes
	return t('pile_ai.custom_d', {
		credits: number(Math.round(custom.credits_per_cent * 100)),
		min: format_money(custom.min_amount, custom.currency, intl_locale()),
	})
})

function row_label(row: AiLedgerRow): string {
	return t(`pile_ai.ledger.${row.kind}`)
}

function row_amount(row: AiLedgerRow): string {
	const change = ledger_change(row)
	if (row.kind === 'free_use') return t('pile_ai.ledger.free_amount', { credits: number(row.credits) })
	return change > 0 ? `+${number(change)}` : number(change)
}

function refresh() {
	if (ai_signed_in.value) void refresh_ai_wallet()
}

onMounted(() => {
	if (ai_signed_in.value) record_ai_step('screen_opened')
	refresh()
	window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => {
	window.removeEventListener('focus', refresh)
	clear_ai_purchase_notes()
})
watch(ai_signed_in, refresh)
</script>

<template>
	<div class="pile">
		<p class="note">{{ t('pile_ai.intro') }}</p>

		<template v-if="!ai_signed_in">
			<p class="title">{{ t('pile_ai.sign_in_title') }}</p>
			<p class="note">{{ t('pile_ai.sign_in_d') }}</p>
			<Button icon="tabler:user" class="cta" @click="explorer_navigation.open_page('account')">{{ t('pile_ai.sign_in') }}</Button>
		</template>

		<p v-else-if="ai_wallet.unavailable && !ai_wallet.wallet" class="note">{{ t('pile_ai.unavailable') }}</p>

		<p v-else-if="!ai_wallet.wallet" class="note">{{ t('pile_ai.loading') }}</p>

		<template v-else-if="ai_wallet.access === 'free'">
			<div class="balance">
				<Icon icon="lucide:sparkles" class="spark" />
				<p class="title">{{ t('pile_ai.free_title') }}</p>
			</div>
			<p class="note">{{ t('pile_ai.free_d') }}</p>
		</template>

		<template v-else-if="ai_wallet.wallet">
			<div class="balance">
				<p class="big">{{ number(available) }}</p>
				<p class="unit">{{ t('pile_ai.credits_actions', { actions: number(actions_for(available)) }) }}</p>
			</div>
			<ul class="parts">
				<li v-if="plan_month > 0 || plan_now > 0">
					<span>{{ plan_month > 0 ? t('pile_ai.plan_part', { plan: plan.charAt(0).toUpperCase() + plan.slice(1) }) : t('pile_ai.plan_left') }}</span>
					<span>
						{{ number(plan_now) }}<template v-if="plan_month > 0"> / {{ number(plan_month) }}</template>
						<template v-if="ai_wallet.wallet.plan_credits_until && plan_now > 0">{{ ` · ${t('pile_ai.until', { date: date(ai_wallet.wallet.plan_credits_until) })}` }}</template>
					</span>
				</li>
				<li>
					<span>{{ t('pile_ai.pack_part') }}</span>
					<span>{{ number(ai_wallet.wallet.pack_credits) }}</span>
				</li>
			</ul>
			<p v-if="plan_month === 0" class="note">{{ t('pile_ai.plans_hint', { pro: number(PLAN_CREDITS.pro), actions: number(actions_for(PLAN_CREDITS.pro)) }) }}</p>

			<p v-if="ai_wallet.just_bought" class="landed" role="status">
				<Icon icon="tabler:circle-check" class="landed-i" />{{ t('pile_ai.just_bought', { credits: number(ai_wallet.just_bought) }) }}
			</p>
			<p v-else-if="ai_wallet.awaiting" class="note" role="status">{{ t('pile_ai.awaiting') }}</p>

			<div class="buy">
				<p v-if="ai_wallet.packs.length || ai_wallet.custom || starter_offer" class="lb top">
					{{ t('pile_ai.top_up') }}
					<span class="never"><Icon icon="lucide:infinity" class="never-i" />{{ t('pile_ai.pack_never') }}</span>
				</p>
				<div v-if="ai_wallet.packs.length || ai_wallet.custom || starter_offer" class="packs">
					<button
						v-if="starter_offer"
						type="button"
						class="pack starter"
						:class="{ busy: ai_wallet.buying_what === 'starter' }"
						:disabled="ai_wallet.buying"
						@click="buy_ai_pack('starter')"
					>
						<span class="starter-row">
							<span class="price">{{ format_money(starter_offer.amount, starter_offer.currency, intl_locale()) }}</span>
							<span class="credits"><Icon icon="lucide:sparkles" class="spark-s" />{{ t('pile_ai.pack_credits', { credits: number(starter_offer.credits) }) }}</span>
							<span class="acts">{{ t('pile_ai.pack_actions', { actions: number(actions_for(starter_offer.credits)) }) }}</span>
						</span>
						<span class="starter-t"><Icon icon="tabler:coffee" class="own-i" />{{ t('pile_ai.starter') }}</span>
						<span class="acts">{{ t('pile_ai.starter_once') }}</span>
					</button>
					<button
						v-for="pack in ai_wallet.packs"
						:key="pack.credits"
						type="button"
						class="pack"
						:class="{ busy: ai_wallet.buying_what === pack.credits }"
						:disabled="ai_wallet.buying"
						@click="buy_ai_pack(pack.credits)"
					>
						<span class="price">{{ format_money(pack.amount, pack.currency, intl_locale()) }}</span>
						<span class="credits"><Icon icon="lucide:sparkles" class="spark-s" />{{ t('pile_ai.pack_credits', { credits: number(pack.credits) }) }}</span>
						<span class="acts">{{ t('pile_ai.pack_actions', { actions: number(actions_for(pack.credits)) }) }}</span>
					</button>
					<button
						v-if="ai_wallet.custom"
						type="button"
						class="pack own"
						:class="{ busy: ai_wallet.buying_what === 'custom' }"
						:disabled="ai_wallet.buying"
						@click="buy_ai_pack('custom')"
					>
						<span class="price own-t"><Icon icon="tabler:adjustments-horizontal" class="own-i" />{{ t('pile_ai.custom') }}</span>
						<span class="acts">{{ t('pile_ai.pack_from', { min: format_money(ai_wallet.custom.min_amount, ai_wallet.custom.currency, intl_locale()) }) }}</span>
					</button>
				</div>
				<p v-if="!ai_wallet.packs.length && !ai_wallet.custom && !starter_offer" class="note">{{ t('pile_ai.not_on_sale') }}</p>
				<p v-if="ai_wallet.custom" class="note">{{ custom_note }}</p>
				<p v-if="ai_wallet.starter_used" class="note" role="status">{{ t('pile_ai.starter_used') }}</p>
				<p v-if="ai_wallet.buy_failed" class="err">{{ t('pile_ai.buy_failed') }}</p>
			</div>

			<div v-if="ai_wallet.ledger.length" class="ledger">
				<p class="lb">{{ t('pile_ai.ledger.title') }}</p>
				<ul>
					<li v-for="row in ai_wallet.ledger" :key="row.id">
						<span class="when">{{ date_time(row.created_at) }}</span>
						<span class="what">{{ row_label(row) }}</span>
						<span class="amount" :class="{ plus: ledger_change(row) > 0 }">{{ row_amount(row) }}</span>
					</li>
				</ul>
			</div>
		</template>
	</div>
</template>

<style scoped>
.pile {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 14px 16px;
}
.note,
.err {
	margin: 0;
	font-size: 12px;
	line-height: 1.5;
	color: var(--text-muted);
}
.err {
	color: var(--text-danger);
}
.title {
	margin: 0;
	font-weight: 500;
}
.cta {
	align-self: flex-start;
}
.balance {
	display: flex;
	align-items: baseline;
	gap: 8px;
}
.big {
	margin: 0;
	font-size: 28px;
	font-weight: 600;
	letter-spacing: -0.01em;
	font-variant-numeric: tabular-nums;
}
.unit {
	margin: 0;
	color: var(--text-secondary);
}
.spark {
	font-size: 18px;
	color: var(--text-accent);
	align-self: center;
}
.parts,
.ledger ul {
	margin: 0;
	padding: 0;
	list-style: none;
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.parts li,
.ledger li {
	display: flex;
	justify-content: space-between;
	gap: 12px;
	font-size: 13px;
	font-variant-numeric: tabular-nums;
}
.parts li span:first-child {
	color: var(--text-secondary);
}
.packs {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
	gap: 8px;
}
.pack {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 4px;
	padding: 12px 14px;
	border: 0.5px solid var(--border);
	border-radius: 12px;
	background: var(--bg-primary, transparent);
	font: inherit;
	color: inherit;
	text-align: left;
	cursor: pointer;
	transition: border-color .15s, box-shadow .15s, transform .15s;
}
.pack:hover:not(:disabled) {
	border-color: var(--text-accent);
	box-shadow: 0 2px 10px color-mix(in srgb, var(--text-accent) 14%, transparent);
}
.pack:active:not(:disabled) {
	transform: translateY(1px);
}
.pack:disabled {
	opacity: .55;
	cursor: default;
}
.pack.busy {
	opacity: 1;
	border-color: var(--text-accent);
}
.price {
	font-size: 22px;
	font-weight: 600;
	letter-spacing: -0.02em;
	line-height: 1.15;
	font-variant-numeric: tabular-nums;
}
.credits {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	padding: 2px 9px 2px 7px;
	border-radius: 99px;
	background: color-mix(in srgb, var(--text-accent) 12%, transparent);
	color: var(--text-accent);
	font-size: 12px;
	font-weight: 600;
	font-variant-numeric: tabular-nums;
}
.spark-s {
	font-size: 13px;
}
.acts {
	font-size: 12px;
	color: var(--text-muted);
}
.pack.starter {
	grid-column: 1 / -1;
	border-color: color-mix(in srgb, var(--text-accent) 45%, transparent);
	background: color-mix(in srgb, var(--text-accent) 5%, transparent);
}
.starter-row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 10px;
}
.starter-t {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font-size: 13px;
	font-weight: 500;
}
.landed {
	display: flex;
	align-items: center;
	gap: 8px;
	margin: 0;
	padding: 10px 12px;
	border-radius: 10px;
	background: color-mix(in srgb, var(--text-success) 12%, transparent);
	font-size: 13px;
	line-height: 1.4;
}
.landed-i {
	flex: none;
	font-size: 18px;
	color: var(--text-success);
}
.pack.own {
	grid-column: 1 / -1;
	flex-direction: row;
	align-items: center;
	justify-content: space-between;
	border-style: dashed;
}
.own-t {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font-size: 15px;
	letter-spacing: 0;
}
.own-i {
	font-size: 18px;
	color: var(--text-accent);
}
.buy {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding-top: 4px;
}
.ledger {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding-top: 8px;
	border-top: 0.5px solid var(--border);
}
.lb.top {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 4px 12px;
}
.never {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	color: var(--text-secondary);
}
.never-i {
	font-size: 14px;
	color: var(--text-accent);
}
.lb {
	margin: 0;
	font-size: 12px;
	color: var(--text-muted);
}
.ledger li {
	font-size: 12px;
}
.when {
	color: var(--text-muted);
	min-width: 110px;
}
.what {
	flex: 1;
	min-width: 0;
}
.amount.plus {
	color: var(--text-success);
}
.explorer.lg .note,
.explorer.lg .err,
.explorer.lg .ledger li {
	font-size: 13px;
}
</style>
