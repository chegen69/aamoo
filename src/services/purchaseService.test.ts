import test from 'node:test';
import assert from 'node:assert/strict';
import { UnavailablePurchaseProvider, purchaseService } from './purchaseService';

test('store catalog is present but payment is disabled rather than simulated', async () => {
  const packs = purchaseService.getPacks();
  assert.equal(packs.length, 3);
  assert.equal(packs[0].id, 'pack_small');
  assert.equal(packs[0].coins, 250);
  assert.equal(purchaseService.getProviderInfo().available, false);
  assert.equal(purchaseService.getProviderInfo().market, 'preview');
  await assert.rejects(
    purchaseService.purchasePack('pack_small'),
    /خرید سکه در این نسخه فعال نیست/
  );
});

test('unconfigured provider never awards virtual coins', async () => {
  const provider = new UnavailablePurchaseProvider();
  assert.equal(provider.available, false);
  await assert.rejects(provider.purchase('pack_large'));
});
