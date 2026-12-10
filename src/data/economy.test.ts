import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_COINS, HINT_COSTS, WEEKLY_REWARDS, DAILY_CHALLENGE_REWARD,
  BONUS_WORD_REWARD, BONUS_WORD_CAP_PER_LEVEL, REWARDED_AD_COINS,
  MAX_REWARDED_ADS_PER_DAY, calculateLevelReward,
} from './economy';

test('coin economy keeps ordinary level rewards low and predictable', () => {
  assert.equal(INITIAL_COINS, 80);
  assert.deepEqual(HINT_COSTS, { letter: 12, shuffle: 18, word: 45 });
  assert.equal(calculateLevelReward(1, 2), 10);
  assert.equal(calculateLevelReward(9, 6), 10);
  assert.equal(calculateLevelReward(10, 2), 15);
  assert.equal(calculateLevelReward(10, 6), 15);
  assert.equal(calculateLevelReward(100, 4), 15);
  assert.equal(DAILY_CHALLENGE_REWARD, 25);
  assert.deepEqual(WEEKLY_REWARDS, [8, 10, 12, 15, 18, 22, 35]);
  assert.equal(WEEKLY_REWARDS.reduce((sum, value) => sum + value, 0), 120);
  assert.equal(BONUS_WORD_REWARD, 1);
  assert.equal(BONUS_WORD_CAP_PER_LEVEL, 10);
  assert.equal(REWARDED_AD_COINS, 15);
  assert.equal(MAX_REWARDED_ADS_PER_DAY, 3);
});
