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

export function calculateLevelReward(levelId: number, answerCount: number): number {
  const base = 14 + Math.min(16, Math.max(0, Math.floor(answerCount)) * 3);
  return base + (levelId % 10 === 0 ? 15 : 0);
}
