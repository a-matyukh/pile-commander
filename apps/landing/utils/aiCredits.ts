/**
 * Pile Commander AI credits on the site: the pricing cards and the lines of
 * the Terms and Privacy about them (pile-commander-product «Разработка/ИИ —
 * кредиты»). Flip together with PILE_AI_LAUNCHED in
 * apps/client/src/store/ai.ts, on launch day, and change the `updated` date
 * of /terms and /privacy then
 */
export const AI_CREDITS_OPEN = false;

/** The monthly allowance of each paid plan (private.ai_plan_credits) */
export const AI_PLAN_CREDITS = { pro: 4500, studio: 7000, max: 11500, ultra: 18000 } as const;

/** Credits a typical action costs (apps/client/src/services/ai/credits.ts) */
export const CREDITS_PER_ACTION = 8;
