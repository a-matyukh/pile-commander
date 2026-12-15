<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { Icon } from '@iconify/vue'
import { intl_locale, t } from '@/i18n'
import { actions_for, credits_available, ledger_change, PLAN_CREDITS, plan_credits_now, type AiLedgerRow } from '@/services/ai/credits'
import { format_money } from '@/services/billing'
import { ai_signed_in } from '@/store/ai'
import { ai_wallet, buy_ai_pack, load_ai_wallet, record_ai_step } from '@/store/aiWallet'
import cloud_store from '@/store/cloud'
import { explorer_navigation } from '@/store/explorer/navigation'
import Button from '@/ui/kit/Button.vue'

/**
 * "Pile Commander AI" in the settings' AI tab: AI without a key, paid in
 * credits. The balance (the plan's month, then bought packs), how many
 * actions it is about, the pack to buy, and the last entries of the journal.
 * Read again when the window comes back, so a pack paid in another tab or
 * the system browser shows up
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
function pack_label(pack: { amount: number; currency: string; credits: number }): string {
	return t('pile_ai.buy', { price: format_money(pack.amount, pack.currency, intl_locale()), credits: number(pack.credits) })
}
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
	if (ai_signed_in.value) void load_ai_wallet()
}

onMounted(() => {
	if (ai_signed_in.value) record_ai_step('screen_opened')
	refresh()
	window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => window.removeEventListener('focus', refresh))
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

			<div class="buy">
				<p v-if="ai_wallet.packs.length || ai_wallet.custom" class="lb">{{ t('pile_ai.top_up') }}</p>
				<div v-if="ai_wallet.packs.length" class="packs">
					<Button
						v-for="pack in ai_wallet.packs"
						:key="pack.credits"
						icon="tabler:plus"
						:loading="ai_wallet.buying_what === pack.credits"
						:disabled="ai_wallet.buying"
						@click="buy_ai_pack(pack.credits)"
					>
						{{ pack_label(pack) }}
					</Button>
				</div>
				<p v-if="!ai_wallet.packs.length && !ai_wallet.custom" class="note">{{ t('pile_ai.not_on_sale') }}</p>
				<p v-if="ai_wallet.packs.length" class="note">
					{{ t('pile_ai.buy_d', { actions: number(actions_for(ai_wallet.packs[0].credits)), credits: number(ai_wallet.packs[0].credits) }) }}
				</p>
				<p v-if="ai_wallet.custom" class="custom">
					<button type="button" class="link" :disabled="ai_wallet.buying" @click="buy_ai_pack('custom')">{{ t('pile_ai.custom') }}</button>
					<span class="note">{{ custom_note }}</span>
				</p>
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
.cta,
.buy :deep(.btn) {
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
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.custom {
	display: flex;
	align-items: baseline;
	gap: 8px;
	margin: 0;
	flex-wrap: wrap;
}
.link {
	padding: 0;
	border: none;
	background: none;
	font: inherit;
	font-size: 13px;
	color: var(--text-accent);
	cursor: pointer;
}
.link:disabled {
	opacity: .5;
	cursor: default;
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
