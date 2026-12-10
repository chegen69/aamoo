import React, { useId, useState } from 'react';
import HERO_ELDER_CAT_IMG from '../assets/images/hero_elder_and_cat_1796849571201.jpg';
import PALACE_GARDEN_BG_IMG from '../assets/images/persian_palace_garden_bg_1796849571858.jpg';
import BOY_AVATAR_IMG from '../assets/images/adventurer_boy_avatar_1796849571916.jpg';
import TREASURE_CHEST_IMG from '../assets/images/aamoza_treasure_chest_1796849571970.jpg';

export function AamozaEmblem({ compact = false }: { compact?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const goldId = `aamozaGold_${uid}`;
  const tealId = `aamozaTeal_${uid}`;

  return (
    <div className="flex flex-col items-center select-none" aria-label="نشان عاموزا">
      <svg
        viewBox="0 0 320 132"
        className={
          compact
            ? 'w-44 h-auto drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
            : 'w-56 sm:w-64 h-auto drop-shadow-[0_10px_24px_rgba(0,0,0,0.55)]'
        }
        role="img"
        aria-label="عاموزا AAMOZA"
      >
        <defs>
          <linearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={tealId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="50%" stopColor="#0E7490" />
            <stop offset="100%" stopColor="#0B1E3D" />
          </linearGradient>
        </defs>

        {/* Ornate Persian Shield */}
        <path
          d="M28 52 C28 24, 92 12, 160 12 C228 12, 292 24, 292 52 L282 92 C276 112, 224 126, 160 126 C96 126, 44 112, 38 92 Z"
          fill={`url(#${tealId})`}
          stroke={`url(#${goldId})`}
          strokeWidth="5"
        />
        <path
          d="M42 54 C42 32, 98 22, 160 22 C222 22, 278 32, 278 54 L270 86 C264 103, 218 115, 160 115 C102 115, 56 103, 50 86 Z"
          fill="none"
          stroke="#FDE68A"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* Top Crown Gem */}
        <polygon points="160,3 172,15 160,26 148,15" fill="#FBBF24" stroke="#78350F" strokeWidth="2" />
        <polygon points="160,7 167,15 160,22 153,15" fill="#2DD4BF" />

        {/* Persian Calligraphic Title */}
        <text
          x="160"
          y="74"
          textAnchor="middle"
          fill={`url(#${goldId})`}
          stroke="#451A03"
          strokeWidth="4.5"
          paintOrder="stroke fill"
          fontSize="46"
          fontWeight="900"
          fontFamily="Vazirmatn, Tahoma, sans-serif"
        >
          عاموزا
        </text>

        {/* Latin Ribbon */}
        <rect x="86" y="88" width="148" height="26" rx="13" fill="#0B1E3D" stroke={`url(#${goldId})`} strokeWidth="2.5" />
        <text
          x="160"
          y="106"
          textAnchor="middle"
          fill="#FEF3C7"
          fontSize="14"
          fontWeight="800"
          letterSpacing="3"
          fontFamily="system-ui, sans-serif"
        >
          AAMOZA
        </text>
      </svg>

      {!compact && (
        <div className="-mt-1.5 px-4 py-1 rounded-full bg-gradient-to-b from-[#92400E] to-[#451A03] border border-[#FBBF24] shadow-md">
          <span className="text-[11px] sm:text-xs font-extrabold text-[#FEF08A] whitespace-nowrap">
            بازی کلمه‌سازی و ماجراجویی بی‌پایان
          </span>
        </div>
      )}
    </div>
  );
}

export function ElderAndCatHeroArtwork({ className = 'w-full max-w-[290px] h-44' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative rounded-[26px] border-[3px] border-[#F59E0B] bg-gradient-to-b from-[#0E7490] to-[#0B1E3D] shadow-[0_12px_28px_rgba(0,0,0,0.55)] overflow-hidden ${className}`}
    >
      {!failed ? (
        <img
          src={HERO_ELDER_CAT_IMG}
          alt="استاد دانا و گربه بازیگوش در باغ فیروزه‌ای عاموزا"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top select-none"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#0E7490] to-[#0B1E3D]">
          <span className="text-base font-black text-[#FEF08A]">عاموزا</span>
          <span className="text-xs text-[#99F6E4] mt-1">سفر در دنیای واژه‌های فارسی</span>
        </div>
      )}
      <div
        className="pointer-events-none absolute inset-0 rounded-[23px] ring-1 ring-inset ring-[#FEF08A]/35"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#07142B]/65 to-transparent"
        aria-hidden="true"
      />
    </div>
  );
}

export function PlayerAvatarBadge({ className = 'w-11 h-11' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative rounded-full border-2 border-[#FBBF24] bg-[#0E7490] overflow-hidden shadow-inner shrink-0 ${className}`}
    >
      {!failed ? (
        <img
          src={BOY_AVATAR_IMG}
          alt="تصویر پروفایل بازیکن"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-sm font-black text-[#FEF08A]">
          ع
        </div>
      )}
    </div>
  );
}

export function TreasureChestBadge({ className = 'w-20 h-20' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative rounded-2xl border-2 border-[#F59E0B] bg-[#07142B] overflow-hidden shadow-lg shrink-0 ${className}`}
    >
      {!failed ? (
        <img
          src={TREASURE_CHEST_IMG}
          alt="صندوق گنجینه سکه"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <CoinIcon className="w-10 h-10" />
        </div>
      )}
    </div>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="12.5" fill="#F59E0B" stroke="#78350F" strokeWidth="1.8" />
      <circle cx="14" cy="14" r="9.2" fill="#FDE047" stroke="#D97706" strokeWidth="1.4" />
      <polygon
        points="14,7.5 16,12 20.5,12.5 17,15.5 18,20 14,17.5 10,20 11,15.5 7.5,12.5 12,12"
        fill="#B45309"
        opacity="0.7"
      />
    </svg>
  );
}

export function PersianPalaceBackdrop() {
  const [bgFailed, setBgFailed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
      {!bgFailed && (
        <img
          src={PALACE_GARDEN_BG_IMG}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
        />
      )}

      {/* Calibrated twilight-navy gradient scrim for rich atmosphere + crisp text/tile contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(7,20,43,0.72) 0%, rgba(11,30,61,0.52) 45%, rgba(7,20,43,0.84) 100%)',
        }}
      />
    </div>
  );
}
