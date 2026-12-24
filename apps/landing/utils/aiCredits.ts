/**
 * Pile Commander AI credits on the site: the pricing cards and the lines of
 * the Terms and Privacy about them (pile-commander-product «Разработка/ИИ —
 * кредиты»). Flip together with PILE_AI_LAUNCHED in
 * apps/client/src/store/ai.ts, on launch day, and change the `updated` date
 * of /terms and /privacy then
 */
export const AI_CREDITS_OPEN = true;

/** The monthly allowance of each paid plan (private.ai_plan_credits) */
export const AI_PLAN_CREDITS = { pro: 4500, studio: 7000, max: 11500, ultra: 18000 } as const;

/** Credits a typical action costs (apps/client/src/services/ai/credits.ts) */
export const CREDITS_PER_ACTION = 4;

/**
 * The credit packs on sale (POLAR_AI_PACKS on the backend; 1 000 credits a
 * dollar, one-time, never expire). The prices live in Polar: change them
 * here together
 */
export const AI_PACKS = [
  { usd: 5, credits: 5000 },
  { usd: 15, credits: 15000 },
  { usd: 30, credits: 30000 },
] as const;

/**
 * The starter pack (POLAR_AI_STARTER on the backend): one-time, once per
 * account, only before any other credits purchase. The app decides who sees
 * it; the site only says it exists
 */
export const AI_STARTER = { usd: 2, credits: 1500 } as const;
