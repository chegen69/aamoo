/** Shared, intentionally conservative coin economy. Keep client/server values in one source. */
export const INITIAL_COINS = 80;

export const HINT_COSTS = {
  letter: 12,
  shuffle: 18,
  word: 45,
} as const;

export const WEEKLY_REWARDS = [8, 10, 12, 15, 18, 22, 35] as const;
export const DAILY_CHALLENGE_REWARD = 25;
export const BONUS_WORD_REWARD = 1;
export const BONUS_WORD_CAP_PER_LEVEL = 10;
export const REWARDED_AD_COINS = 15;
export const MAX_REWARDED_ADS_PER_DAY = 3;

/**
 * First-time level clear: 10 coins.
 * Every tenth level grants a small 5-coin milestone bonus.
 * Answer count no longer inflates rewards, keeping the long-term economy predictable.
 */
export function calculateLevelReward(levelId: number, _answerCount: number): number {
  return 10 + (levelId % 10 === 0 ? 5 : 0);
}
