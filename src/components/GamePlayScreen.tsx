import { HINT_COSTS, BONUS_WORD_REWARD } from '../data/economy';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Lightbulb,
  Pause,
  Shuffle,
  Wand2,
} from 'lucide-react';
import {
  LevelDefinition,
  evaluateSwipedWord,
  formatLevelTitle,
  getChapterForLevel,
} from '../data/levelEngine';
import { normalizePersian, toPersianDigits } from '../data/persianLexicon';
import { getWordMeaning } from '../data/persianMeanings';
import { soundEngine } from '../audio/soundEngine';
import { gameApi, PlayerSnapshot } from '../security/gameClient';
import { AnswerBoard } from './AnswerBoard';
import { LetterWheel } from './LetterWheel';
import { CoinIcon } from './PersianArtwork';

interface GamePlayScreenProps {
  level: LevelDefinition;
  isDailyChallenge: boolean;
  dailyDateKey: string;
  snapshot: PlayerSnapshot;
  onSnapshotUpdate: (next: PlayerSnapshot) => void;
  onLevelCompleted: (result: {
    earnedCoins: number;
    stars: number;
    bonusCount: number;
    bestCombo?: number;
    isDaily: boolean;
  }) => void;
  onPause: () => void;
  onOpenShop: () => void;
}

export function GamePlayScreen({
  level,
  isDailyChallenge,
  dailyDateKey,
  snapshot,
  onSnapshotUpdate,
  onLevelCompleted,
  onPause,
  onOpenShop,
}: GamePlayScreenProps) {
  const [wheelLetters, setWheelLetters] = useState<string[]>(level.letters);
  const [foundAnswers, setFoundAnswers] = useState<string[]>([]);
  const [foundBonusWords, setFoundBonusWords] = useState<string[]>([]);
  const [revealedLetters, setRevealedLetters] = useState<Record<string, number[]>>({});
  const [activePreview, setActivePreview] = useState('');
  const [feedback, setFeedback] = useState<{
    text: string;
    tone: 'success' | 'bonus' | 'error' | 'info';
  } | null>(null);
  const [shakePreview, setShakePreview] = useState(false);
  const [recentlyFoundWord, setRecentlyFoundWord] = useState<string | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [isSubmittingComplete, setIsSubmittingComplete] = useState(false);
  const [showBonusDrawer, setShowBonusDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'meanings' | 'bonus'>('bonus');
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [comboStreak, setComboStreak] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [busyHint, setBusyHint] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const levelNonceRef = useRef<string>('');
  const startPromiseRef = useRef<Promise<void> | null>(null);
  const completingRef = useRef(false);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chapter = useMemo(() => getChapterForLevel(level.id), [level.id]);

  // Reset puzzle board when level changes & register authoritative start on server
  useEffect(() => {
    let cancelled = false;
    if (completeTimerRef.current) {
      clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    setWheelLetters(level.letters);
    setFoundAnswers([]);
    setFoundBonusWords([]);
    setRevealedLetters({});
    setActivePreview('');
    setFeedback(null);
    setRecentlyFoundWord(null);
    setHintsUsed(0);
    setIsSubmittingComplete(false);
    setCompleteError(null);
    setShowBonusDrawer(false);
    setSelectedWord(null);
    setComboStreak(0);
    setBestCombo(0);
    levelNonceRef.current = '';
    completingRef.current = false;

    startPromiseRef.current = gameApi
      .startLevel(level.id, isDailyChallenge)
      .then((nonce) => {
        if (!cancelled) {
          levelNonceRef.current = nonce;
        }
      })
      .catch(() => {
        if (!cancelled && !levelNonceRef.current) {
          levelNonceRef.current = `local_${level.id}_${Date.now()}`;
        }
      });

    return () => {
      cancelled = true;
      if (completeTimerRef.current) {
        clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id, isDailyChallenge]);

  const showTempFeedback = useCallback(
    (text: string, tone: 'success' | 'bonus' | 'error' | 'info') => {
      setFeedback({ text, tone });
      if (tone === 'error') {
        setShakePreview(true);
        setTimeout(() => setShakePreview(false), 360);
      }
    },
    []
  );

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 1800);
    return () => clearTimeout(t);
  }, [feedback]);

  const triggerComplete = useCallback(
    async (
      finalAnswers: string[],
      finalBonusCount: number,
      currentHintsUsed: number,
      finalBestCombo: number
    ) => {
      if (completingRef.current) return;
      completingRef.current = true;
      setIsSubmittingComplete(true);
      setCompleteError(null);
      soundEngine.playLevelComplete();

      try {
        if (!levelNonceRef.current && startPromiseRef.current) {
          await startPromiseRef.current;
        }
        const activeNonce =
          levelNonceRef.current || `fallback_${level.id}_${Date.now()}`;
        levelNonceRef.current = activeNonce;

        const res = await gameApi.completeLevel({
          levelId: level.id,
          foundAnswers: finalAnswers,
          nonce: activeNonce,
          hintsUsed: currentHintsUsed,
          isDaily: isDailyChallenge,
          dailyDate: dailyDateKey,
        });
        onSnapshotUpdate(res.snapshot);
        completeTimerRef.current = setTimeout(() => {
          completeTimerRef.current = null;
          onLevelCompleted({
            earnedCoins: res.earnedCoins,
            stars: res.stars,
            bonusCount: finalBonusCount,
            bestCombo: finalBestCombo,
            isDaily: isDailyChallenge,
          });
        }, 420);
      } catch (err) {
        completingRef.current = false;
        setIsSubmittingComplete(false);
        const msg = err instanceof Error ? err.message : 'خطا در ثبت مرحله';
        setCompleteError(msg);
        showTempFeedback(msg, 'error');
      }
    },
    [level.id, isDailyChallenge, dailyDateKey, onSnapshotUpdate, onLevelCompleted, showTempFeedback]
  );

  const handleSubmitWord = useCallback(
    async (swipedWord: string) => {
      if (isSubmittingComplete || completingRef.current) return;
      const outcome = evaluateSwipedWord(level, swipedWord, foundAnswers, foundBonusWords);

      if (outcome.status === 'answer') {
        const nextAnswers = [...foundAnswers, outcome.matchedWord];
        const nextCombo = comboStreak + 1;
        const nextBest = Math.max(bestCombo, nextCombo);
        setComboStreak(nextCombo);
        setBestCombo(nextBest);
        setFoundAnswers(nextAnswers);
        setRecentlyFoundWord(outcome.matchedWord);
        soundEngine.playCorrectWord();
        showTempFeedback(
          nextCombo >= 2
            ? `آفرین! «${outcome.matchedWord}» · کمبو ${toPersianDigits(nextCombo)}×`
            : `آفرین! «${outcome.matchedWord}» پیدا شد`,
          'success'
        );

        if (nextAnswers.length === level.answers.length) {
          await triggerComplete(nextAnswers, foundBonusWords.length, hintsUsed, nextBest);
        }
        return;
      }

      if (outcome.status === 'already_found') {
        setRecentlyFoundWord(outcome.matchedWord);
        showTempFeedback(`واژه «${outcome.matchedWord}» قبلاً پیدا شده است`, 'info');
        return;
      }

      if (outcome.status === 'bonus') {
        try {
          // Wait for the server-issued level session before claiming an extra word.
          if (startPromiseRef.current) await startPromiseRef.current;
          const res = await gameApi.claimBonusWord(
            level.id,
            outcome.matchedWord,
            isDailyChallenge,
            dailyDateKey
          );
          const nextBonus = [...foundBonusWords, outcome.matchedWord];
          setFoundBonusWords(nextBonus);
          onSnapshotUpdate(res.snapshot);
          if (res.awarded > 0) {
            const nextCombo = comboStreak + 1;
            const nextBest = Math.max(bestCombo, nextCombo);
            setComboStreak(nextCombo);
            setBestCombo(nextBest);
            soundEngine.playBonusWord();
            showTempFeedback(`واژه اضافی «${outcome.matchedWord}» (+${toPersianDigits(res.awarded)} سکه)`, 'bonus');
          } else {
            showTempFeedback('پاداش این واژه قبلاً دریافت شده یا سقف واژه‌های جایزه پر شده است.', 'info');
          }
        } catch (err) {
          // Do not visually grant coins or mark the word claimed when the server rejects it.
          showTempFeedback(err instanceof Error ? err.message : 'ثبت واژه جایزه ناموفق بود', 'error');
        }
        return;
      }

      if (outcome.status === 'already_bonus') {
        showTempFeedback('این واژه اضافی قبلاً ثبت شده است', 'info');
        return;
      }

      setComboStreak(0);
      soundEngine.playInvalidWord();
      showTempFeedback('این واژه در جدول مرحله نیست', 'error');
    },
    [
      isSubmittingComplete,
      level,
      foundAnswers,
      foundBonusWords,
      comboStreak,
      bestCombo,
      hintsUsed,
      isDailyChallenge,
      dailyDateKey,
      onSnapshotUpdate,
      showTempFeedback,
      triggerComplete,
    ]
  );

  const handleHint = async (hintType: 'letter' | 'word' | 'shuffle') => {
    if (busyHint || isSubmittingComplete || completingRef.current) return;
    soundEngine.playButtonClick();

    const cost = HINT_COSTS[hintType];
    if (snapshot.coins < cost) {
      showTempFeedback('سکه کافی ندارید! از فروشگاه یا واژه اضافی سکه بگیرید', 'error');
      onOpenShop();
      return;
    }

    setBusyHint(true);
    try {
      const res = await gameApi.useHint({
        hintType,
        levelId: level.id,
        foundAnswers,
        revealedIndices: revealedLetters,
        isDaily: isDailyChallenge,
        dailyDate: dailyDateKey,
      });
      onSnapshotUpdate(res.snapshot);
      soundEngine.playCoinReward();

      if (hintType === 'shuffle') {
        setWheelLetters((prev) => {
          const copy = [...prev];
          for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
          }
          return copy;
        });
        showTempFeedback('چیدمان حروف مخلوط شد', 'info');
      } else if (
        hintType === 'letter' &&
        res.answerIndex !== undefined &&
        res.letterIndex !== undefined
      ) {
        const key = String(res.answerIndex);
        setRevealedLetters((prev) => ({
          ...prev,
          [key]: [...(prev[key] ?? []), res.letterIndex!],
        }));
        setHintsUsed((h) => h + 1);
        showTempFeedback(`یک حرف «${res.letter}» آشکار شد`, 'success');
      } else if (hintType === 'word' && res.revealedWord) {
        const matched =
          level.answers.find(
            (a) => normalizePersian(a) === normalizePersian(res.revealedWord!)
          ) ?? res.revealedWord;
        const nextAnswers = foundAnswers.includes(matched)
          ? foundAnswers
          : [...foundAnswers, matched];
        const nextHints = hintsUsed + 1;
        setFoundAnswers(nextAnswers);
        setHintsUsed(nextHints);
        setRecentlyFoundWord(matched);
        soundEngine.playCorrectWord();
        showTempFeedback(`واژه «${matched}» آشکار شد`, 'success');

        if (nextAnswers.length === level.answers.length) {
          await triggerComplete(nextAnswers, foundBonusWords.length, nextHints, bestCombo);
        }
      }
    } catch (err) {
      showTempFeedback(err instanceof Error ? err.message : 'خطا در استفاده از راهنما', 'error');
    } finally {
      setBusyHint(false);
    }
  };

  const progressPct = Math.round((foundAnswers.length / Math.max(1, level.answers.length)) * 100);

  return (
    <div className="relative z-10 flex flex-col justify-between h-full w-full max-w-[440px] mx-auto px-3 pt-2.5 pb-3 select-none overflow-hidden">
      {/* Top HUD */}
      <header className="flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonClick();
            onPause();
          }}
          aria-label="مکث بازی"
          className="w-11 h-11 rounded-xl bg-[#0E7490] border-2 border-[#F59E0B] flex items-center justify-center text-[#FEF3C7] shadow-md active:scale-95 transition-transform"
        >
          <Pause className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center min-w-0">
          <div className="text-base sm:text-lg font-extrabold text-[#FEF3C7] leading-tight truncate">
            {isDailyChallenge ? 'چالش روزانه' : formatLevelTitle(level.id)}
          </div>
          <div className="text-[11px] text-[#99F6E4] font-medium truncate">
            {isDailyChallenge ? 'پاداش ویژه ۲۵ سکه' : `${chapter.title} · ${level.difficulty}`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playButtonClick();
            onOpenShop();
          }}
          aria-label={`موجودی سکه: ${toPersianDigits(snapshot.coins)}`}
          className="h-11 px-3 rounded-xl bg-[#0B1E3D]/90 border-2 border-[#F59E0B] flex items-center gap-1.5 shadow-md active:scale-95 transition-transform"
        >
          <CoinIcon className="w-5 h-5 shrink-0" />
          <span
            data-testid="hud-coins"
            className="font-black text-sm text-[#FDE047] tabular-nums"
          >
            {toPersianDigits(snapshot.coins)}
          </span>
        </button>
      </header>

      {/* Progress & Upper Answer Slots */}
      <section className="flex flex-col gap-2 my-1.5 shrink-0">
        <div className="flex items-center justify-between text-xs text-[#CBD5E1] px-1">
          <span data-testid="words-progress" className="tabular-nums font-semibold text-[#5EEAD4]">
            {toPersianDigits(foundAnswers.length)} از {toPersianDigits(level.answers.length)} واژه
          </span>
          <div className="flex-1 mx-3 h-2 rounded-full bg-[#0B1E3D] border border-[#0FA3B1]/40 overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-[#2DD4BF] to-[#FBBF24] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setDrawerTab(foundAnswers.length > 0 ? 'meanings' : 'bonus');
              setShowBonusDrawer(true);
            }}
            aria-label="فرهنگ واژه‌ها و کلمات اضافی"
            className="flex items-center gap-1 text-[#FDE68A] hover:text-white font-bold tabular-nums py-1 px-2 rounded-lg bg-[#0B1E3D]/70 border border-[#F59E0B]/40"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#5EEAD4]" />
            <span>{toPersianDigits(foundBonusWords.length)}</span>
          </button>
        </div>

        <AnswerBoard
          answers={level.answers}
          foundAnswers={foundAnswers}
          revealedLetters={revealedLetters}
          recentlyFoundWord={recentlyFoundWord}
          onSelectSolvedWord={(word) => {
            soundEngine.playButtonClick();
            setSelectedWord(word);
            setDrawerTab('meanings');
            setShowBonusDrawer(true);
          }}
        />
      </section>

      {/* Live Word Preview / Feedback Strip */}
      <div className="min-h-10 flex items-center justify-center shrink-0">
        {activePreview ? (
          <div
            data-testid="word-preview"
            className="px-5 py-1.5 rounded-xl bg-gradient-to-b from-[#FDE047] to-[#D97706] text-[#0B1E3D] font-black text-xl tracking-wide shadow-[0_4px_14px_rgba(245,158,11,0.45)] border-2 border-[#FFFBEB]"
          >
            {activePreview}
          </div>
        ) : foundAnswers.length === level.answers.length && completeError && !isSubmittingComplete ? (
          <button
            type="button"
            onClick={() =>
              triggerComplete(foundAnswers, foundBonusWords.length, hintsUsed, bestCombo)
            }
            className="px-5 py-2 rounded-xl bg-gradient-to-b from-[#22C55E] to-[#15803D] border-2 border-[#FEF08A] text-white font-black text-xs sm:text-sm shadow-lg active:scale-95 transition-transform"
          >
            تلاش مجدد و ادامه به مرحله بعد
          </button>
        ) : feedback ? (
          <div
            data-testid="word-feedback"
            className={`px-4 py-1.5 rounded-xl font-bold text-xs sm:text-sm border shadow-md ${
              shakePreview ? 'animate-aamoza-shake' : ''
            } ${
              feedback.tone === 'success'
                ? 'bg-[#16A34A] text-white border-[#86EFAC]'
                : feedback.tone === 'bonus'
                ? 'bg-[#0E7490] text-[#FEF08A] border-[#2DD4BF]'
                : feedback.tone === 'error'
                ? 'bg-[#991B1B]/95 text-[#FEE2E2] border-[#F87171]'
                : 'bg-[#0B1E3D]/95 text-[#FDE68A] border-[#F59E0B]/60'
            }`}
          >
            {feedback.text}
          </div>
        ) : (
          <p className="text-xs text-[#94A3B8]">
            انگشت خود را روی حروف بکشید تا واژه بسازید
          </p>
        )}
      </div>

      {/* Lower Letter Wheel + Hint Controls */}
      <section className="flex flex-col items-center justify-end gap-2.5 pb-1 shrink-0">
        <LetterWheel
          letters={wheelLetters}
          disabled={isSubmittingComplete}
          onSelectionChange={setActivePreview}
          onSubmitWord={handleSubmitWord}
        />

        {/* 3 Hint Controls */}
        <div className="w-full grid grid-cols-3 gap-2 pt-0.5">
          <button
            type="button"
            disabled={busyHint}
            onClick={() => handleHint('letter')}
            className="h-12 px-2 rounded-xl bg-gradient-to-b from-[#134E6F] to-[#0B2948] border-2 border-[#F59E0B]/80 flex items-center justify-center gap-1.5 text-[#FEF3C7] shadow-md active:scale-95 transition-transform disabled:opacity-50"
          >
            <Lightbulb className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <div className="flex flex-col items-start leading-tight">
              <span className="text-xs font-extrabold whitespace-nowrap">یک حرف</span>
              <span className="text-[10px] text-[#FDE047] tabular-nums">۱۲ سکه</span>
            </div>
          </button>

          <button
            type="button"
            disabled={busyHint}
            onClick={() => handleHint('shuffle')}
            className="h-12 px-2 rounded-xl bg-gradient-to-b from-[#0E7490] to-[#083344] border-2 border-[#2DD4BF]/70 flex items-center justify-center gap-1.5 text-[#FEF3C7] shadow-md active:scale-95 transition-transform disabled:opacity-50"
          >
            <Shuffle className="w-4 h-4 text-[#5EEAD4] shrink-0" />
            <div className="flex flex-col items-start leading-tight">
              <span className="text-xs font-extrabold whitespace-nowrap">چیدمان</span>
              <span className="text-[10px] text-[#99F6E4] tabular-nums">۱۸ سکه</span>
            </div>
          </button>

          <button
            type="button"
            disabled={busyHint}
            onClick={() => handleHint('word')}
            className="h-12 px-2 rounded-xl bg-gradient-to-b from-[#134E6F] to-[#0B2948] border-2 border-[#F59E0B]/80 flex items-center justify-center gap-1.5 text-[#FEF3C7] shadow-md active:scale-95 transition-transform disabled:opacity-50"
          >
            <Wand2 className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <div className="flex flex-col items-start leading-tight">
              <span className="text-xs font-extrabold whitespace-nowrap">یک کلمه</span>
              <span className="text-[10px] text-[#FDE047] tabular-nums">۴۵ سکه</span>
            </div>
          </button>
        </div>
      </section>

      {/* Word Meanings & Bonus Words Drawer */}
      {showBonusDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-label="فرهنگ واژه‌ها و واژه‌های اضافی"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#0B1E3D] border-2 border-[#F59E0B] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-[#FDE047] font-extrabold text-base">
                <BookOpen className="w-5 h-5 text-[#2DD4BF]" />
                <span>فرهنگ واژه‌های مرحله</span>
              </div>
              <button
                type="button"
                onClick={() => setShowBonusDrawer(false)}
                className="px-3 py-1 rounded-lg bg-[#1E3A5F] text-xs font-bold text-white"
              >
                بستن
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#07142B] mb-3">
              <button
                type="button"
                onClick={() => setDrawerTab('meanings')}
                className={`h-8 rounded-lg text-xs font-extrabold transition-colors ${
                  drawerTab === 'meanings' ? 'bg-[#0FA3B1] text-[#07142B]' : 'text-[#CBD5E1]'
                }`}
              >
                معنی واژه‌ها ({toPersianDigits(foundAnswers.length)})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('bonus')}
                className={`h-8 rounded-lg text-xs font-extrabold transition-colors ${
                  drawerTab === 'bonus' ? 'bg-[#F59E0B] text-[#07142B]' : 'text-[#CBD5E1]'
                }`}
              >
                واژه‌های اضافی ({toPersianDigits(foundBonusWords.length)})
              </button>
            </div>

            {drawerTab === 'meanings' ? (
              foundAnswers.length === 0 && !selectedWord ? (
                <p className="text-sm text-[#CBD5E1] py-4 text-center leading-relaxed">
                  پس از پیدا کردن هر واژه، روی آن در جدول بزنید تا معنی و توضیحات فارسی آن نمایش داده شود.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-60 overflow-y-auto aamoza-scroll py-1">
                  {Array.from(
                    new Set(selectedWord ? [selectedWord, ...foundAnswers] : foundAnswers)
                  ).map((word) => {
                    const info = getWordMeaning(word, level.category);
                    const isFocused = selectedWord === word;
                    return (
                      <div
                        key={word}
                        className={`p-3 rounded-xl border ${
                          isFocused
                            ? 'bg-[#0E4D64]/80 border-[#FBBF24]'
                            : 'bg-[#07142B]/80 border-[#0FA3B1]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-black text-sm text-[#FDE047]">{info.word}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#0E7490] text-[#99F6E4]">
                            {info.categoryLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#E2E8F0] leading-relaxed">{info.meaning}</p>
                      </div>
                    );
                  })}
                </div>
              )
            ) : foundBonusWords.length === 0 ? (
              <p className="text-sm text-[#CBD5E1] py-4 text-center leading-relaxed">
                هر واژه معتبر فارسی دیگری که با این حروف بسازید، اینجا ذخیره می‌شود و ${toPersianDigits(BONUS_WORD_REWARD)} سکه جایزه دارد!
              </p>
            ) : (
              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto aamoza-scroll py-1">
                <div className="flex flex-wrap gap-2">
                  {foundBonusWords.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setSelectedWord(w);
                        setDrawerTab('meanings');
                      }}
                      className="px-3 py-1 rounded-lg bg-[#0E7490] hover:bg-[#0FA3B1] text-[#FEF3C7] font-bold text-sm border border-[#2DD4BF]/50"
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#94A3B8] pt-1">
                  برای مشاهده معنی، روی هر واژه ضربه بزنید.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
