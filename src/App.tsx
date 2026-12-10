import { INITIAL_COINS, MAX_REWARDED_ADS_PER_DAY } from './data/economy';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TOTAL_LEVELS,
  getChapterForLevel,
  getDailyChallengeLevel,
  getLevel,
} from './data/levelEngine';
import { toPersianDigits } from './data/persianLexicon';
import { AudioSettings, soundEngine } from './audio/soundEngine';
import { gameApi, PlayerSnapshot } from './security/gameClient';
import {
  AamozaEmblem,
  ElderAndCatHeroArtwork,
  PersianPalaceBackdrop,
} from './components/PersianArtwork';
import { TitleScreen } from './components/TitleScreen';
import { ChapterMapScreen } from './components/ChapterMapScreen';
import { GamePlayScreen } from './components/GamePlayScreen';
import {
  DailyChallengeModal,
  PauseModal,
  ProfileModal,
  SettingsModal,
  ShopModal,
  VictoryModal,
} from './components/Modals';

type ScreenView = 'title' | 'chapters' | 'playing';
type ActiveModal =
  | null
  | 'pause'
  | 'victory'
  | 'daily'
  | 'shop'
  | 'profile'
  | 'settings';

const FALLBACK_SNAPSHOT: PlayerSnapshot = {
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

export default function App() {
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<PlayerSnapshot>(FALLBACK_SNAPSHOT);
  const [view, setView] = useState<ScreenView>('title');
  const [activeLevelId, setActiveLevelId] = useState(1);
  const [isDailyChallenge, setIsDailyChallenge] = useState(false);
  const [restartCounter, setRestartCounter] = useState(0);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    soundEngine.getSettings()
  );
  const [victoryResult, setVictoryResult] = useState<{
    earnedCoins: number;
    stars: number;
    bonusCount: number;
    bestCombo?: number;
    isDaily: boolean;
  } | null>(null);

  const dailyDateKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Initialize server-verified session and auto-start background music on mount
  useEffect(() => {
    let mounted = true;
    soundEngine.tryAutoStartMusic();
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    gameApi
      .initSession()
      .then((snap) => {
        if (!mounted) return;
        setSnapshot(snap);
        setActiveLevelId(snap.unlockedLevel);
        if (autoStart) {
          setIsDailyChallenge(false);
          setView('playing');
        }
      })
      .catch(() => {
        if (!mounted) return;
        if (autoStart) {
          setView('playing');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Handle Android system back: pause gameplay, dismiss overlays, return from map, or exit title.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let listener: { remove: () => Promise<void> } | undefined;
    CapacitorApp.addListener('backButton', () => {
      if (loading) return;
      if (activeModal) {
        if (activeModal === 'victory') {
          setActiveModal(null);
          setView('title');
        } else {
          setActiveModal(null);
        }
        return;
      }
      if (view === 'playing') {
        setActiveModal('pause');
      } else if (view === 'chapters') {
        setView('title');
      } else {
        void CapacitorApp.exitApp();
      }
    }).then((handle) => {
      if (disposed) void handle.remove();
      else listener = handle;
    }).catch(() => {
      // Native back listener may be unavailable in preview or a test harness.
    });
    return () => {
      disposed = true;
      if (listener) void listener.remove();
    };
  }, [loading, activeModal, view]);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    if (activeModal === 'victory') {
      document.body.dataset.state = 'gameover';
    } else if (activeModal === 'pause') {
      document.body.dataset.state = 'paused';
    } else if (view === 'playing') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [view, activeModal]);

  const startLevel = useCallback((levelId: number, daily = false) => {
    soundEngine.unlockAndStartMusic();
    setIsDailyChallenge(daily);
    setActiveLevelId(levelId);
    setActiveModal(null);
    setVictoryResult(null);
    setView('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Keyboard shortcuts: Enter/Space on title starts game; Escape/P pauses active play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (loading) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (view === 'title' && !activeModal && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startLevel(snapshot.unlockedLevel, false);
      } else if (view === 'playing' && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'pause' ? null : prev === null ? 'pause' : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, view, activeModal, snapshot.unlockedLevel, startLevel]);

  const currentLevel = useMemo(() => {
    if (isDailyChallenge) {
      return getDailyChallengeLevel(dailyDateKey);
    }
    return getLevel(activeLevelId);
  }, [isDailyChallenge, dailyDateKey, activeLevelId]);

  const currentChapter = useMemo(
    () => getChapterForLevel(currentLevel.id),
    [currentLevel.id]
  );

  const handleUpdateAudio = (partial: Partial<AudioSettings>) => {
    const updated = soundEngine.updateSettings(partial);
    setAudioSettings(updated);
  };

  if (loading) {
    return (
      <main className="relative min-h-[100dvh] flex items-center justify-center overflow-hidden">
        <PersianPalaceBackdrop />
        <div className="relative z-10 flex flex-col items-center gap-4 p-6">
          <AamozaEmblem compact />
          <p className="text-sm font-bold text-[#FDE68A]">در حال آماده‌سازی دنیای عاموزا...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-[100dvh] w-full flex items-center justify-center overflow-hidden">
      <PersianPalaceBackdrop />

      {/* Desktop Companion Frame + Centered Portrait Game Shell */}
      <div className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-center gap-10 lg:px-8">
        {/* Desktop Side Lore & Companion Panel (hidden on mobile portrait) */}
        <aside className="hidden lg:flex flex-col justify-between w-80 h-[660px] rounded-3xl bg-[#0B1E3D]/85 border-2 border-[#F59E0B]/45 p-6 shadow-2xl">
          <div className="flex flex-col gap-3">
            <div className="text-lg font-black text-[#FEF08A]">ماجراجویی واژه‌ها</div>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">
              انگشت خود را روی حروف بکشید، واژه‌های پنهان فارسی را کشف کنید و از میان{' '}
              <span className="font-black text-[#FDE047] tabular-nums">
                {toPersianDigits(TOTAL_LEVELS)}
              </span>{' '}
              مرحله ماجراجویی عبور نمایید.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#07142B]/80 border border-[#0FA3B1]/45 flex flex-col gap-2">
            <div className="text-xs text-[#99F6E4] font-bold">فصل کنونی</div>
            <div className="text-base font-black text-[#FEF3C7]">{currentChapter.title}</div>
            <div className="text-xs text-[#CBD5E1]">{currentChapter.subtitle}</div>
            <div className="pt-2 mt-1 border-t border-[#1E3A5F] flex items-center justify-between text-xs">
              <span className="text-[#94A3B8]">واژه‌های کشف‌شده</span>
              <span className="font-black text-[#FDE047] tabular-nums">
                {toPersianDigits(snapshot.totalWordsFound)}
              </span>
            </div>
          </div>

          {view === 'playing' ? (
            <ElderAndCatHeroArtwork className="w-full h-44" />
          ) : (
            <div className="p-4 rounded-2xl bg-[#07142B]/75 border border-[#F59E0B]/35 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="font-extrabold text-[#FDE68A] mb-1">نکته بازی</div>
              واژه‌های اضافی معتبر فارسی در هر مرحله برای شما ۳ سکه جایزه اضافه به همراه دارند.
            </div>
          )}
        </aside>

        {/* Portrait Mobile Game Viewport Shell */}
        <div className="w-full max-w-[440px] h-[100dvh] lg:h-[780px] lg:max-h-[92dvh] lg:rounded-[34px] lg:border-[3px] lg:border-[#F59E0B]/80 lg:shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden relative bg-[#07142B]/65">
          {view === 'title' && (
            <TitleScreen
              snapshot={snapshot}
              musicEnabled={audioSettings.musicEnabled}
              onToggleMusic={() =>
                handleUpdateAudio({ musicEnabled: !audioSettings.musicEnabled })
              }
              onStartContinue={() => startLevel(snapshot.unlockedLevel, false)}
              onOpenChapters={() => setView('chapters')}
              onOpenDaily={() => setActiveModal('daily')}
              onOpenShop={() => setActiveModal('shop')}
              onOpenProfile={() => setActiveModal('profile')}
              onOpenSettings={() => setActiveModal('settings')}
            />
          )}

          {view === 'chapters' && (
            <ChapterMapScreen
              snapshot={snapshot}
              onSelectLevel={(lvlId) => startLevel(lvlId, false)}
              onBack={() => setView('title')}
            />
          )}

          {view === 'playing' && (
            <GamePlayScreen
              key={`${currentLevel.id}-${isDailyChallenge ? 'd' : 'n'}-${restartCounter}`}
              level={currentLevel}
              isDailyChallenge={isDailyChallenge}
              dailyDateKey={dailyDateKey}
              snapshot={snapshot}
              onSnapshotUpdate={setSnapshot}
              onLevelCompleted={(res) => {
                setVictoryResult(res);
                setActiveModal('victory');
              }}
              onPause={() => setActiveModal('pause')}
              onOpenShop={() => setActiveModal('shop')}
            />
          )}
        </div>
      </div>

      {/* Modals */}
      {activeModal === 'victory' && victoryResult && (
        <VictoryModal
          levelId={currentLevel.id}
          earnedCoins={victoryResult.earnedCoins}
          stars={victoryResult.stars}
          bonusCount={victoryResult.bonusCount}
          bestCombo={victoryResult.bestCombo}
          isDaily={victoryResult.isDaily}
          dailyDateKey={dailyDateKey}
          onNextLevel={() => {
            if (victoryResult.isDaily) {
              setActiveModal(null);
              setView('title');
            } else {
              const nextId = Math.min(TOTAL_LEVELS, currentLevel.id + 1);
              startLevel(nextId, false);
            }
          }}
          onBackHome={() => {
            setActiveModal(null);
            setView('title');
          }}
        />
      )}

      {activeModal === 'pause' && (
        <PauseModal
          onResume={() => setActiveModal(null)}
          onRestart={() => {
            setActiveModal(null);
            setRestartCounter((c) => c + 1);
          }}
          onMap={() => {
            setActiveModal(null);
            setView('chapters');
          }}
          onSettings={() => setActiveModal('settings')}
          onHome={() => {
            setActiveModal(null);
            setView('title');
          }}
        />
      )}

      {activeModal === 'daily' && (
        <DailyChallengeModal
          snapshot={snapshot}
          dailyDateKey={dailyDateKey}
          onSnapshotUpdate={setSnapshot}
          onStartDaily={() => startLevel(currentLevel.id, true)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'shop' && (
        <ShopModal
          snapshot={snapshot}
          onSnapshotUpdate={setSnapshot}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'profile' && (
        <ProfileModal
          snapshot={snapshot}
          onSnapshotUpdate={setSnapshot}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          audioSettings={audioSettings}
          onUpdateAudio={handleUpdateAudio}
          onClose={() => setActiveModal(null)}
        />
      )}
    </main>
  );
}
