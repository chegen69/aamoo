import { gameApi, PlayerSnapshot } from '../security/gameClient';

export type AdNetworkName = 'tapsell' | 'adivery' | 'preview';

export interface NativeRewardedAdBridge {
  readonly network: 'tapsell' | 'adivery';
  showRewardedAd(adToken: string): Promise<{ completed: boolean; adReceiptId?: string }>;
}

declare global {
  interface Window {
    AamozaAdBridge?: NativeRewardedAdBridge;
  }
}

class RewardedAdService {
  public getNetworkInfo(): { network: AdNetworkName; label: string } {
    if (typeof window !== 'undefined' && window.AamozaAdBridge) {
      const net = window.AamozaAdBridge.network;
      return {
        network: net,
        label: net === 'tapsell' ? 'تبلیغ تپسل' : 'تبلیغ ادیوری',
      };
    }
    return {
      network: 'preview',
      label: 'آماده اتصال به تپسل و ادیوری',
    };
  }

  public hasNativeBridge(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AamozaAdBridge);
  }

  public async playNativeRewardedAd(): Promise<{ awarded: number; snapshot: PlayerSnapshot } | null> {
    if (typeof window === 'undefined' || !window.AamozaAdBridge) {
      return null;
    }
    const adToken = await gameApi.startRewardedAd();
    const res = await window.AamozaAdBridge.showRewardedAd(adToken);
    if (!res.completed) {
      throw new Error('پخش تبلیغ کامل نشد.');
    }
    return gameApi.claimRewardedAd(adToken);
  }
}

export const adService = new RewardedAdService();
