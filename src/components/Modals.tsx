import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  Home,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Video,
  X,
} from 'lucide-react';
import { TOTAL_LEVELS } from '../data/levelEngine';
import { toPersianDigits } from '../data/persianLexicon';
import { getDailyProverb } from '../data/persianMeanings';
import { AudioSettings, soundEngine } from '../audio/soundEngine';
import { adService } from '../services/adService';
import {
  purchaseService,
  StorePackId,
} from '../services/purchaseService';
import { gameApi, PlayerSnapshot } from '../security/gameClient';
import { CoinIcon, PlayerAvatarBadge, TreasureChestBadge } from './PersianArtwork';

export function VictoryModal({
  levelId,
  earnedCoins,
  stars,
  bonusCount,
  bestCombo,
  isDaily,
  dailyDateKey,
  onNextLevel,
  onBackHome,
}: {
  levelId: number;
  earnedCoins: number;
  stars: number;
  bonusCount: number;
  bestCombo?: number;
  isDaily: boolean;
  dailyDateKey?: string;
  onNextLevel: () => void;
  onBackHome: () => void;
}) {
  const proverb = getDailyProverb(dailyDateKey ?? new Date().toISOString().slice(0, 10));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="تکمیل مرحله"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-6 text-center shadow-2xl animate-aamoza-pop">
        <div className="flex justify-center gap-2 mb-3">
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`w-10 h-10 ${
                s <= stars
                  ? 'text-[#FDE047] fill-[#F59E0B] drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]'
                  : 'text-[#334155]'
              }`}
            />
          ))}
        </div>

        <h2 className="text-2xl font-black text-[#FEF08A]">عالی بود!</h2>
        <p className="text-sm text-[#E2E8F0] mt-1">
          {isDaily
            ? 'چالش روزانه با موفقیت کامل شد'
            : `مرحله ${toPersianDigits(levelId)} را با موفقیت گذراندید`}
        </p>

        <div className="grid grid-cols-2 gap-3 my-4">
          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#F59E0B]/40 flex flex-col items-center">
            <span className="text-xs text-[#99F6E4]">پاداش سکه</span>
            <div className="flex items-center gap-1.5 mt-1">
              <CoinIcon className="w-5 h-5" />
              <span className="text-xl font-black text-[#FDE047] tabular-nums">
                +{toPersianDigits(earnedCoins)}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40 flex flex-col items-center">
            <span className="text-xs text-[#99F6E4]">
              {bestCombo && bestCombo >= 2 ? 'بهترین کمبو / اضافی' : 'واژه‌های اضافی'}
            </span>
            <span className="text-xl font-black text-[#FEF3C7] tabular-nums mt-1">
              {bestCombo && bestCombo >= 2
                ? `${toPersianDigits(bestCombo)}× · ${toPersianDigits(bonusCount)}`
                : toPersianDigits(bonusCount)}
            </span>
          </div>
        </div>

        <div
          data-testid="daily-proverb-card"
          className="mb-4 p-3 rounded-2xl bg-[#07142B]/75 border border-[#F59E0B]/35 text-right"
        >
          <div className="text-[11px] font-extrabold text-[#5EEAD4] mb-0.5">
            پند و سخن امروز · {proverb.source}
          </div>
          <p className="text-xs font-black text-[#FEF08A] leading-relaxed">«{proverb.text}»</p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={() => {
              soundEngine.playButtonClick();
              onNextLevel();
            }}
            className="w-full h-12 rounded-2xl bg-gradient-to-b from-[#22C55E] to-[#15803D] border-2 border-[#FEF08A] text-white font-black text-base flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{isDaily ? 'بازگشت به خانه' : 'ادامه به مرحله بعد'}</span>
          </button>

          {!isDaily && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playButtonClick();
                onBackHome();
              }}
              className="w-full h-11 rounded-2xl bg-[#0B1E3D] border border-[#0FA3B1]/60 text-sm font-bold text-[#CBD5E1]"
            >
              بازگشت به خانه
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PauseModal({
  onResume,
  onRestart,
  onMap,
  onSettings,
  onHome,
}: {
  onResume: () => void;
  onRestart: () => void;
  onMap: () => void;
  onSettings: () => void;
  onHome: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="مکث بازی"
    >
      <div className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-black text-[#FEF08A]">مکث بازی</h2>
          <button
            type="button"
            onClick={onResume}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FEF3C7] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="h-12 rounded-2xl bg-gradient-to-b from-[#22C55E] to-[#15803D] border border-[#FEF08A] text-white font-black flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>ادامه بازی</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="h-11 rounded-2xl bg-[#133863] border border-[#0FA3B1]/60 text-[#FEF3C7] font-bold text-sm flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>شروع مجدد مرحله</span>
          </button>

          <button
            type="button"
            onClick={onMap}
            className="h-11 rounded-2xl bg-[#133863] border border-[#0FA3B1]/60 text-[#FEF3C7] font-bold text-sm flex items-center justify-center gap-2"
          >
            <MapIcon className="w-4 h-4" />
            <span>نقشه مراحل</span>
          </button>

          <button
            type="button"
            onClick={onSettings}
            className="h-11 rounded-2xl bg-[#133863] border border-[#0FA3B1]/60 text-[#FEF3C7] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Settings className="w-4 h-4" />
            <span>تنظیمات</span>
          </button>

          <button
            type="button"
            onClick={onHome}
            className="h-11 rounded-2xl bg-[#07142B] border border-[#F59E0B]/40 text-[#CBD5E1] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>خانه</span>
          </button>
        </div>
      </div>
    </div>
  );
}

const WEEKLY_AMOUNTS = [30, 45, 60, 80, 100, 130, 250];

export function DailyChallengeModal({
  snapshot,
  dailyDateKey,
  onSnapshotUpdate,
  onStartDaily,
  onClose,
}: {
  snapshot: PlayerSnapshot;
  dailyDateKey: string;
  onSnapshotUpdate: (s: PlayerSnapshot) => void;
  onStartDaily: () => void;
  onClose: () => void;
}) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  const alreadyDoneDaily = snapshot.dailyChallengesCompleted.includes(dailyDateKey);
  const alreadyClaimedToday = snapshot.lastWeeklyClaimDate === dailyDateKey;
  const proverb = getDailyProverb(dailyDateKey);

  const handleClaimWeekly = async () => {
    if (claiming || alreadyClaimedToday) return;
    setClaiming(true);
    try {
      const res = await gameApi.claimDailyReward();
      onSnapshotUpdate(res.snapshot);
      soundEngine.playCoinReward();
      setStatusMsg(`پاداش روز ${toPersianDigits(res.day)} دریافت شد (+${toPersianDigits(res.awarded)} سکه)`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'خطا در دریافت پاداش');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="چالش روزانه و پاداش هفتگی"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl max-h-[90dvh] overflow-y-auto aamoza-scroll">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-[#FEF08A] font-black text-lg">
            <Calendar className="w-5 h-5 text-[#2DD4BF]" />
            <span>چالش روزانه</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FEF3C7] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/50 text-center">
          <TreasureChestBadge className="w-16 h-16 mx-auto mb-2" />
          <p className="text-sm font-bold text-[#FEF3C7]">
            هر روز یک معمای ویژه با ۶۵ سکه جایزه!
          </p>
          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onStartDaily();
            }}
            className="mt-3 w-full h-11 rounded-xl bg-gradient-to-b from-[#22C55E] to-[#15803D] border border-[#FEF08A] text-white font-black text-sm"
          >
            {alreadyDoneDaily ? 'بازی مجدد چالش امروز' : 'شروع چالش امروز'}
          </button>
        </div>

        <div
          data-testid="daily-proverb-card"
          className="mt-3 p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#F59E0B]/40"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[#5EEAD4] mb-1">
            <span>پند و ضرب‌المثل امروز</span>
            <span className="text-[#FDE68A]">{proverb.source}</span>
          </div>
          <p className="text-xs font-black text-[#FEF08A] leading-relaxed">«{proverb.text}»</p>
          <p className="text-[11px] text-[#CBD5E1] mt-1 leading-relaxed">{proverb.meaning}</p>
        </div>

        <div className="mt-4">
          <h3 className="text-sm font-black text-[#FDE68A] mb-2">پاداش هفتگی حضور</h3>
          <div className="grid grid-cols-4 gap-2">
            {WEEKLY_AMOUNTS.map((amt, idx) => {
              const claimed = idx < snapshot.weeklyDay;
              const isNext = idx === snapshot.weeklyDay % 7 && !alreadyClaimedToday;
              return (
                <div
                  key={idx}
                  className={`p-2 rounded-xl border text-center flex flex-col items-center ${
                    claimed
                      ? 'bg-[#14532D]/70 border-[#4ADE80]/60 text-[#BBF7D0]'
                      : isNext
                      ? 'bg-[#78350F]/80 border-[#FBBF24] text-[#FEF08A]'
                      : 'bg-[#07142B]/70 border-[#1E3A5F] text-[#94A3B8]'
                  } ${idx === 6 ? 'col-span-2' : ''}`}
                >
                  <span className="text-[10px] font-bold">روز {toPersianDigits(idx + 1)}</span>
                  <span className="text-xs font-black tabular-nums mt-0.5">
                    +{toPersianDigits(amt)}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={alreadyClaimedToday || claiming}
            onClick={handleClaimWeekly}
            className="mt-3 w-full h-11 rounded-xl bg-gradient-to-b from-[#F59E0B] to-[#B45309] text-[#0B1E3D] font-black text-sm disabled:opacity-50"
          >
            {alreadyClaimedToday ? 'پاداش امروز دریافت شده' : 'دریافت پاداش امروز'}
          </button>
        </div>

        {statusMsg && (
          <p className="mt-3 text-xs text-center font-bold text-[#5EEAD4]">{statusMsg}</p>
        )}
      </div>
    </div>
  );
}

export function ShopModal({
  snapshot,
  onSnapshotUpdate,
  onClose,
}: {
  snapshot: PlayerSnapshot;
  onSnapshotUpdate: (s: PlayerSnapshot) => void;
  onClose: () => void;
}) {
  const [adActive, setAdActive] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(4);
  const [adToken, setAdToken] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busyPack, setBusyPack] = useState<string | null>(null);

  useEffect(() => {
    if (!adActive || adSecondsLeft <= 0) return;
    const t = setTimeout(() => setAdSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [adActive, adSecondsLeft]);

  const handleStartOptionalAd = async () => {
    if (snapshot.adsRemainingToday <= 0) {
      setMessage('ظرفیت تبلیغ رایگان امروز تکمیل شده است.');
      return;
    }
    setMessage(null);
    try {
      if (adService.hasNativeBridge()) {
        const res = await adService.playNativeRewardedAd();
        if (res) {
          onSnapshotUpdate(res.snapshot);
          soundEngine.playCoinReward();
          setMessage(`+${toPersianDigits(res.awarded)} سکه جایزه به حساب شما اضافه شد!`);
          return;
        }
      }
      const token = await gameApi.startRewardedAd();
      setAdToken(token);
      setAdSecondsLeft(4);
      setAdActive(true);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'خطا در شروع تبلیغ');
    }
  };

  const handleClaimAd = async () => {
    try {
      const res = await gameApi.claimRewardedAd(adToken);
      onSnapshotUpdate(res.snapshot);
      soundEngine.playCoinReward();
      setAdActive(false);
      setMessage(`+${toPersianDigits(res.awarded)} سکه جایزه به حساب شما اضافه شد!`);
    } catch (err) {
      setAdActive(false);
      setMessage(err instanceof Error ? err.message : 'خطا در تایید پاداش تبلیغ');
    }
  };

  const packs = purchaseService.getPacks();
  const providerInfo = purchaseService.getProviderInfo();

  const handleBuyPack = async (packId: StorePackId) => {
    if (busyPack) return;
    setBusyPack(packId);
    setMessage(null);
    try {
      const result = await purchaseService.purchasePack(packId);
      onSnapshotUpdate(result.snapshot);
      soundEngine.playCoinReward();
      setMessage(result.message);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'خرید ناموفق بود');
    } finally {
      setBusyPack(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="فروشگاه سکه"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl max-h-[90dvh] overflow-y-auto aamoza-scroll">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-[#FEF08A] font-black text-lg">
            <ShoppingBag className="w-5 h-5 text-[#FBBF24]" />
            <span>فروشگاه سکه</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FEF3C7] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#07142B]/85 border border-[#F59E0B]/45 mb-3">
          <TreasureChestBadge className="w-14 h-14" />
          <div className="text-xs leading-relaxed">
            <div className="font-black text-[#FEF08A]">گنجینه سکه عاموزا</div>
            <div className="text-[#CBD5E1] mt-0.5">
              موجودی فعلی: <span className="font-black text-[#FDE047] tabular-nums">{toPersianDigits(snapshot.coins)} سکه</span>
            </div>
          </div>
        </div>

        {/* Optional Rewarded Ad Card */}
        <div className="p-3.5 rounded-2xl bg-[#07142B]/85 border border-[#2DD4BF]/60 mb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold text-[#5EEAD4] flex items-center gap-1.5">
                <Video className="w-4 h-4" />
                <span>ویدیوی جایزه‌دار (اختیاری)</span>
              </div>
              <p className="text-xs text-[#CBD5E1] mt-0.5 tabular-nums">
                +۲۵ سکه رایگان · باقیمانده امروز: {toPersianDigits(snapshot.adsRemainingToday)}
              </p>
            </div>
            <button
              type="button"
              disabled={adActive || snapshot.adsRemainingToday <= 0}
              onClick={handleStartOptionalAd}
              className="px-3 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-black shrink-0 disabled:opacity-45"
            >
              تماشا
            </button>
          </div>

          {adActive && (
            <div className="mt-3 p-3 rounded-xl bg-[#0B1E3D] border border-[#F59E0B] text-center">
              <p className="text-xs text-[#FEF3C7] mb-2">
                {adSecondsLeft > 0
                  ? `در حال پخش تبلیغ اختیاری... ${toPersianDigits(adSecondsLeft)} ثانیه`
                  : 'پخش تبلیغ کامل شد!'}
              </p>
              <button
                type="button"
                disabled={adSecondsLeft > 0}
                onClick={handleClaimAd}
                className="w-full h-10 rounded-xl bg-[#F59E0B] text-[#0B1E3D] font-black text-xs disabled:opacity-45"
              >
                دریافت ۲۵ سکه
              </button>
            </div>
          )}
        </div>

        {/* Store Packs */}
        <div className="flex flex-col gap-2.5">
          {packs.map((pack) => (
            <div
              key={pack.id}
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                pack.popular
                  ? 'bg-[#133863] border-[#FBBF24]'
                  : 'bg-[#07142B]/80 border-[#0FA3B1]/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CoinIcon className="w-8 h-8 shrink-0" />
                <div>
                  <div className="text-sm font-black text-[#FEF3C7]">{pack.title}</div>
                  <div className="text-xs text-[#FDE047] font-bold tabular-nums">
                    {toPersianDigits(pack.coins)} سکه
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={busyPack === pack.id}
                onClick={() => handleBuyPack(pack.id)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-[#0B1E3D] font-black text-xs whitespace-nowrap"
              >
                {busyPack === pack.id ? 'در حال تایید...' : pack.priceLabel}
              </button>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#99F6E4]">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{providerInfo.displayLabel}</span>
        </div>

        {message && (
          <p className="mt-2.5 text-xs text-center font-bold text-[#FEF08A]">{message}</p>
        )}
      </div>
    </div>
  );
}

export function ProfileModal({
  snapshot,
  onSnapshotUpdate,
  onClose,
}: {
  snapshot: PlayerSnapshot;
  onSnapshotUpdate: (s: PlayerSnapshot) => void;
  onClose: () => void;
}) {
  const [nameInput, setNameInput] = useState(snapshot.playerName);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const solvedCount = Object.keys(snapshot.levelStars).length;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await gameApi.updatePlayerName(nameInput);
      onSnapshotUpdate(res.snapshot);
      setSavedMsg('نام ذخیره شد');
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'خطا در ذخیره نام');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="پروفایل بازیکن"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-[#FEF08A] font-black text-lg">
            <Award className="w-5 h-5 text-[#FBBF24]" />
            <span>پروفایل بازیکن</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FEF3C7] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 mb-4">
          <PlayerAvatarBadge className="w-16 h-16 shrink-0" />
          <form onSubmit={handleSaveName} className="flex-1 flex gap-2">
            <input
              type="text"
              value={nameInput}
              maxLength={24}
              onChange={(e) => setNameInput(e.target.value)}
              aria-label="نام بازیکن"
              className="w-full h-10 px-3 rounded-xl bg-[#07142B] border border-[#0FA3B1]/60 text-sm font-bold text-[#FEF3C7] focus:outline-none focus:border-[#FBBF24]"
            />
            <button
              type="submit"
              className="px-3 h-10 rounded-xl bg-[#F59E0B] text-[#0B1E3D] font-black text-xs shrink-0"
            >
              ثبت
            </button>
          </form>
        </div>

        {savedMsg && <p className="text-xs text-[#5EEAD4] mb-3 font-bold">{savedMsg}</p>}

        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
            <div className="text-xs text-[#94A3B8]">مراحل حل‌شده</div>
            <div className="text-lg font-black text-[#FEF3C7] tabular-nums mt-0.5">
              {toPersianDigits(solvedCount)} / {toPersianDigits(TOTAL_LEVELS)}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#F59E0B]/40">
            <div className="text-xs text-[#94A3B8]">سکه فعلی</div>
            <div className="text-lg font-black text-[#FDE047] tabular-nums mt-0.5">
              {toPersianDigits(snapshot.coins)}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
            <div className="text-xs text-[#94A3B8]">واژه‌های کشف‌شده</div>
            <div className="text-lg font-black text-[#5EEAD4] tabular-nums mt-0.5">
              {toPersianDigits(snapshot.totalWordsFound)}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
            <div className="text-xs text-[#94A3B8]">واژه‌های اضافی</div>
            <div className="text-lg font-black text-[#FDE68A] tabular-nums mt-0.5">
              {toPersianDigits(snapshot.totalBonusFound)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  audioSettings,
  onUpdateAudio,
  onClose,
}: {
  audioSettings: AudioSettings;
  onUpdateAudio: (partial: Partial<AudioSettings>) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'audio' | 'rules'>('audio');

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-label="تنظیمات بازی"
    >
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0E4D64] to-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl max-h-[90dvh] overflow-y-auto aamoza-scroll">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-[#FEF08A] font-black text-lg">
            <Settings className="w-5 h-5 text-[#2DD4BF]" />
            <span>تنظیمات</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FEF3C7] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#07142B] mb-4">
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`h-9 rounded-lg text-xs font-extrabold transition-colors ${
              tab === 'audio' ? 'bg-[#0FA3B1] text-[#07142B]' : 'text-[#CBD5E1]'
            }`}
          >
            صدا و لرزش
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`h-9 rounded-lg text-xs font-extrabold transition-colors ${
              tab === 'rules' ? 'bg-[#0FA3B1] text-[#07142B]' : 'text-[#CBD5E1]'
            }`}
          >
            قوانین و راهنما
          </button>
        </div>

        {tab === 'audio' ? (
          <div className="flex flex-col gap-4">
            {/* Music Toggle + Slider */}
            <div className="p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-[#FEF3C7] flex items-center gap-2">
                  {audioSettings.musicEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#2DD4BF]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#94A3B8]" />
                  )}
                  موسیقی پس‌زمینه
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioSettings.musicEnabled}
                  aria-label="موسیقی پس‌زمینه"
                  onClick={() =>
                    onUpdateAudio({ musicEnabled: !audioSettings.musicEnabled })
                  }
                  className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                    audioSettings.musicEnabled
                      ? 'bg-[#16A34A] justify-end'
                      : 'bg-[#334155] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </button>
              </div>
              <label className="block text-xs text-[#94A3B8]">
                حجم موسیقی ({toPersianDigits(Math.round(audioSettings.musicVolume * 100))}٪)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioSettings.musicVolume * 100)}
                  onChange={(e) =>
                    onUpdateAudio({ musicVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full mt-1 accent-[#FBBF24]"
                />
              </label>
            </div>

            {/* SFX Toggle + Slider */}
            <div className="p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-[#FEF3C7] flex items-center gap-2">
                  {audioSettings.sfxEnabled ? (
                    <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#94A3B8]" />
                  )}
                  افکت‌های صوتی
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioSettings.sfxEnabled}
                  aria-label="افکت‌های صوتی"
                  onClick={() =>
                    onUpdateAudio({ sfxEnabled: !audioSettings.sfxEnabled })
                  }
                  className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                    audioSettings.sfxEnabled
                      ? 'bg-[#16A34A] justify-end'
                      : 'bg-[#334155] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </button>
              </div>
              <label className="block text-xs text-[#94A3B8]">
                حجم افکت‌ها ({toPersianDigits(Math.round(audioSettings.sfxVolume * 100))}٪)
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(audioSettings.sfxVolume * 100)}
                  onChange={(e) =>
                    onUpdateAudio({ sfxVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full mt-1 accent-[#FBBF24]"
                />
              </label>
            </div>

            {/* Haptics Toggle */}
            <div className="p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40 flex items-center justify-between">
              <span className="text-sm font-bold text-[#FEF3C7]">لرزش هنگام انتخاب حرف</span>
              <button
                type="button"
                role="switch"
                aria-checked={audioSettings.hapticsEnabled}
                aria-label="لرزش گوشی"
                onClick={() =>
                  onUpdateAudio({ hapticsEnabled: !audioSettings.hapticsEnabled })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                  audioSettings.hapticsEnabled
                    ? 'bg-[#16A34A] justify-end'
                    : 'bg-[#334155] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-xs text-[#E2E8F0] leading-relaxed">
            <div className="p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/40">
              <h3 className="font-black text-[#FDE047] mb-1">نحوه بازی عاموزا</h3>
              <p>
                انگشت خود را روی حروف دایره بکشید و آن‌ها را به هم متصل کنید تا واژه‌های پنهان جدول بالا را پیدا کنید. هر واژه اضافی معتبر فارسی نیز برای شما سکه جایزه دارد!
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#07142B]/80 border border-[#F59E0B]/40">
              <h3 className="font-black text-[#5EEAD4] mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                حفاظت و امنیت امتیازها
              </h3>
              <p>
                تمام سکه‌ها، پیشرفت مراحل و تراکنش‌های عاموزا به صورت لحظه‌ای و رمزنگاری‌شده در سرور تایید و نگهداری می‌شوند تا بازی برای همه عادلانه و امن باقی بماند.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
