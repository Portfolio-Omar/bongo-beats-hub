import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import { Song } from '@/types/music';
import { Capacitor } from '@capacitor/core';
import { MediaSession } from '@capgo/capacitor-media-session';
import { getOfflineAudioBlob } from '@/lib/offline-music';
import { EQ_PRESETS, EQPreset, AudioFXState } from '@/hooks/useAudioFX';

interface SleepTimerState {
  active: boolean;
  remaining: number; // seconds remaining
  duration: number; // total seconds
}

interface AudioContextType {
  currentSong: Song | null;
  isCurrentSongOffline: boolean;
  isPlaying: boolean;
  playlist: Song[];
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffled: boolean;
  isRepeating: boolean;
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  sleepTimer: SleepTimerState;
  fxState: AudioFXState;
  analyserNode: AnalyserNode | null;
  playSong: (song: Song, playlist?: Song[], startAt?: number) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  seekTo: (time: number) => void;
  audioRef: React.RefObject<HTMLAudioElement>;
  setPlaylist: (songs: Song[]) => void;
  addToQueue: (song: Song) => void;
  removeFromQueue: (songId: string) => void;
  toggleCrossfade: () => void;
  setCrossfadeDuration: (seconds: number) => void;
  setSleepTimer: (minutes: number) => void;
  cancelSleepTimer: () => void;
  // FX controls
  toggleEQ: () => void;
  setEQPreset: (preset: EQPreset) => void;
  setEQBandGain: (index: number, gain: number) => void;
  setVolumeBoost: (value: number) => void;
  toggleBassBoost: () => void;
  setBassGain: (gain: number) => void;
  // Explicit playback control (used by social listening sync — no toggle ambiguity)
  pausePlayback: () => void;
  resumePlayback: () => void;
}

const AudioCtx = createContext<AudioContextType | undefined>(undefined);

export const useAudio = () => {
  const context = useContext(AudioCtx);
  if (!context) throw new Error('useAudio must be used within an AudioProvider');
  return context;
};

const DEFAULT_FX: AudioFXState = {
  eqEnabled: false,
  preset: 'flat',
  bands: [...EQ_PRESETS.flat.gains],
  volumeBoost: 100,
  bassBoostEnabled: false,
  bassBoostGain: 6,
};

function loadFXState(): AudioFXState {
  try {
    const saved = localStorage.getItem('audioFX');
    return saved ? { ...DEFAULT_FX, ...JSON.parse(saved) } : DEFAULT_FX;
  } catch { return DEFAULT_FX; }
}

const EQ_BANDS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isCurrentSongOffline, setIsCurrentSongOffline] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playlist, setPlaylist] = useState<Song[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);
  const [crossfadeEnabled, setCrossfadeEnabled] = useState(() => localStorage.getItem('crossfade') === 'true');
  const [crossfadeDuration, setCrossfadeDurationState] = useState(() => {
    const saved = localStorage.getItem('crossfadeDuration');
    return saved ? parseInt(saved) : 3;
  });
  const [sleepTimer, setSleepTimerState] = useState<SleepTimerState>({ active: false, remaining: 0, duration: 0 });
  const [fxState, setFxState] = useState<AudioFXState>(loadFXState);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const playRequestRef = useRef(0);
  const offlineObjectUrlRef = useRef<string | null>(null);
  const webAudioCtxRef = useRef<globalThis.AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioChainInitRef = useRef(false);
  const sleepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const crossfadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMediaPositionUpdateRef = useRef(0);
  const lastUiTimeUpdateRef = useRef(-1);
  const mediaActionsRef = useRef({ play: () => {}, pause: () => {}, next: () => {}, previous: () => {} });

  // Persist FX state
  useEffect(() => {
    localStorage.setItem('audioFX', JSON.stringify(fxState));
  }, [fxState]);

  useEffect(() => {
    localStorage.setItem('crossfade', String(crossfadeEnabled));
  }, [crossfadeEnabled]);

  useEffect(() => {
    localStorage.setItem('crossfadeDuration', String(crossfadeDuration));
  }, [crossfadeDuration]);

  // --- Persist listening session so users can resume where they left off ---
  useEffect(() => {
    if (!currentSong) return;
    const save = () => {
      try {
        localStorage.setItem('continueListening', JSON.stringify({
          song: currentSong,
          queue: playlist.filter(s => s.id !== currentSong.id),
          position: audioRef.current?.currentTime || 0,
          duration: audioRef.current?.duration || 0,
          savedAt: Date.now(),
        }));
      } catch {}
    };
    const interval = setInterval(save, 5000);
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    return () => {
      clearInterval(interval);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('beforeunload', save);
    };
  }, [currentSong, playlist]);

  // --- Web Audio Chain (singleton) ---
  const initAudioChain = useCallback(() => {
    if (audioChainInitRef.current || !audioRef.current) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      webAudioCtxRef.current = ctx;

      const source = ctx.createMediaElementSource(audioRef.current);
      sourceRef.current = source;

      // EQ filters
      const filters = EQ_BANDS.map((freq, i) => {
        const f = ctx.createBiquadFilter();
        f.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.4;
        f.gain.value = fxState.eqEnabled ? fxState.bands[i] : 0;
        return f;
      });
      eqFiltersRef.current = filters;

      // Bass boost
      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 100;
      bassFilter.gain.value = fxState.bassBoostEnabled ? fxState.bassBoostGain : 0;
      bassFilterRef.current = bassFilter;

      // Gain (volume booster)
      const gainNode = ctx.createGain();
      gainNode.gain.value = fxState.volumeBoost / 100;
      gainNodeRef.current = gainNode;

      // Analyser
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      setAnalyserNode(analyser);

      // Chain: source → EQ → bass → gain → analyser → destination
      let last: AudioNode = source;
      filters.forEach(f => { last.connect(f); last = f; });
      last.connect(bassFilter);
      bassFilter.connect(gainNode);
      gainNode.connect(analyser);
      analyser.connect(ctx.destination);

      audioChainInitRef.current = true;
    } catch (e) {
      console.warn('Audio chain init failed:', e);
    }
  }, []);

  // Init on first play
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const handlePlay = () => {
      // Keep Android's WebView on the lightweight native audio-element path by default.
      // Building a 10-band Web Audio graph on every first play can stall low-memory phones.
      const fxNeeded = fxState.eqEnabled || fxState.bassBoostEnabled || fxState.volumeBoost !== 100;
      if (!audioChainInitRef.current && (Capacitor.getPlatform() !== 'android' || fxNeeded)) initAudioChain();
      if (webAudioCtxRef.current?.state === 'suspended') {
        void webAudioCtxRef.current.resume().catch(() => undefined);
      }
    };
    el.addEventListener('play', handlePlay);
    return () => el.removeEventListener('play', handlePlay);
  }, [initAudioChain, fxState.eqEnabled, fxState.bassBoostEnabled, fxState.volumeBoost]);

  // Sync EQ bands
  useEffect(() => {
    eqFiltersRef.current.forEach((f, i) => {
      f.gain.value = fxState.eqEnabled ? fxState.bands[i] : 0;
    });
  }, [fxState.eqEnabled, fxState.bands]);

  // Sync bass boost
  useEffect(() => {
    if (bassFilterRef.current) {
      bassFilterRef.current.gain.value = fxState.bassBoostEnabled ? fxState.bassBoostGain : 0;
    }
  }, [fxState.bassBoostEnabled, fxState.bassBoostGain]);

  // Sync volume boost
  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = fxState.volumeBoost / 100;
    }
  }, [fxState.volumeBoost]);

  // --- Crossfade logic ---
  const startCrossfadeToNext = useCallback(() => {
    if (!audioRef.current || !crossfadeEnabled) return false;
    // fade out current
    const el = audioRef.current;
    const fadeDur = crossfadeDuration * 1000;
    const startVol = el.volume;
    const fadeStart = Date.now();

    const fadeOut = () => {
      const elapsed = Date.now() - fadeStart;
      const progress = Math.min(elapsed / fadeDur, 1);
      el.volume = startVol * (1 - progress);
      if (progress < 1) {
        requestAnimationFrame(fadeOut);
      }
    };
    fadeOut();
    return true;
  }, [crossfadeEnabled, crossfadeDuration]);

  // --- Play Song ---
  const playSong = useCallback(async (song: Song, newPlaylist?: Song[], startAt?: number) => {
    const requestId = ++playRequestRef.current;
    setCurrentSong(song);
    setIsPlaying(false);
    if (newPlaylist) setPlaylist(newPlaylist);

    // Track recently played without storing audio data in localStorage.
    try {
      const recent: Song[] = JSON.parse(localStorage.getItem('recentlyPlayed') || '[]');
      localStorage.setItem('recentlyPlayed', JSON.stringify([song, ...recent.filter(s => s.id !== song.id)].slice(0, 20)));
    } catch {}

    if (crossfadeTimerRef.current) {
      clearTimeout(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }

    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;

    // Prefer a real audio Blob saved in IndexedDB. The object URL is recreated
    // each session because browser object URLs do not survive page reloads.
    let sourceUrl = song.audio_url;
    let usingOfflineCopy = false;
    let offlineBlob: Blob | null = null;
    try {
      offlineBlob = await getOfflineAudioBlob(song.id);
    } catch (error) {
      console.warn('Could not read offline song cache:', error);
    }
    if (requestId !== playRequestRef.current) return;
    if (offlineObjectUrlRef.current) {
      URL.revokeObjectURL(offlineObjectUrlRef.current);
      offlineObjectUrlRef.current = null;
    }
    if (offlineBlob) {
      offlineObjectUrlRef.current = URL.createObjectURL(offlineBlob);
      sourceUrl = offlineObjectUrlRef.current;
      usingOfflineCopy = true;
    }

    setIsCurrentSongOffline(usingOfflineCopy);
    el.volume = crossfadeEnabled ? 0 : volume;
    el.removeAttribute('crossorigin');
    if (!usingOfflineCopy) el.crossOrigin = 'anonymous';
    el.src = sourceUrl;
    el.load();

    const startFrom = startAt && startAt > 1 ? startAt : 0;
    if (startFrom > 0) {
      const onMeta = () => {
        if (requestId === playRequestRef.current && audioRef.current) {
          try { audioRef.current.currentTime = startFrom; } catch {}
        }
        el.removeEventListener('loadedmetadata', onMeta);
      };
      el.addEventListener('loadedmetadata', onMeta);
    }

    try {
      await el.play();
      if (requestId !== playRequestRef.current) return;
      setIsPlaying(true);
      if (crossfadeEnabled) {
        const fadeDur = crossfadeDuration * 1000;
        const fadeStart = Date.now();
        const fadeIn = () => {
          if (!audioRef.current || requestId !== playRequestRef.current) return;
          const progress = Math.min((Date.now() - fadeStart) / fadeDur, 1);
          audioRef.current.volume = volume * progress;
          if (progress < 1) requestAnimationFrame(fadeIn);
        };
        fadeIn();
      }
    } catch (error) {
      if (requestId === playRequestRef.current) {
        console.error('Play error:', error);
        setIsPlaying(false);
      }
    }
  }, [volume, crossfadeEnabled, crossfadeDuration]);

  const pausePlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, []);

  const resumePlayback = useCallback(() => {
    if (audioRef.current && currentSong) {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  }, [currentSong]);

  const togglePlayPause = useCallback(() => {
    if (!audioRef.current || !currentSong) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(console.error);
    }
  }, [isPlaying, currentSong]);

  const playNext = useCallback(() => {
    if (!currentSong || playlist.length === 0) return;
    const idx = playlist.findIndex(s => s.id === currentSong.id);
    const next = isShuffled
      ? Math.floor(Math.random() * playlist.length)
      : (idx + 1) % playlist.length;
    playSong(playlist[next], playlist);
  }, [currentSong, playlist, isShuffled, playSong]);

  const playPrevious = useCallback(() => {
    if (!currentSong || playlist.length === 0) return;
    const idx = playlist.findIndex(s => s.id === currentSong.id);
    const prev = isShuffled
      ? Math.floor(Math.random() * playlist.length)
      : idx === 0 ? playlist.length - 1 : idx - 1;
    playSong(playlist[prev], playlist);
  }, [currentSong, playlist, isShuffled, playSong]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    if (audioRef.current) audioRef.current.volume = v;
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(m => {
      if (audioRef.current) audioRef.current.muted = !m;
      return !m;
    });
  }, []);

  const toggleShuffle = useCallback(() => setIsShuffled(s => !s), []);
  const toggleRepeat = useCallback(() => setIsRepeating(r => !r), []);

  const seekTo = useCallback((time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }, []);

  const addToQueue = useCallback((song: Song) => {
    setPlaylist(prev => prev.some(s => s.id === song.id) ? prev : [...prev, song]);
  }, []);

  const removeFromQueue = useCallback((songId: string) => {
    setPlaylist(prev => prev.filter(s => s.id !== songId));
  }, []);

  // Crossfade toggles
  const toggleCrossfade = useCallback(() => setCrossfadeEnabled(c => !c), []);
  const setCrossfadeDuration = useCallback((s: number) => setCrossfadeDurationState(Math.max(1, Math.min(10, s))), []);

  // --- Sleep Timer ---
  const setSleepTimer = useCallback((minutes: number) => {
    if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
    const totalSeconds = minutes * 60;
    setSleepTimerState({ active: true, remaining: totalSeconds, duration: totalSeconds });

    sleepIntervalRef.current = setInterval(() => {
      setSleepTimerState(prev => {
        if (prev.remaining <= 1) {
          // Time's up - pause
          if (audioRef.current) {
            audioRef.current.pause();
            setIsPlaying(false);
          }
          if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
          return { active: false, remaining: 0, duration: 0 };
        }
        return { ...prev, remaining: prev.remaining - 1 };
      });
    }, 1000);
  }, []);

  const cancelSleepTimer = useCallback(() => {
    if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
    setSleepTimerState({ active: false, remaining: 0, duration: 0 });
  }, []);

  // --- FX Actions ---
  const toggleEQ = useCallback(() => setFxState(p => ({ ...p, eqEnabled: !p.eqEnabled })), []);
  const setEQPreset = useCallback((preset: EQPreset) => {
    if (preset === 'custom') setFxState(p => ({ ...p, preset: 'custom' }));
    else setFxState(p => ({ ...p, preset, bands: [...EQ_PRESETS[preset].gains] }));
  }, []);
  const setEQBandGain = useCallback((index: number, gain: number) => {
    setFxState(p => {
      const bands = [...p.bands];
      bands[index] = Math.max(-12, Math.min(12, gain));
      return { ...p, bands, preset: 'custom' };
    });
  }, []);
  const setVolumeBoost = useCallback((v: number) => {
    setFxState(p => ({ ...p, volumeBoost: Math.max(0, Math.min(200, v)) }));
  }, []);
  const toggleBassBoost = useCallback(() => setFxState(p => ({ ...p, bassBoostEnabled: !p.bassBoostEnabled })), []);
  const setBassGain = useCallback((g: number) => {
    setFxState(p => ({ ...p, bassBoostGain: Math.max(0, Math.min(12, g)) }));
  }, []);

  // Keep native lock-screen / notification actions connected to the latest player callbacks.
  mediaActionsRef.current = {
    play: () => {
      const el = audioRef.current;
      if (el) void el.play().then(() => setIsPlaying(true)).catch(error => console.warn('Media-session play failed:', error));
    },
    pause: () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    },
    next: playNext,
    previous: playPrevious,
  };

  // Android WebView needs a native MediaSession + mediaPlayback foreground service.
  // The plugin owns the service lifecycle while playback is active.
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const handlers: Array<[string, (details: { seekTime?: number | null }) => void]> = [
      ['play', () => mediaActionsRef.current.play()],
      ['pause', () => mediaActionsRef.current.pause()],
      ['stop', () => mediaActionsRef.current.pause()],
      ['nexttrack', () => mediaActionsRef.current.next()],
      ['previoustrack', () => mediaActionsRef.current.previous()],
      ['seekbackward', () => { if (audioRef.current) audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10); }],
      ['seekforward', () => { if (audioRef.current) audioRef.current.currentTime = Math.min(audioRef.current.duration || Infinity, audioRef.current.currentTime + 10); }],
      ['seekto', details => { if (audioRef.current && typeof details.seekTime === 'number') audioRef.current.currentTime = details.seekTime; }],
    ];

    handlers.forEach(([action, handler]) => {
      void MediaSession.setActionHandler({ action: action as any }, handler as any)
        .catch(error => console.warn('Could not register media action:', action, error));
    });

    return () => {
      handlers.forEach(([action]) => {
        void MediaSession.setActionHandler({ action: action as any }, null)
          .catch(() => undefined);
      });
      void MediaSession.setPlaybackState({ playbackState: 'none' }).catch(() => undefined);
    };
  }, []);

  // Publish the current track to Android's notification and lock screen.
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    if (!currentSong) {
      void MediaSession.setPlaybackState({ playbackState: 'none' }).catch(() => undefined);
      return;
    }
    void MediaSession.setMetadata({
      title: currentSong.title,
      artist: currentSong.artist,
      album: 'Bongo Old Skool',
      artwork: currentSong.cover_url ? [{ src: currentSong.cover_url, sizes: '512x512' }] : [],
    }).catch(error => console.warn('Could not update media metadata:', error));
  }, [currentSong]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    void MediaSession.setPlaybackState({
      playbackState: currentSong ? (isPlaying ? 'playing' : 'paused') : 'none',
    }).catch(error => console.warn('Could not update media playback state:', error));
  }, [isPlaying, currentSong]);

  // A foregrounded WebView may suspend its Web Audio graph while locked/backgrounded.
  // Resume the graph when the app becomes visible again without interrupting playback.
  useEffect(() => {
    const resumeAudioGraph = () => {
      if (document.visibilityState === 'visible' && isPlaying && webAudioCtxRef.current?.state === 'suspended') {
        void webAudioCtxRef.current.resume().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', resumeAudioGraph);
    return () => document.removeEventListener('visibilitychange', resumeAudioGraph);
  }, [isPlaying]);

  // --- Audio element handlers ---
  const handleTimeUpdate = useCallback(() => {
    if (!audioRef.current) return;
    const playbackTime = audioRef.current.currentTime;
    // The browser fires timeupdate several times per second. Avoid rerendering the
    // entire audio context tree on every event, especially on lower-memory Android phones.
    if (Math.floor(playbackTime) !== Math.floor(lastUiTimeUpdateRef.current)) {
      lastUiTimeUpdateRef.current = playbackTime;
      setCurrentTime(playbackTime);
    }

    if (Capacitor.getPlatform() === 'android' && Date.now() - lastMediaPositionUpdateRef.current >= 10000) {
      lastMediaPositionUpdateRef.current = Date.now();
      const mediaDuration = audioRef.current.duration;
      if (Number.isFinite(mediaDuration) && mediaDuration > 0) {
        void MediaSession.setPositionState({
          duration: mediaDuration,
          position: audioRef.current.currentTime,
          playbackRate: 1,
        }).catch(() => undefined);
      }
    }

    // Crossfade: start fading out near end
    if (crossfadeEnabled && audioRef.current.duration) {
      const remaining = audioRef.current.duration - audioRef.current.currentTime;
      if (remaining <= crossfadeDuration && remaining > crossfadeDuration - 0.2 && playlist.length > 0) {
        startCrossfadeToNext();
        crossfadeTimerRef.current = setTimeout(() => {
          playNext();
        }, crossfadeDuration * 1000);
      }
    }
  }, [crossfadeEnabled, crossfadeDuration, playlist, startCrossfadeToNext, playNext]);

  const handleLoadedMetadata = useCallback(() => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
      if (Capacitor.getPlatform() === 'android' && Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
        void MediaSession.setPositionState({
          duration: audioRef.current.duration,
          position: audioRef.current.currentTime || 0,
          playbackRate: 1,
        }).catch(() => undefined);
      }
    }
  }, []);

  const handleEnded = useCallback(() => {
    if (currentSong && audioRef.current) {
      window.dispatchEvent(new CustomEvent('song-ended', {
        detail: {
          song: currentSong,
          playDuration: audioRef.current.currentTime,
          songDuration: audioRef.current.duration,
        },
      }));
    }
    // If crossfade already triggered next, skip
    if (crossfadeTimerRef.current) {
      crossfadeTimerRef.current = null;
      return;
    }
    if (isRepeating && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(console.error);
    } else if (playlist.length > 0) {
      playNext();
    } else {
      setIsPlaying(false);
    }
  }, [isRepeating, playlist, playNext, currentSong]);

  // Cleanup timers and the temporary object URL used for offline playback.
  useEffect(() => {
    return () => {
      if (sleepIntervalRef.current) clearInterval(sleepIntervalRef.current);
      if (offlineObjectUrlRef.current) URL.revokeObjectURL(offlineObjectUrlRef.current);
    };
  }, []);

  return (
    <AudioCtx.Provider value={{
      currentSong, isCurrentSongOffline, isPlaying, playlist, currentTime, duration, volume, isMuted,
      isShuffled, isRepeating, crossfadeEnabled, crossfadeDuration, sleepTimer,
      fxState, analyserNode,
      playSong, togglePlayPause, playNext, playPrevious, setVolume, toggleMute,
      pausePlayback, resumePlayback,
      toggleShuffle, toggleRepeat, seekTo, audioRef, setPlaylist, addToQueue, removeFromQueue,
      toggleCrossfade, setCrossfadeDuration, setSleepTimer, cancelSleepTimer,
      toggleEQ, setEQPreset, setEQBandGain, setVolumeBoost, toggleBassBoost, setBassGain,
    }}>
      {children}
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        preload="metadata"
      />
    </AudioCtx.Provider>
  );
};
