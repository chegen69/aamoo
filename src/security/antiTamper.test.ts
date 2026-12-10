import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ClockDriftDetector,
  SealedInt,
  TamperDetectedError,
  unwrapSignedCache,
  wrapSignedCache,
} from './antiTamper';

test('SealedInt hides raw integer values and rejects memory corruption', () => {
  const coins = new SealedInt(1250);
  assert.equal(coins.get(), 1250);

  coins.set(1300);
  assert.equal(coins.get(), 1300);

  // Simulate RAM/memory tamper on internal encoded field
  (coins as unknown as { encoded: number }).encoded ^= 0x1234;
  assert.throws(() => coins.get(), TamperDetectedError);
});

test('wrapSignedCache and unwrapSignedCache detect localStorage tampering', () => {
  const raw = wrapSignedCache({ musicOn: true, volume: 0.7 }, 'settings');
  const valid = unwrapSignedCache<{ musicOn: boolean; volume: number }>(raw, 'settings');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.volume, 0.7);
  }

  // Tamper with payload
  const tampered = raw.replace('0.7', '999');
  const result = unwrapSignedCache(tampered, 'settings');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.tampered, true);
  }
});

test('ClockDriftDetector initializes cleanly', () => {
  const detector = new ClockDriftDetector();
  const check = detector.checkAnomaly();
  assert.equal(check.anomalous, false);
});
