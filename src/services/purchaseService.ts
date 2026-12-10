import { gameApi, PlayerSnapshot } from '../security/gameClient';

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
  {
    id: 'pack_small',
    title: 'بسته کوچک',
    subtitle: 'شروع سریع و باز کردن راهنماها',
    coins: 250,
    priceLabel: '۱۹,۰۰۰ تومان',
  },
  {
    id: 'pack_medium',
    title: 'بسته متوسط',
    subtitle: 'پرفروش‌ترین بسته ماجراجویان',
    coins: 750,
    priceLabel: '۳۹,۰۰۰ تومان',
    popular: true,
  },
  {
    id: 'pack_large',
    title: 'بسته بزرگ',
    subtitle: 'گنجینه ویژه مراحل استادانه',
    coins: 2000,
    priceLabel: '۶۹,۰۰۰ تومان',
  },
];

export interface NativeBillingResult {
  purchaseToken: string;
  orderId?: string;
  packageName?: string;
}

export interface NativeStoreBridge {
  purchaseProduct(
    productId: StorePackId,
    developerPayload: string
  ): Promise<NativeBillingResult>;
}

declare global {
  interface Window {
    AamozaBazaarBridge?: NativeStoreBridge;
    AamozaMyketBridge?: NativeStoreBridge;
  }
}

export interface PurchaseResult {
  success: boolean;
  productId: StorePackId;
  market: StoreMarket;
  awardedCoins: number;
  snapshot: PlayerSnapshot;
  message: string;
}

/**
 * Abstract IAP provider contract so Cafe Bazaar (Poolakey) or Myket IAP SDK bridges
 * can be swapped in without touching UI or game state logic.
 */
export interface PurchaseProvider {
  readonly market: StoreMarket;
  readonly displayLabel: string;
  purchase(productId: StorePackId): Promise<PurchaseResult>;
}

/**
 * Cafe Bazaar (Poolakey) Android WebView / Capacitor bridge adapter.
 */
export class CafeBazaarPurchaseProvider implements PurchaseProvider {
  public readonly market: StoreMarket = 'bazaar';
  public readonly displayLabel = 'پرداخت امن کافه‌بازار (Poolakey)';
  private readonly bridge: NativeStoreBridge;

  constructor(bridge: NativeStoreBridge) {
    this.bridge = bridge;
  }

  public async purchase(productId: StorePackId): Promise<PurchaseResult> {
    const intentToken = await gameApi.createPurchaseIntent(productId);
    const nativeReceipt = await this.bridge.purchaseProduct(productId, intentToken);
    if (!nativeReceipt?.purchaseToken) {
      throw new Error('رسید پرداخت کافه‌بازار دریافت نشد.');
    }

    const res = await gameApi.verifyPurchase({
      productId,
      market: this.market,
      intentToken,
      purchaseToken: nativeReceipt.purchaseToken,
      orderId: nativeReceipt.orderId,
      packageName: nativeReceipt.packageName,
    });

    return {
      success: true,
      productId,
      market: this.market,
      awardedCoins: res.awarded,
      snapshot: res.snapshot,
      message: `خرید از کافه‌بازار با موفقیت تایید شد (+${res.awarded} سکه).`,
    };
  }
}

/**
 * Myket IAB Android WebView / Capacitor bridge adapter.
 */
export class MyketPurchaseProvider implements PurchaseProvider {
  public readonly market: StoreMarket = 'myket';
  public readonly displayLabel = 'پرداخت امن مایکت (Myket IAP)';
  private readonly bridge: NativeStoreBridge;

  constructor(bridge: NativeStoreBridge) {
    this.bridge = bridge;
  }

  public async purchase(productId: StorePackId): Promise<PurchaseResult> {
    const intentToken = await gameApi.createPurchaseIntent(productId);
    const nativeReceipt = await this.bridge.purchaseProduct(productId, intentToken);
    if (!nativeReceipt?.purchaseToken) {
      throw new Error('رسید پرداخت مایکت دریافت نشد.');
    }

    const res = await gameApi.verifyPurchase({
      productId,
      market: this.market,
      intentToken,
      purchaseToken: nativeReceipt.purchaseToken,
      orderId: nativeReceipt.orderId,
      packageName: nativeReceipt.packageName,
    });

    return {
      success: true,
      productId,
      market: this.market,
      awardedCoins: res.awarded,
      snapshot: res.snapshot,
      message: `خرید از مایکت با موفقیت تایید شد (+${res.awarded} سکه).`,
    };
  }
}

/**
 * Default simulated checkout provider for web preview and pre-store builds.
 * Uses server-issued one-time intent tokens so coin awards remain tamper-resistant.
 */
export class SimulatedPurchaseProvider implements PurchaseProvider {
  public readonly market: StoreMarket = 'preview';
  public readonly displayLabel = 'پرداخت آزمایشی (آماده اتصال به بازار و مایکت)';

  public async purchase(productId: StorePackId): Promise<PurchaseResult> {
    const intentToken = await gameApi.createPurchaseIntent(productId);
    const res = await gameApi.verifyPurchase({
      productId,
      market: this.market,
      intentToken,
    });

    return {
      success: true,
      productId,
      market: this.market,
      awardedCoins: res.awarded,
      snapshot: res.snapshot,
      message: `خرید آزمایشی انجام شد (+${res.awarded} سکه).`,
    };
  }
}

export function detectPurchaseProvider(win: Partial<Window> | undefined = typeof window !== 'undefined' ? window : undefined): PurchaseProvider {
  if (win?.AamozaBazaarBridge) {
    return new CafeBazaarPurchaseProvider(win.AamozaBazaarBridge);
  }
  if (win?.AamozaMyketBridge) {
    return new MyketPurchaseProvider(win.AamozaMyketBridge);
  }
  return new SimulatedPurchaseProvider();
}

class PurchaseServiceManager {
  private provider: PurchaseProvider;

  constructor(initialProvider: PurchaseProvider) {
    this.provider = initialProvider;
  }

  public setProvider(nextProvider: PurchaseProvider): void {
    this.provider = nextProvider;
  }

  public getProviderInfo(): { market: StoreMarket; displayLabel: string } {
    return {
      market: this.provider.market,
      displayLabel: this.provider.displayLabel,
    };
  }

  public getPacks(): StorePack[] {
    return STORE_PACKS;
  }

  public async purchasePack(productId: StorePackId): Promise<PurchaseResult> {
    return this.provider.purchase(productId);
  }
}

export const purchaseService = new PurchaseServiceManager(detectPurchaseProvider());
