import { INITIAL_COINS, HINT_COSTS, WEEKLY_REWARDS, BONUS_WORD_REWARD, BONUS_WORD_CAP_PER_LEVEL, MAX_REWARDED_ADS_PER_DAY } from '../data/economy';
import { Capacitor } from '@capacitor/core';
import {
  ClockDriftDetector,
  SealedInt,
  unwrapSignedCache,
  wrapSignedCache,
} from './antiTamper';
import {
  TOTAL_LEVELS,
  getDailyChallengeLevel,
  getLevel,
} from '../data/levelEngine';
import { normalizePersian, splitPersianLetters } from '../data/persianLexicon';

const OFFLINE_CACHE_KEY = 'aamoza_offline_snap_v1';
const OFFLINE_BONUS_CLAIMS_KEY = 'aamoza_offline_bonus_claims_v1';

class ApiResponseError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiResponseError';
  }
}

function isApiResponseError(error: unknown): error is ApiResponseError {
  return error instanceof ApiResponseError;
}

export interface PlayerSnapshot {
  playerName: string;
  coins: number;
  unlockedLevel: number;
  levelStars: Record<string, number>;
  totalWordsFound: number;
  totalBonusFound: number;
  dailyChallengesCompleted: string[];
  weeklyDay: number;
  lastWeeklyClaimDate: string;
  adsRemainingToday: number;
  serverTimestamp: number;
  integrityToken: string;
}

const DEFAULT_SNAPSHOT: PlayerSnapshot = {
  playerName: 'ماجراجو',
  coins: INITIAL_COINS,
  unlockedLevel: 1,
  levelStars: {},
  totalWordsFound: 0,
  totalBonusFound: 0,
  dailyChallengesCompleted: [],
  weeklyDay: 0,
  lastWeeklyClaimDate: '',
  adsRemainingToday: MAX_REWARDED_ADS_PER_DAY,
  serverTimestamp: Date.now(),
  integrityToken: '',
};


class GameApiClient {
  // Held strictly in JS memory (never written to localStorage)
  private sessionToken = '';
  private sealedCoins = new SealedInt(120);
  private sealedUnlocked = new SealedInt(1);
  private latestSnapshot: PlayerSnapshot = { ...DEFAULT_SNAPSHOT };
  public readonly clockGuard = new ClockDriftDetector();

  private async refreshSessionToken(): Promise<boolean> {
    try {
      const res = await fetch('/api/session/init', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AamozaClient',
        },
        credentials: 'include',
        body: '{}',
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { sessionToken: string; snapshot: PlayerSnapshot };
      if (data?.sessionToken) {
        this.sessionToken = data.sessionToken;
      }
      if (data?.snapshot) {
        this.syncSealed(data.snapshot);
      }
      return true;
    } catch {
      return false;
    }
  }

  private async request<T>(
    path: string,
    body?: Record<string, unknown>,
    allowReauth = true
  ): Promise<T> {
    // Native APK is deliberately offline-first until a trusted backend is provisioned.
    // All gameplay mutations use the bounded local fallback; never make internet requests.
    if (Capacitor.isNativePlatform()) {
      throw new Error('Native offline mode: server API intentionally unavailable.');
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'AamozaClient',
    };
    if (this.sessionToken) {
      headers.Authorization = `Bearer ${this.sessionToken}`;
    }

    const res = await fetch(path, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body ?? {}),
    });

    if (res.status === 401 && allowReauth && path !== '/api/session/init') {
      const refreshed = await this.refreshSessionToken();
      if (refreshed) {
        return this.request<T>(path, body, false);
      }
    }

    const data = await res.json();
    if (!res.ok) {
      if (data?.snapshot) {
        this.syncSealed(data.snapshot as PlayerSnapshot);
      }
      throw new ApiResponseError(data?.error || 'خطا در ارتباط با سرور بازی', res.status);
    }
    if (data?.snapshot) {
      this.syncSealed(data.snapshot as PlayerSnapshot);
    }
    return data as T;
  }

  private syncSealed(snapshot: PlayerSnapshot): void {
    this.latestSnapshot = snapshot;
    this.sealedCoins.set(snapshot.coins);
    this.sealedUnlocked.set(snapshot.unlockedLevel);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          OFFLINE_CACHE_KEY,
          wrapSignedCache(snapshot, 'offline_snap')
        );
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  private getWorkingSnapshot(): PlayerSnapshot {
    return this.getCachedOfflineSnapshot() ?? this.latestSnapshot;
  }

  public getCachedOfflineSnapshot(): PlayerSnapshot | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      const res = unwrapSignedCache<PlayerSnapshot>(raw, 'offline_snap');
      return res.ok ? res.data : null;
    } catch {
      return null;
    }
  }

  public getVerifiedCoins(): number {
    return this.sealedCoins.get();
  }

  public getVerifiedUnlockedLevel(): number {
    return this.sealedUnlocked.get();
  }

  public async initSession(): Promise<PlayerSnapshot> {
    try {
      const data = await this.request<{ sessionToken: string; snapshot: PlayerSnapshot }>(
        '/api/session/init'
      );
      this.sessionToken = data.sessionToken;
      this.clockGuard.reset();
      return data.snapshot;
    } catch (err) {
      const cached = this.getCachedOfflineSnapshot();
      if (cached) {
        this.syncSealed(cached);
        return cached;
      }
      throw err;
    }
  }

  public async startLevel(levelId: number, isDaily = false): Promise<string> {
    this.clockGuard.reset();
    try {
      const data = await this.request<{ levelNonce: string }>('/api/level/start', {
        levelId,
        isDaily,
      });
      return data.levelNonce;
    } catch (err) {
      if (isApiResponseError(err)) throw err;
      return `local_${levelId}_${Date.now()}`;
    }
  }

  public async claimBonusWord(
    levelId: number,
    word: string,
    isDaily = false,
    dailyDate?: string
  ): Promise<{ awarded: number; snapshot: PlayerSnapshot }> {
    try {
      return await this.request('/api/bonus/reward', {
        levelId,
        word,
        isDaily,
        dailyDate,
      });
    } catch (err) {
      if (isApiResponseError(err)) throw err;
      const snap = { ...this.getWorkingSnapshot() };
      const key = isDaily ? `daily:${dailyDate ?? new Date().toISOString().slice(0, 10)}` : `level:${levelId}`;
      let claims: Record<string, string[]> = {};
      try {
        claims = JSON.parse(window.localStorage.getItem(OFFLINE_BONUS_CLAIMS_KEY) || '{}');
      } catch {
        claims = {};
      }
      const list = Array.isArray(claims[key]) ? claims[key] : [];
      const normalized = normalizePersian(word);
      if (list.includes(normalized) || list.length >= BONUS_WORD_CAP_PER_LEVEL) return { awarded: 0, snapshot: snap };
      list.push(normalized);
      claims[key] = list;
      try { window.localStorage.setItem(OFFLINE_BONUS_CLAIMS_KEY, JSON.stringify(claims)); } catch { /* storage may be unavailable */ }
      snap.coins += BONUS_WORD_REWARD;
      snap.totalBonusFound += 1;
      snap.serverTimestamp = Date.now();
      this.syncSealed(snap);
      return { awarded: BONUS_WORD_REWARD, snapshot: snap };
    }
  }

  public async completeLevel(params: {
    levelId: number;
    foundAnswers: string[];
    nonce: string;
    hintsUsed: number;
    isDaily?: boolean;
    dailyDate?: string;
  }): Promise<{ earnedCoins: number; stars: number; snapshot: PlayerSnapshot }> {
    try {
      return await this.request('/api/level/complete', params);
    } catch (err) {
      if (isApiResponseError(err)) throw err;
      // Local-only fallback allows offline play; it is not server-verified.
      const dateKey = params.dailyDate ?? new Date().toISOString().slice(0, 10);
      const level = params.isDaily
        ? getDailyChallengeLevel(dateKey)
        : getLevel(params.levelId);
      const submittedNormSet = new Set(
        params.foundAnswers.map((w) => normalizePersian(w))
      );
      const allMatched = level.answers.every((ans) =>
        submittedNormSet.has(normalizePersian(ans))
      );
      if (!allMatched) {
        throw new Error('تمام واژه‌های مرحله هنوز پیدا نشده‌اند.');
      }

      const snap = {
        ...this.getWorkingSnapshot(),
        levelStars: { ...this.getWorkingSnapshot().levelStars },
        dailyChallengesCompleted: [...this.getWorkingSnapshot().dailyChallengesCompleted],
      };
      const stars = params.hintsUsed === 0 ? 3 : params.hintsUsed === 1 ? 2 : 1;
      let earnedCoins = 0;

      if (params.isDaily) {
        if (!snap.dailyChallengesCompleted.includes(dateKey)) {
          snap.dailyChallengesCompleted.push(dateKey);
          earnedCoins = level.rewardCoins;
        } else {
          earnedCoins = 0;
        }
      } else {
        const key = String(params.levelId);
        const prevStars = snap.levelStars[key] ?? 0;
        const isFirstClear = prevStars === 0;
        snap.levelStars[key] = Math.max(prevStars, stars);
        if (params.levelId === snap.unlockedLevel && snap.unlockedLevel < TOTAL_LEVELS) {
          snap.unlockedLevel = params.levelId + 1;
        }
        earnedCoins = isFirstClear ? level.rewardCoins : 0;
      }

      snap.coins += earnedCoins;
      snap.totalWordsFound += level.answers.length;
      snap.serverTimestamp = Date.now();
      this.syncSealed(snap);
      return { earnedCoins, stars, snapshot: snap };
    }
  }

  public async useHint(params: {
    hintType: 'letter' | 'word' | 'shuffle';
    levelId: number;
    foundAnswers: string[];
    revealedIndices: Record<string, number[]>;
    isDaily?: boolean;
    dailyDate?: string;
  }): Promise<{
    cost: number;
    answerIndex?: number;
    letterIndex?: number;
    letter?: string;
    revealedWord?: string;
    snapshot: PlayerSnapshot;
  }> {
    try {
      return await this.request('/api/hint/use', params);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (isApiResponseError(err) || msg.includes('سکه کافی') || msg.includes('پیدا شده‌اند') || msg.includes('باقی نمانده')) {
        throw err;
      }
      const cost = HINT_COSTS[params.hintType];
      const snap = { ...this.getWorkingSnapshot() };
      if (snap.coins < cost) {
        throw new Error('سکه کافی ندارید.');
      }
      const dateKey = params.dailyDate ?? new Date().toISOString().slice(0, 10);
      const level = params.isDaily
        ? getDailyChallengeLevel(dateKey)
        : getLevel(params.levelId);
      const foundSet = new Set(params.foundAnswers.map((w) => normalizePersian(w)));

      if (params.hintType === 'shuffle') {
        snap.coins -= cost;
        this.syncSealed(snap);
        return { cost, snapshot: snap };
      }

      const unsolved = level.answers
        .map((ans, idx) => ({ ans, idx }))
        .filter(({ ans }) => !foundSet.has(normalizePersian(ans)));
      if (unsolved.length === 0) {
        throw new Error('همه کلمات پیدا شده‌اند.');
      }

      if (params.hintType === 'word') {
        snap.coins -= cost;
        this.syncSealed(snap);
        return {
          cost,
          revealedWord: unsolved[0].ans,
          answerIndex: unsolved[0].idx,
          snapshot: snap,
        };
      }

      for (const candidate of unsolved) {
        const letters = splitPersianLetters(candidate.ans);
        const revealed = new Set(params.revealedIndices[String(candidate.idx)] ?? []);
        const pos = letters.findIndex((_, i) => !revealed.has(i));
        if (pos !== -1) {
          snap.coins -= cost;
          this.syncSealed(snap);
          return {
            cost,
            answerIndex: candidate.idx,
            letterIndex: pos,
            letter: letters[pos],
            snapshot: snap,
          };
        }
      }
      throw new Error('حرف پنهانی برای نمایش باقی نمانده است.');
    }
  }

  public async startRewardedAd(): Promise<string> {
    const data = await this.request<{ adToken: string }>('/api/ad/start');
    return data.adToken;
  }

  public async claimRewardedAd(
    adToken: string
  ): Promise<{ awarded: number; snapshot: PlayerSnapshot }> {
    return this.request('/api/ad/claim', { adToken });
  }

  public async claimDailyReward(): Promise<{
    awarded: number;
    day: number;
    snapshot: PlayerSnapshot;
  }> {
    try {
      return await this.request('/api/daily/claim');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (isApiResponseError(err) || msg.includes('قبلاً دریافت')) throw err;
      const today = new Date().toISOString().slice(0, 10);
      const snap = { ...this.getWorkingSnapshot() };
      if (snap.lastWeeklyClaimDate === today) {
        throw new Error('پاداش امروز قبلاً دریافت شده است.');
      }
      const nextIdx = snap.weeklyDay % 7;
      const awarded = WEEKLY_REWARDS[nextIdx];
      snap.weeklyDay = nextIdx + 1;
      snap.lastWeeklyClaimDate = today;
      snap.coins += awarded;
      this.syncSealed(snap);
      return { awarded, day: snap.weeklyDay, snapshot: snap };
    }
  }

  public async updatePlayerName(name: string): Promise<{ snapshot: PlayerSnapshot }> {
    try {
      return await this.request('/api/profile/name', { name });
    } catch (err) {
      if (isApiResponseError(err)) throw err;
      const cleaned = name.trim().replace(/[<>/"'`]/g, '').slice(0, 24);
      if (cleaned.length < 2) {
        throw new Error('نام باید حداقل ۲ حرف باشد.');
      }
      const snap = { ...this.getWorkingSnapshot(), playerName: cleaned };
      this.syncSealed(snap);
      return { snapshot: snap };
    }
  }

  public async createPurchaseIntent(productId: string): Promise<string> {
    const data = await this.request<{ intentToken: string }>('/api/purchase/intent', {
      productId,
    });
    return data.intentToken;
  }

  public async verifyPurchase(params: {
    productId: string;
    market: 'bazaar' | 'myket' | 'preview';
    intentToken?: string;
    purchaseToken?: string;
    orderId?: string;
    packageName?: string;
  }): Promise<{ awarded: number; snapshot: PlayerSnapshot }> {
    return this.request('/api/purchase/verify', params);
  }
}

export const gameApi = new GameApiClient();
