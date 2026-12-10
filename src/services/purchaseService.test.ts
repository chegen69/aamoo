import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CafeBazaarPurchaseProvider,
  MyketPurchaseProvider,
  PurchaseProvider,
  SimulatedPurchaseProvider,
  detectPurchaseProvider,
  purchaseService,
} from './purchaseService';
import type { PlayerSnapshot } from '../security/gameClient';

test('PurchaseService exposes packs and supports swapping in a Cafe Bazaar / Myket provider', async () => {
  const packs = purchaseService.getPacks();
  assert.equal(packs.length, 3);
  assert.equal(packs[0].id, 'pack_small');

  const mockSnapshot: PlayerSnapshot = {
    playerName: 'تست',
    coins: 370,
    unlockedLevel: 1,
    levelStars: {},
    totalWordsFound: 0,
    totalBonusFound: 0,
    dailyChallengesCompleted: [],
    weeklyDay: 0,
    lastWeeklyClaimDate: '',
    adsRemainingToday: 10,
    serverTimestamp: 1,
    integrityToken: '',
  };

  const mockBazaarProvider: PurchaseProvider = {
    market: 'bazaar',
    displayLabel: 'کافه‌بازار',
    async purchase(productId) {
      return {
        success: true,
        productId,
        market: 'bazaar',
        awardedCoins: 250,
        snapshot: mockSnapshot,
        message: 'خرید از کافه‌بازار انجام شد',
      };
    },
  };

  purchaseService.setProvider(mockBazaarProvider);
  assert.equal(purchaseService.getProviderInfo().market, 'bazaar');

  const res = await purchaseService.purchasePack('pack_small');
  assert.equal(res.success, true);
  assert.equal(res.market, 'bazaar');
  assert.equal(res.awardedCoins, 250);

  // Restore default simulated provider
  purchaseService.setProvider(new SimulatedPurchaseProvider());
  assert.equal(purchaseService.getProviderInfo().market, 'preview');
});

test('detectPurchaseProvider auto-selects Cafe Bazaar, Myket, or Simulated fallback cleanly', () => {
  const dummyBridge = {
    async purchaseProduct() {
      return { purchaseToken: 'tok_123456' };
    },
  };

  const bazaarProvider = detectPurchaseProvider({ AamozaBazaarBridge: dummyBridge });
  assert.ok(bazaarProvider instanceof CafeBazaarPurchaseProvider);
  assert.equal(bazaarProvider.market, 'bazaar');

  const myketProvider = detectPurchaseProvider({ AamozaMyketBridge: dummyBridge });
  assert.ok(myketProvider instanceof MyketPurchaseProvider);
  assert.equal(myketProvider.market, 'myket');

  const previewProvider = detectPurchaseProvider({});
  assert.ok(previewProvider instanceof SimulatedPurchaseProvider);
  assert.equal(previewProvider.market, 'preview');
});
