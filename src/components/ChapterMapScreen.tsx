import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Leaf,
  Lock,
  Star,
  Utensils,
  BookOpen,
} from 'lucide-react';
import {
  CHAPTERS,
  ChapterDefinition,
  TOTAL_LEVELS,
} from '../data/levelEngine';
import { toPersianDigits } from '../data/persianLexicon';
import { PlayerSnapshot } from '../security/gameClient';
import { soundEngine } from '../audio/soundEngine';

interface ChapterMapScreenProps {
  snapshot: PlayerSnapshot;
  onSelectLevel: (levelId: number) => void;
  onBack: () => void;
}

const PAGE_SIZE = 25;

function ChapterIcon({ category }: { category: ChapterDefinition['category'] }) {
  switch (category) {
    case 'nature':
      return <Leaf className="w-6 h-6 text-[#4ADE80]" />;
    case 'cities':
      return <Compass className="w-6 h-6 text-[#38BDF8]" />;
    case 'history':
      return <Crown className="w-6 h-6 text-[#FBBF24]" />;
    case 'food':
      return <Utensils className="w-6 h-6 text-[#FB7185]" />;
    default:
      return <BookOpen className="w-6 h-6 text-[#2DD4BF]" />;
  }
}

export function ChapterMapScreen({
  snapshot,
  onSelectLevel,
  onBack,
}: ChapterMapScreenProps) {
  const [selectedChapter, setSelectedChapter] = useState<ChapterDefinition | null>(null);
  const [pageIndex, setPageIndex] = useState(0);

  const openChapter = (ch: ChapterDefinition) => {
    soundEngine.playButtonClick();
    setSelectedChapter(ch);
    // Jump automatically to the page containing the player's highest unlocked level in this chapter
    const clampedCurrent = Math.max(
      ch.startLevel,
      Math.min(ch.endLevel, snapshot.unlockedLevel)
    );
    const offset = clampedCurrent - ch.startLevel;
    setPageIndex(Math.floor(offset / PAGE_SIZE));
  };

  const chapterLevels = useMemo(() => {
    if (!selectedChapter) return [];
    const totalInChapter = selectedChapter.endLevel - selectedChapter.startLevel + 1;
    const startOffset = pageIndex * PAGE_SIZE;
    const startId = selectedChapter.startLevel + startOffset;
    const count = Math.min(PAGE_SIZE, totalInChapter - startOffset);
    const arr: number[] = [];
    for (let i = 0; i < count; i++) {
      arr.push(startId + i);
    }
    return arr;
  }, [selectedChapter, pageIndex]);

  const totalPages = selectedChapter
    ? Math.ceil((selectedChapter.endLevel - selectedChapter.startLevel + 1) / PAGE_SIZE)
    : 1;

  return (
    <div className="relative z-10 flex flex-col h-full w-full max-w-[440px] mx-auto px-4 pt-3 pb-4 overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonClick();
            if (selectedChapter) {
              setSelectedChapter(null);
            } else {
              onBack();
            }
          }}
          aria-label="بازگشت"
          className="w-11 h-11 rounded-xl bg-[#0E7490] border-2 border-[#F59E0B] flex items-center justify-center text-[#FEF3C7] active:scale-95 transition-transform"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <div className="text-center">
          <h1 className="text-lg font-black text-[#FEF3C7]">
            {selectedChapter ? selectedChapter.title : 'انتخاب فصل و نقشه'}
          </h1>
          <p className="text-xs text-[#99F6E4] tabular-nums">
            {selectedChapter
              ? `مراحل ${toPersianDigits(selectedChapter.startLevel)} تا ${toPersianDigits(
                  selectedChapter.endLevel
                )}`
              : `${toPersianDigits(TOTAL_LEVELS)} مرحله ماجراجویی`}
          </p>
        </div>

        <div className="w-11" />
      </header>

      {!selectedChapter ? (
        <div className="flex-1 overflow-y-auto aamoza-scroll flex flex-col gap-3 pb-2">
          {CHAPTERS.map((ch) => {
            const isUnlocked = snapshot.unlockedLevel >= ch.startLevel;
            const completedInChapter = Math.max(
              0,
              Math.min(snapshot.unlockedLevel - 1, ch.endLevel) - ch.startLevel + 1
            );
            const totalInChapter = ch.endLevel - ch.startLevel + 1;

            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => openChapter(ch)}
                className={`w-full p-4 rounded-2xl border-2 text-right flex items-center gap-3.5 transition-transform active:scale-[0.98] ${
                  isUnlocked
                    ? 'bg-gradient-to-l from-[#133863]/95 to-[#0B1E3D]/95 border-[#F59E0B]/80 shadow-lg'
                    : 'bg-[#0B1E3D]/70 border-[#334155] opacity-85'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-[#07142B] border border-[#0FA3B1]/60 flex items-center justify-center shrink-0">
                  {isUnlocked ? (
                    <ChapterIcon category={ch.category} />
                  ) : (
                    <Lock className="w-5 h-5 text-[#94A3B8]" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-[#FEF3C7] truncate">
                      {ch.title}
                    </h2>
                    <span className="text-xs font-bold text-[#FDE047] tabular-nums shrink-0">
                      {toPersianDigits(completedInChapter)} / {toPersianDigits(totalInChapter)}
                    </span>
                  </div>
                  <p className="text-xs text-[#CBD5E1] mt-0.5 truncate">{ch.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          <div className="grid grid-cols-5 gap-2.5 overflow-y-auto aamoza-scroll p-1">
            {chapterLevels.map((lvlId) => {
              const unlocked = lvlId <= snapshot.unlockedLevel;
              const isCurrent = lvlId === snapshot.unlockedLevel;
              const stars = snapshot.levelStars[String(lvlId)] ?? 0;

              return (
                <button
                  key={lvlId}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    soundEngine.playButtonClick();
                    onSelectLevel(lvlId);
                  }}
                  aria-label={`مرحله ${toPersianDigits(lvlId)}${unlocked ? '' : ' قفل'}`}
                  className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform ${
                    isCurrent
                      ? 'bg-gradient-to-b from-[#22C55E] to-[#15803D] border-[#FEF08A] text-white shadow-lg scale-[1.03]'
                      : unlocked
                      ? 'bg-gradient-to-b from-[#FFFDF5] to-[#F3E2BA] border-[#D97706] text-[#0B1E3D] active:scale-95'
                      : 'bg-[#0B1E3D]/80 border-[#1E3A5F] text-[#64748B] cursor-not-allowed'
                  }`}
                >
                  {unlocked ? (
                    <>
                      <span className="font-black text-base tabular-nums leading-none">
                        {toPersianDigits(lvlId)}
                      </span>
                      <div className="flex items-center gap-0.5 mt-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`w-2.5 h-2.5 ${
                              s <= stars
                                ? 'text-[#F59E0B] fill-[#F59E0B]'
                                : isCurrent
                                ? 'text-white/40'
                                : 'text-[#94A3B8]/50'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 mb-0.5" />
                      <span className="text-[10px] font-bold tabular-nums">
                        {toPersianDigits(lvlId)}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {/* Pagination Bar */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 shrink-0">
              <button
                type="button"
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="h-11 px-3 rounded-xl bg-[#0B1E3D] border border-[#0FA3B1]/60 text-xs font-bold text-[#FEF3C7] flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
                <span>صفحه قبل</span>
              </button>
              <span className="text-xs font-bold text-[#FDE68A] tabular-nums">
                صفحه {toPersianDigits(pageIndex + 1)} از {toPersianDigits(totalPages)}
              </span>
              <button
                type="button"
                disabled={pageIndex >= totalPages - 1}
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                className="h-11 px-3 rounded-xl bg-[#0B1E3D] border border-[#0FA3B1]/60 text-xs font-bold text-[#FEF3C7] flex items-center gap-1 disabled:opacity-40"
              >
                <span>صفحه بعد</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
