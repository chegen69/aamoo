import { unwrapSignedCache, wrapSignedCache } from '../security/antiTamper';

export interface AudioSettings {
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  hapticsEnabled: boolean;
}

export const SEAMLESS_PLAYLIST_SRC = '/assets/aamoza_bg_playlist.mp3';

export const BACKGROUND_MUSIC_TRACKS: readonly string[] = [
  '/assets/aistudio/___________1__5f642b47.mp3',
  '/assets/aistudio/___________2__30e882c3.mp3',
  '/assets/aistudio/___________3__b2eb271e.mp3',
  '/assets/aistudio/__________c085ae63.mp3',
];

// Exact segment durations (seconds) of the 4 seamlessly concatenated tracks
const TRACK_SEGMENT_DURATIONS = [216.29, 203.5, 203.02, 204.89] as const;

const DEFAULT_SETTINGS: AudioSettings = {
  musicEnabled: true,
  musicVolume: 0.38,
  sfxEnabled: true,
  sfxVolume: 0.7,
  hapticsEnabled: true,
};

const STORAGE_KEY = 'aamoza_audio_prefs_v2';

// Persian-inspired gentle scale frequencies for tactile swipe notes
const SELECTION_SCALE = [293.66, 329.63, 349.23, 392.0, 440.0, 523.25, 587.33, 659.25];

class AamozaAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private musicStarted = false;
  private gestureUnlockBound = false;
  private settings: AudioSettings;

  constructor() {
    this.settings = this.loadSettings();
    if (typeof window !== 'undefined') {
      this.ensureMusicElement();
      this.bindFirstGestureUnlock();
      this.bindVisibilityResume();
    }
  }

  private loadSettings(): AudioSettings {
    if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const res = unwrapSignedCache<AudioSettings>(raw, 'audio_prefs');
      if (res.ok) {
        const mv = Number(res.data.musicVolume);
        const sv = Number(res.data.sfxVolume);
        return {
          musicEnabled: Boolean(res.data.musicEnabled),
          musicVolume: Number.isFinite(mv) ? Math.max(0, Math.min(1, mv)) : DEFAULT_SETTINGS.musicVolume,
          sfxEnabled: Boolean(res.data.sfxEnabled),
          sfxVolume: Number.isFinite(sv) ? Math.max(0, Math.min(1, sv)) : DEFAULT_SETTINGS.sfxVolume,
          hapticsEnabled: Boolean(res.data.hapticsEnabled),
        };
      }
    } catch {
      // Ignore storage access errors
    }
    return { ...DEFAULT_SETTINGS };
  }

  private bindVisibilityResume(): void {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.settings.musicEnabled) {
        const audio = this.musicEl;
        if (audio && audio.paused) {
          this.startMusicLoop();
        }
      }
    });
  }

  private bindFirstGestureUnlock(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;

    const events: Array<keyof WindowEventMap> = [
      'click',
      'touchend',
      'pointerup',
      'pointerdown',
      'keydown',
    ];

    const detach = () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleGesture, true);
      }
      this.gestureUnlockBound = false;
    };

    const handleGesture = () => {
      if (!this.settings.musicEnabled) return;
      this.ensureContext();
      this.startMusicLoop(() => {
        detach();
      });
    };

    for (const evt of events) {
      window.addEventListener(evt, handleGesture, { capture: true, passive: true });
    }
  }

  public tryAutoStartMusic(): void {
    if (!this.settings.musicEnabled) return;
    this.startMusicLoop();
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public getPlaylistState(): {
    tracks: readonly string[];
    playlistSrc: string;
    currentTrackIndex: number;
    currentTrackSrc: string;
    isPlaying: boolean;
    loop: boolean;
    currentTime: number;
    duration: number;
  } {
    const audio = this.musicEl;
    const t = audio?.currentTime ?? 0;
    let accum = 0;
    let segIdx = 0;
    for (let i = 0; i < TRACK_SEGMENT_DURATIONS.length; i++) {
      accum += TRACK_SEGMENT_DURATIONS[i];
      if (t < accum) {
        segIdx = i;
        break;
      }
      segIdx = i;
    }

    return {
      tracks: BACKGROUND_MUSIC_TRACKS,
      playlistSrc: SEAMLESS_PLAYLIST_SRC,
      currentTrackIndex: segIdx,
      currentTrackSrc: BACKGROUND_MUSIC_TRACKS[segIdx],
      isPlaying: Boolean(audio && !audio.paused),
      loop: Boolean(audio?.loop),
      currentTime: t,
      duration: Number.isFinite(audio?.duration) ? audio!.duration : 0,
    };
  }

  public updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    this.settings = { ...this.settings, ...partial };
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          STORAGE_KEY,
          wrapSignedCache(this.settings, 'audio_prefs')
        );
      }
    } catch {
      // Ignore storage errors
    }
    this.syncGains();
    if (this.settings.musicEnabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
    return this.getSettings();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.syncGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureMusicElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.musicEl) return this.musicEl;

    const audio = new Audio(SEAMLESS_PLAYLIST_SRC);
    audio.preload = 'auto';
    audio.loop = true;
    audio.volume = this.settings.musicEnabled ? this.settings.musicVolume : 0;

    audio.addEventListener('playing', () => {
      this.musicStarted = true;
    });

    // Defensive fallback in case any browser fails native loop at stream end
    audio.addEventListener('ended', () => {
      if (this.settings.musicEnabled) {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors
        }
        audio.play().catch(() => {
          this.bindFirstGestureUnlock();
        });
      }
    });

    this.musicEl = audio;
    return audio;
  }

  private syncGains(): void {
    const vol = this.settings.musicEnabled
      ? Math.max(0, Math.min(1, this.settings.musicVolume))
      : 0;
    if (this.musicEl) {
      this.musicEl.volume = vol;
    }
    if (this.ctx && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(
        this.settings.sfxEnabled ? this.settings.sfxVolume * 0.35 : 0,
        now,
        0.02
      );
    }
  }

  public unlockAndStartMusic(): void {
    this.ensureContext();
    if (this.settings.musicEnabled) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(onPlaying?: () => void): void {
    if (!this.settings.musicEnabled) return;
    const audio = this.ensureMusicElement();
    if (!audio) return;

    audio.muted = false;
    audio.loop = true;
    audio.volume = Math.max(0, Math.min(1, this.settings.musicVolume));

    if (!audio.paused) {
      this.musicStarted = true;
      onPlaying?.();
      return;
    }

    audio
      .play()
      .then(() => {
        this.musicStarted = true;
        onPlaying?.();
      })
      .catch(() => {
        this.musicStarted = false;
      });
  }

  public stopMusicLoop(): void {
    if (this.musicEl && !this.musicEl.paused) {
      this.musicEl.pause();
    }
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.settings.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported environments
      }
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    delay = 0,
    volumeMultiplier = 1
  ): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.5 * volumeMultiplier, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playLetterSelect(stepIndex: number): void {
    const freq = SELECTION_SCALE[Math.min(stepIndex, SELECTION_SCALE.length - 1)];
    this.playTone(freq, 0.14, 'triangle', 0, 0.9);
    this.vibrate(10);
  }

  public playWordConnect(): void {
    this.playTone(392, 0.09, 'sine', 0, 0.55);
  }

  public playCorrectWord(): void {
    this.playTone(523.25, 0.16, 'triangle', 0, 1);
    this.playTone(659.25, 0.18, 'triangle', 0.07, 1);
    this.playTone(783.99, 0.28, 'sine', 0.14, 1);
    this.vibrate([16, 30, 18]);
  }

  public playBonusWord(): void {
    this.playTone(587.33, 0.14, 'sine', 0, 0.9);
    this.playTone(783.99, 0.16, 'sine', 0.08, 0.9);
    this.playTone(1046.5, 0.25, 'triangle', 0.16, 1);
    this.vibrate(20);
  }

  public playInvalidWord(): void {
    this.playTone(185, 0.12, 'triangle', 0, 0.7);
    this.playTone(155, 0.16, 'triangle', 0.07, 0.65);
    this.vibrate(25);
  }

  public playCoinReward(): void {
    this.playTone(987.77, 0.11, 'sine', 0, 0.8);
    this.playTone(1318.5, 0.22, 'sine', 0.07, 0.9);
  }

  public playLevelComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.35, 'triangle', idx * 0.09, 1);
    });
    this.vibrate([25, 40, 25, 40, 45]);
  }

  public playButtonClick(): void {
    this.playTone(440, 0.06, 'sine', 0, 0.45);
  }
}

export const soundEngine = new AamozaAudioEngine();
