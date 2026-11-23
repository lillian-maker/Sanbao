/**
 * PM02 follow-up (ADR-0531/0534): upstream-scoped package identities for the Tier-0
 * preinstalled plugins. These literals may not live under `src/product/` — the
 * product boundary gate bans the `@deepseek-ai/` token there — so the product
 * projection imports them from this domain module instead of restating them.
 */
export const DSH_EXPERIMENTAL_TRANSLATOR = '@deepseek-ai/dsh-experimental-translator'
export const DSH_OFFICE_KIT = '@deepseek-ai/dsh-office-kit'
export const DSH_SKILL_OFFICE = '@deepseek-ai/dsh-skill-office'
export const DSH_TOOL_OFFICE = '@deepseek-ai/dsh-tool-office'
