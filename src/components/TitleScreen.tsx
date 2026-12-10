import React from 'react';
import {
  Calendar,
  Map as MapIcon,
  Play,
  Plus,
  Settings,
  ShoppingBag,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TOTAL_LEVELS } from '../data/levelEngine';
import { toPersianDigits } from '../data/persianLexicon';
import { PlayerSnapshot } from '../security/gameClient';
import { soundEngine } from '../audio/soundEngine';
import {
  AamozaEmblem,
  CoinIcon,
  ElderAndCatHeroArtwork,
  PlayerAvatarBadge,
} from './PersianArtwork';

interface TitleScreenProps {
  snapshot: PlayerSnapshot;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  onStartContinue: () => void;
  onOpenChapters: () => void;
  onOpenDaily: () => void;
  onOpenShop: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({
  snapshot,
  musicEnabled,
  onToggleMusic,
  onStartContinue,
  onOpenChapters,
  onOpenDaily,
  onOpenShop,
  onOpenProfile,
  onOpenSettings,
}: TitleScreenProps) {
  const isReturning = snapshot.unlockedLevel > 1 || snapshot.totalWordsFound > 0;

  return (
    <div className="relative z-10 flex flex-col justify-between h-full w-full max-w-[440px] mx-auto px-4 pt-3 pb-3.5 overflow-y-auto aamoza-scroll">
      {/* Top Player & Coins Bar */}
      <header className="flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonClick();
            onOpenProfile();
          }}
          className="flex items-center gap-2 pr-1.5 pl-3 py-1 rounded-2xl bg-[#0B1E3D]/90 border-2 border-[#0FA3B1]/80 shadow-md active:scale-95 transition-transform"
        >
          <PlayerAvatarBadge className="w-10 h-10" />
          <div className="flex flex-col items-start leading-tight">
            <span className="text-xs font-extrabold text-[#FEF3C7] truncate max-w-[105px]">
              {snapshot.playerName}
            </span>
            <span className="text-[11px] text-[#5EEAD4] font-semibold tabular-nums">
              مرحله {toPersianDigits(snapshot.unlockedLevel)}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onToggleMusic();
            }}
            aria-label={musicEnabled ? 'قطع موسیقی پس‌زمینه' : 'پخش موسیقی پس‌زمینه'}
            title={musicEnabled ? 'قطع موسیقی' : 'پخش موسیقی'}
            className={`w-11 h-11 rounded-2xl border-2 flex items-center justify-center shadow-md active:scale-95 transition-transform ${
              musicEnabled
                ? 'bg-[#0B1E3D]/90 border-[#0FA3B1]/80 text-[#5EEAD4]'
                : 'bg-[#0B1E3D]/90 border-[#475569] text-[#94A3B8]'
            }`}
          >
            {musicEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onOpenShop();
            }}
            aria-label={`فروشگاه سکه (${toPersianDigits(snapshot.coins)})`}
            className="h-11 px-3 rounded-2xl bg-[#0B1E3D]/90 border-2 border-[#F59E0B] flex items-center gap-2 shadow-md active:scale-95 transition-transform"
          >
            <Plus className="w-4 h-4 text-[#4ADE80]" />
            <span className="font-black text-sm text-[#FDE047] tabular-nums">
              {toPersianDigits(snapshot.coins)}
            </span>
            <CoinIcon className="w-5 h-5 shrink-0" />
          </button>
        </div>
      </header>

      {/* Hero Centerpiece: Emblem + Reference-Matched Wise Elder & Cat Artwork */}
      <section className="flex flex-col items-center gap-2 my-1.5 shrink-0">
        <AamozaEmblem />
        <ElderAndCatHeroArtwork className="w-full max-w-[300px] h-40 sm:h-44" />
        <p className="text-[11px] sm:text-xs font-bold text-[#FDE68A]/95 tracking-wide text-center">
          {toPersianDigits(TOTAL_LEVELS)} مرحله کلمه‌سازی اصیل فارسی · فصل‌های متنوع
        </p>
      </section>

      {/* Main Navigation Menu */}
      <nav aria-label="منوی اصلی" className="flex flex-col gap-2 shrink-0 pb-0.5">
        <button
          type="button"
          data-start="true"
          onClick={() => {
            soundEngine.playButtonClick();
            soundEngine.unlockAndStartMusic();
            onStartContinue();
          }}
          className="w-full h-13 sm:h-14 rounded-2xl bg-gradient-to-b from-[#22C55E] to-[#15803D] border-2 border-[#FEF08A] border-b-4 border-b-[#14532D] text-white font-black text-base sm:text-lg flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(22,163,74,0.45)] active:translate-y-0.5 transition-transform whitespace-nowrap"
        >
          <Play className="w-6 h-6 fill-current" />
          <span>
            {isReturning
              ? `ادامه بازی (مرحله ${toPersianDigits(snapshot.unlockedLevel)})`
              : 'شروع بازی'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onOpenChapters();
            }}
            className="h-11 sm:h-12 px-3 rounded-2xl bg-gradient-to-b from-[#0E7490] to-[#0B2948] border-2 border-[#F59E0B]/85 border-b-[3px] border-b-[#92400E] text-[#FEF3C7] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform whitespace-nowrap"
          >
            <MapIcon className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <span>نقشه ماجراجویی</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onOpenDaily();
            }}
            className="h-11 sm:h-12 px-3 rounded-2xl bg-gradient-to-b from-[#0E7490] to-[#0B2948] border-2 border-[#F59E0B]/85 border-b-[3px] border-b-[#92400E] text-[#FEF3C7] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform whitespace-nowrap"
          >
            <Calendar className="w-4 h-4 text-[#2DD4BF] shrink-0" />
            <span>چالش روزانه</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onOpenShop();
            }}
            className="h-11 px-3 rounded-2xl bg-gradient-to-b from-[#133863] to-[#0B1E3D] border-2 border-[#0FA3B1]/70 text-[#FEF3C7] font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-[#FDE047] shrink-0" />
            <span>فروشگاه</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playButtonClick();
              onOpenProfile();
            }}
            className="h-11 px-3 rounded-2xl bg-gradient-to-b from-[#133863] to-[#0B1E3D] border-2 border-[#0FA3B1]/70 text-[#FEF3C7] font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform whitespace-nowrap"
          >
            <User className="w-4 h-4 text-[#5EEAD4] shrink-0" />
            <span>پروفایل</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonClick();
            onOpenSettings();
          }}
          className="w-full h-10 rounded-2xl bg-[#0B1E3D]/90 border border-[#0FA3B1]/60 text-[#CBD5E1] hover:text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform whitespace-nowrap"
        >
          <Settings className="w-4 h-4 text-[#99F6E4]" />
          <span>تنظیمات و راهنمای بازی</span>
        </button>
      </nav>
    </div>
  );
}
