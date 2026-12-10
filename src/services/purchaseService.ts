import type { PlayerSnapshot } from '../security/gameClient';

export type StorePackId = 'pack_small' | 'pack_medium' | 'pack_large';
export type StoreMarket = 'bazaar' | 'myket' | 'preview';

export interface StorePack {
  id: StorePackId;
  title: string;
  subtitle: string;
  coins: number;
  priceLabel: string;
  popular?: boolean;
}

export const STORE_PACKS: StorePack[] = [
  { id: 'pack_small', title: 'بسته کوچک', subtitle: 'شروع سریع و باز کردن راهنماها', coins: 250, priceLabel: '۱۹,۰۰۰ تومان' },
  { id: 'pack_medium', title: 'بسته متوسط', subtitle: 'پرفروش‌ترین بسته ماجراجویان', coins: 750, priceLabel: '۳۹,۰۰۰ تومان', popular: true },
  { id: 'pack_large', title: 'بسته بزرگ', subtitle: 'گنجینه ویژه مراحل استادانه', coins: 2000, priceLabel: '۶۹,۰۰۰ تومان' },
];

export interface PurchaseResult {
  success: boolean;
  productId: StorePackId;
  market: StoreMarket;
  awardedCoins: number;
  snapshot: PlayerSnapshot;
  message: string;
}

export interface PurchaseProvider {
  readonly market: StoreMarket;
  readonly displayLabel: string;
  readonly available: boolean;
  purchase(productId: StorePackId): Promise<PurchaseResult>;
}

/**
 * Fail-closed placeholder. No native billing SDK and no trusted receipt verifier
 * are shipped in this source tree yet. Never simulate a payment or mint coins.
 */
export class UnavailablePurchaseProvider implements PurchaseProvider {
  public readonly market: StoreMarket = 'preview';
  public readonly displayLabel = 'خرید درون‌برنامه‌ای هنوز به SDK و تایید رسید متصل نشده است';
  public readonly available = false;

  public async purchase(_productId: StorePackId): Promise<PurchaseResult> {
    throw new Error('خرید سکه در این نسخه فعال نیست؛ پرداخت آزمایشی انجام نمی‌شود.');
  }
}

class PurchaseServiceManager {
  private readonly provider: PurchaseProvider = new UnavailablePurchaseProvider();

  public getProviderInfo(): { market: StoreMarket; displayLabel: string; available: boolean } {
    return { market: this.provider.market, displayLabel: this.provider.displayLabel, available: this.provider.available };
  }

  public getPacks(): StorePack[] {
    return STORE_PACKS.map((pack) => ({ ...pack }));
  }

  public purchasePack(productId: StorePackId): Promise<PurchaseResult> {
    return this.provider.purchase(productId);
  }
}

export const purchaseService = new PurchaseServiceManager();
