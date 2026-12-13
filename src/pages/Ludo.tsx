import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Crown, Dice5, Dice6, HelpCircle, Medal, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';
import {
  absoluteTrackPosition,
  chooseExpertMove,
  createLudoGame,
  FINISH_PROGRESS,
  getLegalTokenIndices,
  HOME_LANES,
  isSafeTrackPosition,
  moveLudoToken,
  PLAYER_COLORS,
  rollLudoDie,
  TRACK_COORDINATES,
  TRACK_LENGTH,
  type GameMode,
  type LudoState,
  type PlayerColor,
} from '@/games/ludoEngine';
import { loadLudoSave, saveLudoGame, type LudoTheme } from '@/games/ludoStorage';

type BoardPosition = { x: number; y: number };
type Piece = { playerIndex: number; tokenIndex: number; color: PlayerColor; progress: number };

const COLOR_NAMES: Record<PlayerColor, { en: string; sw: string }> = {
  red: { en: 'Ruby', sw: 'Rubini' },
  yellow: { en: 'Gold', sw: 'Dhahabu' },
  green: { en: 'Jade', sw: 'Jade' },
  blue: { en: 'Sapphire', sw: 'Yakuti' },
};

const COLOR_TEXT: Record<PlayerColor, string> = {
  red: 'text-ludo-red', yellow: 'text-ludo-yellow', green: 'text-ludo-green', blue: 'text-ludo-blue',
};
const COLOR_DOT: Record<PlayerColor, string> = {
  red: 'bg-ludo-red', yellow: 'bg-ludo-yellow', green: 'bg-ludo-green', blue: 'bg-ludo-blue',
};

const BASE_GRID: Record<PlayerColor, { column: number; row: number }> = {
  red: { column: 1, row: 1 },
  yellow: { column: 10, row: 1 },
  green: { column: 10, row: 10 },
  blue: { column: 1, row: 10 },
};

const START_POSITION: Record<PlayerColor, number> = { red: 0, yellow: 13, green: 26, blue: 39 };
const DIE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function colorName(color: PlayerColor, language: string) {
  return COLOR_NAMES[color][language === 'sw' ? 'sw' : 'en'];
}

const Ludo: React.FC = () => {
  const { t, language } = useLanguage();
  const isSwahili = language === 'sw';
  const [restoredSave] = useState(() => loadLudoSave());
  const [game, setGame] = useState<LudoState | null>(() => restoredSave?.game ?? null);
  const [selectedColors, setSelectedColors] = useState<PlayerColor[]>(() => restoredSave?.game?.players.map((player) => player.color) ?? ['blue', 'yellow', 'green', 'red']);
  const [theme, setTheme] = useState<LudoTheme>(() => restoredSave?.theme ?? 'classic');
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('ludo-sound') !== 'off');
  const [rolling, setRolling] = useState(false);
  const [rollingFace, setRollingFace] = useState(1);
  const [moving, setMoving] = useState<{ player: number; token: number; progress: number } | null>(null);
  const [captureReaction, setCaptureReaction] = useState<{ attacker: PlayerColor; victims: PlayerColor[]; id: number } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [seed, setSeed] = useState(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoMoveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const movingLockRef = useRef(false);
  const rollingLockRef = useRef(false);
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!game) return;

    const save = () => saveLudoGame(game, theme);
    save();
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [game, theme]);

  const currentGame = game;
  const pieceColors = useMemo(() => new Map((currentGame?.players ?? []).map((player, playerIndex) => [player.color, playerIndex])), [currentGame]);
  const currentPlayer = currentGame?.players[currentGame.turn];
  const legalTokens = useMemo(() => currentGame ? getLegalTokenIndices(currentGame) : [], [currentGame]);

  useEffect(() => {
    return () => {
      animationTimersRef.current.forEach(clearTimeout);
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      if (autoMoveTimerRef.current) clearTimeout(autoMoveTimerRef.current);
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
      if (diceIntervalRef.current) clearInterval(diceIntervalRef.current);
      audioContextRef.current?.close().catch(() => undefined);
    };
  }, []);

  const playSound = useCallback((kind: 'roll' | 'move' | 'capture' | 'finish' | 'win') => {
    if (!soundEnabled) return;
    try {
      const context = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      const notes = kind === 'roll' ? [260, 390, 540]
        : kind === 'capture' ? [620, 420, 690]
          : kind === 'finish' ? [520, 690, 850]
            : kind === 'win' ? [523, 659, 784, 1047]
              : [440, 540];
      notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = kind === 'roll' ? 'triangle' : 'sine';
        oscillator.frequency.setValueAtTime(frequency, now + index * 0.075);
        gain.gain.setValueAtTime(0.0001, now + index * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.075, now + index * 0.075 + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.075 + 0.14);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now + index * 0.075);
        oscillator.stop(now + index * 0.075 + 0.15);
      });
    } catch {
      // Game audio is optional; a browser without Web Audio can still play.
    }
  }, [soundEnabled]);

  const choosePlayerColor = (playerIndex: number, color: PlayerColor) => {
    setSelectedColors((current) => {
      const next = [...current];
      const previousIndex = next.indexOf(color);
      const previousColor = next[playerIndex];
      next[playerIndex] = color;
      if (previousIndex !== -1 && previousIndex !== playerIndex) next[previousIndex] = previousColor;
      return next;
    });
  };

  const startGame = (mode: GameMode) => {
    animationTimersRef.current.forEach(clearTimeout);
    animationTimersRef.current = [];
    if (autoMoveTimerRef.current) clearTimeout(autoMoveTimerRef.current);
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    if (diceIntervalRef.current) clearInterval(diceIntervalRef.current);
    movingLockRef.current = false;
    rollingLockRef.current = false;
    setCaptureReaction(null);
    setMoving(null);
    setRolling(false);
    const turnOrder: PlayerColor[] = ['blue', 'yellow', 'green', 'red'];
    const orderedColors = [...selectedColors].sort((a, b) => turnOrder.indexOf(a) - turnOrder.indexOf(b));
    setGame(createLudoGame(mode, orderedColors));
    setSeed((value) => value + 1);
  };

  const rollFor = useCallback((state: LudoState) => {
    if (rollingLockRef.current || movingLockRef.current || state.phase !== 'roll') return;
    rollingLockRef.current = true;
    setRolling(true);
    setRollingFace(Math.floor(Math.random() * 6) + 1);
    if (diceIntervalRef.current) clearInterval(diceIntervalRef.current);
    diceIntervalRef.current = setInterval(() => setRollingFace(Math.floor(Math.random() * 6) + 1), 85);
    playSound('roll');
    const timer = setTimeout(() => {
      if (diceIntervalRef.current) clearInterval(diceIntervalRef.current);
      diceIntervalRef.current = null;
      rollingLockRef.current = false;
      setRolling(false);
      setGame((latest) => latest ? rollLudoDie(latest) : latest);
    }, 850);
    animationTimersRef.current.push(timer);
  }, [playSound]);

  const animateMove = useCallback((state: LudoState, tokenIndex: number) => {
    if (movingLockRef.current || rollingLockRef.current) return;
    const playerIndex = state.turn;
    const oldProgress = state.tokens[playerIndex]?.[tokenIndex];
    if (oldProgress === undefined || state.dieValue === null || !getLegalTokenIndices(state).includes(tokenIndex)) return;

    movingLockRef.current = true;
    const die = state.dieValue;
    const path = oldProgress === -1 ? [0] : Array.from({ length: oldProgress + die - oldProgress }, (_, index) => oldProgress + index + 1);
    let step = 0;
    setMoving({ player: playerIndex, token: tokenIndex, progress: oldProgress });

    // Use one interval for the whole move; this avoids overlapping timeout chains
    // when React rerenders during touch interaction or dice animation.
    const interval = setInterval(() => {
      const progress = path[step];
      setMoving({ player: playerIndex, token: tokenIndex, progress });
      step += 1;
      if (step < path.length) return;

      clearInterval(interval);
      const result = moveLudoToken(state, tokenIndex);
      setGame(result.state);
      setMoving(null);

      if (result.captured > 0) {
        const capturedPieces = state.tokens.flatMap((positions, victimPlayer) =>
          victimPlayer === playerIndex ? [] : positions.flatMap((before, victimToken) =>
            before >= 0 && before < TRACK_LENGTH && result.state.tokens[victimPlayer][victimToken] === -1
              ? [{ player: victimPlayer, token: victimToken, from: before }] : []
          )
        );
        const victims = [...new Set(capturedPieces.map(({ player }) => state.players[player].color))];
        setCaptureReaction({ attacker: state.players[playerIndex].color, victims, id: Date.now() });
        if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = setTimeout(() => setCaptureReaction(null), 2400);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try { navigator.vibrate?.([130, 70, 180]); } catch { /* vibration is optional */ }
        }
        playSound('capture');

        // Animate each captured pawn backwards along the track and visibly into its own yard.
        const returnPawn = (captureIndex: number) => {
          const captured = capturedPieces[captureIndex];
          if (!captured) {
            setMoving(null);
            movingLockRef.current = false;
            return;
          }
          let progress = captured.from;
          setMoving({ player: captured.player, token: captured.token, progress });
          const returnInterval = setInterval(() => {
            progress -= 1;
            setMoving({ player: captured.player, token: captured.token, progress });
            if (progress > -1) return;
            clearInterval(returnInterval);
            animationTimersRef.current = animationTimersRef.current.filter((timer) => timer !== (returnInterval as unknown as ReturnType<typeof setTimeout>));
            setTimeout(() => returnPawn(captureIndex + 1), 90);
          }, 105);
          animationTimersRef.current.push(returnInterval as unknown as ReturnType<typeof setTimeout>);
        };
        if (capturedPieces.length) returnPawn(0);
        else movingLockRef.current = false;
      } else {
        movingLockRef.current = false;
        if (result.state.winner !== null) playSound('win');
        else if (result.finished) playSound('finish');
        else playSound('move');
      }
    }, oldProgress === -1 ? 150 : 125);

    animationTimersRef.current.push(interval as unknown as ReturnType<typeof setTimeout>);
  }, [playSound]);

  useEffect(() => {
    if (!currentGame || currentGame.phase !== 'move' || currentPlayer?.isAI || rolling || moving || movingLockRef.current || currentGame.dieValue === null) return;
    const tokensOutsideBase = currentGame.tokens[currentGame.turn]
      .flatMap((progress, tokenIndex) => progress >= 0 && progress < FINISH_PROGRESS ? [tokenIndex] : []);

    // When every piece is still in the yard, a six automatically launches
    // the first piece instead of asking the player to tap one.
    const shouldAutoLaunch = currentGame.dieValue === 6 && tokensOutsideBase.length === 0;
    const shouldAutoAdvance = currentGame.dieValue < 6 && tokensOutsideBase.length === 1;
    if (!shouldAutoLaunch && !shouldAutoAdvance) return;

    const tokenIndex = shouldAutoLaunch ? legalTokens[0] : tokensOutsideBase[0];
    if (tokenIndex === undefined || !legalTokens.includes(tokenIndex)) return;
    const autoMoveState = currentGame;
    autoMoveTimerRef.current = setTimeout(() => {
      autoMoveTimerRef.current = null;
      animateMove(autoMoveState, tokenIndex);
    }, 220);
    return () => {
      if (autoMoveTimerRef.current) clearTimeout(autoMoveTimerRef.current);
      autoMoveTimerRef.current = null;
    };
  }, [animateMove, currentGame, currentPlayer, legalTokens, moving, rolling]);

  useEffect(() => {
    if (!currentGame || currentGame.phase === 'finished' || !currentPlayer?.isAI || rolling || moving) return;
    const aiState = currentGame;
    aiTimerRef.current = setTimeout(() => {
      if (aiState.phase === 'roll') {
        rollFor(aiState);
        return;
      }
      const chosenToken = chooseExpertMove(aiState);
      if (chosenToken !== null) animateMove(aiState, chosenToken);
    }, 850);
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    };
  }, [animateMove, currentGame, currentPlayer, moving, rollFor, rolling]);

  const tokenDisplayPosition = useCallback((playerIndex: number, tokenIndex: number, progress: number): BoardPosition | null => {
    const color = currentGame?.players[playerIndex]?.color ?? PLAYER_COLORS[playerIndex];
    if (progress === FINISH_PROGRESS) return { x: 7, y: 7 };
    if (progress < 0) return null;
    if (progress >= 52) {
      const laneCoordinate = HOME_LANES[color][progress - 52];
      return laneCoordinate ? { x: laneCoordinate[1], y: laneCoordinate[0] } : null;
    }
    const trackIndex = absoluteTrackPosition(color, progress);
    const coordinate = TRACK_COORDINATES[trackIndex];
    return coordinate ? { x: coordinate[1], y: coordinate[0] } : null;
  }, [currentGame]);

  const piecesAt = (x: number, y: number): Piece[] => {
    if (!currentGame) return [];
    const pieces: Piece[] = [];
    currentGame.tokens.forEach((positions, playerIndex) => positions.forEach((storedProgress, tokenIndex) => {
      const progress = moving?.player === playerIndex && moving.token === tokenIndex ? moving.progress : storedProgress;
      const location = tokenDisplayPosition(playerIndex, tokenIndex, progress);
      if (location?.x === x && location.y === y) {
        pieces.push({ playerIndex, tokenIndex, color: currentGame.players[playerIndex].color, progress });
      }
    }));
    return pieces;
  };

  const pieceButton = (piece: Piece, key: string, yard = false) => {
    const canMove = !!currentGame
      && piece.playerIndex === currentGame.turn
      && legalTokens.includes(piece.tokenIndex)
      && !currentGame.players[piece.playerIndex].isAI
      && !rolling
      && !moving;
    const isMoving = moving?.player === piece.playerIndex && moving.token === piece.tokenIndex;
    return (
      <Button
        key={key}
        type="button"
        variant="ghost"
        size="icon"
        disabled={!canMove}
        aria-label={`${colorName(piece.color, language)} ${t('ludo_token')} ${piece.tokenIndex + 1}${canMove ? `, ${t('ludo_movable')}` : ''}`}
        aria-pressed={canMove}
        onClick={() => {
          if (!currentGame || !canMove) return;
          animateMove(currentGame, piece.tokenIndex);
        }}
        onPointerUp={(event) => {
          if (canMove) {
            event.stopPropagation();
          }
        }}
        className={`ludo-piece ludo-piece--${piece.color} p-0 ${isMoving ? 'ludo-piece--moving' : ''}`}
        style={{
          '--pawn-color': ({ red: '#e32636', blue: '#1685e8', green: '#159447', yellow: '#f4c21b' } as Record<PlayerColor, string>)[piece.color],
          backgroundColor: ({ red: '#e32636', blue: '#1685e8', green: '#159447', yellow: '#f4c21b' } as Record<PlayerColor, string>)[piece.color],
        } as React.CSSProperties}
        data-moving={isMoving}
      >
        <span className="text-[0.48rem] font-bold leading-none">{yard ? piece.tokenIndex + 1 : ''}</span>
      </Button>
    );
  };

  const boardSquares = useMemo(() => {
    const squares = new Map<string, { type: 'track' | 'lane'; color?: PlayerColor; safe?: boolean }>();
    TRACK_COORDINATES.forEach(([y, x], index) => {
      const startColor = PLAYER_COLORS.find((color) => START_POSITION[color] === index);
      squares.set(`${x}:${y}`, { type: 'track', color: startColor, safe: isSafeTrackPosition(index) });
    });
    PLAYER_COLORS.forEach((color) => HOME_LANES[color].forEach(([y, x]) => squares.set(`${x}:${y}`, { type: 'lane', color })));
    return squares;
  }, []);

  const activeColor = currentPlayer?.color;
  const turnText = !currentGame
    ? ''
    : currentGame.phase === 'finished'
      ? `${colorName(currentGame.players[currentGame.winner ?? 0].color, language)} ${t('ludo_wins')}`
      : currentPlayer?.isAI
        ? t('ludo_ai_turn')
        : t('ludo_your_turn');

  const soundToggle = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('ludo-sound', next ? 'on' : 'off');
  };

  return (
    <div className="container mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 gap-2">
          <Link to="/"><ArrowLeft className="h-4 w-4" />{t('home')}</Link>
        </Button>
        <div className="flex items-center gap-1" aria-label={t('ludo_game_settings')}>
          <Button variant="ghost" size="icon" aria-label={soundEnabled ? t('ludo_sound_on') : t('ludo_sound_off')} title={soundEnabled ? t('ludo_sound_on') : t('ludo_sound_off')} onClick={soundToggle}>
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t('ludo_rules')} title={t('ludo_rules')} aria-expanded={showRules} onClick={() => setShowRules((value) => !value)}>
            <HelpCircle className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <header className="mb-7 flex flex-col gap-3 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-primary"><Sparkles className="h-4 w-4" />Bongo Beats Hub</p>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">Ludo <span className="text-primary">Club</span></h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">{t('ludo_subtitle')}</p>
        </div>
        {currentGame && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{isSwahili ? 'Imehifadhiwa kiotomatiki' : 'Auto-saved'}</span>
            <span className="text-xs text-muted-foreground">{currentGame.mode === 'ai' ? t('ludo_vs_ai') : t('ludo_pass_play')}</span>
            <Button variant="outline" size="sm" className="gap-2" onClick={() => startGame(currentGame.mode)}>
              <RotateCcw className="h-3.5 w-3.5" />{t('ludo_new_game')}
            </Button>
          </div>
        )}
      </header>

      {showRules && (
        <section className="mb-6 border-y border-border/70 py-4" aria-label={t('ludo_rules')}>
          <h2 className="mb-2 font-semibold">{t('ludo_rules')}</h2>
          <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
            <p>{isSwahili ? 'Pata sita ili kuingiza kete uwanjani; sita hukupa zamu nyingine.' : 'Roll a six to leave base; each six gives another roll.'}</p>
            <p>{isSwahili ? 'Ukifika kwenye kete ya mpinzani kwenye kisanduku kisicho salama, irudishe nyumbani.' : 'Land on an opponent off a safe square to send them back to base.'}</p>
            <p>{isSwahili ? 'Maliza kwa idadi kamili; sita tatu mfululizo humaliza zamu.' : 'Finish with an exact roll; three sixes in a row end the turn.'}</p>
            <p>{t('ludo_capture_extra')}</p>
          </div>
        </section>
      )}

      {!currentGame ? (
        <div className="space-y-5">
        <section className="rounded-lg border border-border bg-card p-5 sm:p-7">
          <div className="mb-4">
            <h2 className="text-xl font-semibold">{isSwahili ? 'Chagua rangi za wachezaji' : 'Choose player pawn colours'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{isSwahili ? 'Kila mchezaji anachagua rangi yake ya kipekee.' : 'Each player gets a unique pawn colour. Choosing an already-used colour swaps the two players.'}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {selectedColors.map((selectedColor, playerIndex) => (
              <div key={`colour-picker-${playerIndex}`} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/70 p-3">
                <span className="text-sm font-semibold">{isSwahili ? 'Mchezaji' : 'Player'} {playerIndex + 1}{playerIndex === 0 ? (isSwahili ? ' · Wewe' : ' · You') : ''}</span>
                <div className="flex items-center gap-2" role="group" aria-label={`${isSwahili ? 'Rangi ya mchezaji' : 'Player'} ${playerIndex + 1}`}>
                  {PLAYER_COLORS.map((color) => (
                    <button key={color} type="button" onClick={() => choosePlayerColor(playerIndex, color)} aria-label={color} aria-pressed={selectedColor === color} title={color} className={`h-8 w-8 rounded-full border-2 transition-transform ${selectedColor === color ? 'scale-110 ring-2 ring-offset-2 ring-primary' : 'opacity-75 hover:scale-110'}`} style={{ backgroundColor: ({ red: '#e32636', blue: '#1685e8', green: '#159447', yellow: '#f4c21b' } as Record<PlayerColor, string>)[color], borderColor: selectedColor === color ? 'white' : 'transparent' }} />
                  ))}
                </div>
                <span className="w-full text-xs font-medium capitalize text-muted-foreground">{colorName(selectedColor, language)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="grid overflow-hidden rounded-lg border border-border bg-card md:grid-cols-[1.05fr_0.95fr]">
          <div className="relative flex min-h-72 flex-col justify-between overflow-hidden bg-primary/5 p-6 sm:p-9">
            <div className="pointer-events-none absolute -right-10 -top-14 opacity-[0.12]" aria-hidden="true"><Dice6 className="h-64 w-64 rotate-12" /></div>
            <div className="relative">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Dice5 className="h-6 w-6" /></div>
              <h2 className="max-w-md font-display text-3xl font-semibold leading-tight sm:text-4xl">{isSwahili ? 'Meza iko tayari.' : 'The board is set.'}</h2>
              <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">{t('ludo_first_to_home')}</p>
            </div>
            <div className="relative mt-8 flex items-center gap-2 text-xs text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary" />{t('ludo_player_count')}</div>
          </div>
          <div className="flex flex-col justify-center divide-y divide-border">
            <Button type="button" variant="ghost" className="group h-auto w-full justify-start gap-4 whitespace-normal rounded-none p-6 text-left transition-colors hover:bg-accent/50 sm:px-8 sm:py-7" onClick={() => startGame('ai')}>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-border bg-background text-primary transition-transform group-hover:scale-105"><Sparkles className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t('ludo_vs_ai')}</span><span className="mt-1 block text-sm text-muted-foreground">{t('ludo_vs_ai_desc')}</span></span>
              <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground transition-transform group-hover:translate-x-1" />
            </Button>
            <Button type="button" variant="ghost" className="group h-auto w-full justify-start gap-4 whitespace-normal rounded-none p-6 text-left transition-colors hover:bg-accent/50 sm:px-8 sm:py-7" onClick={() => startGame('pass-and-play')}>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-border bg-background text-primary transition-transform group-hover:scale-105"><Medal className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t('ludo_pass_play')}</span><span className="mt-1 block text-sm text-muted-foreground">{t('ludo_pass_play_desc')}</span></span>
              <ArrowLeft className="h-4 w-4 rotate-180 text-muted-foreground transition-transform group-hover:translate-x-1" />
            </Button>
          </div>
        </section>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-8">
          <section className="relative min-w-0">
            {currentGame.winner !== null && (
              <div className="ludo-celebration" key={`winner-${seed}`} aria-hidden="true">
                {Array.from({ length: 22 }, (_, index) => <i key={index} style={{ '--piece': index } as React.CSSProperties} />)}
              </div>
            )}
            {captureReaction && (
              <div className="ludo-capture-reaction" key={captureReaction.id} role="status" aria-live="assertive">
                <span className="ludo-capture-laugh">😂</span>
                <span className="ludo-capture-message">{colorName(captureReaction.attacker, language)} got you!</span>
                <span className="ludo-capture-cry">😭</span>
                <span className="ludo-capture-victims">{captureReaction.victims.map((color) => colorName(color, language)).join(' & ')}</span>
              </div>
            )}
            <div className="ludo-arena">
              <div className="ludo-player-rail ludo-player-rail--top">
                {(['green', 'red'] as PlayerColor[]).map((color) => {
                  const index = pieceColors.get(color);
                  const player = index === undefined ? undefined : currentGame.players[index];
                  const homeCount = index === undefined ? 0 : currentGame.tokens[index].filter((value) => value === FINISH_PROGRESS).length;
                  const isActive = index === currentGame.turn && currentGame.phase !== 'finished';
                  return (
                    <div className={`ludo-player-card ludo-player-card--${color}`} data-active={isActive} key={`hud-top-${color}`}>
                      <span className="ludo-player-avatar" aria-hidden="true">♟</span>
                      <span className="ludo-player-card-copy">
                        <b>{player?.isAI ? 'AI PLAYER' : 'HUMAN'}</b>
                        <small>{colorName(color, language)} · {homeCount}/4 home</small>
                      </span>
                      <span className="ludo-player-score">{homeCount}<small>HOME</small></span>
                    </div>
                  );
                })}
              </div>
              <div className="ludo-board mx-auto" data-ludo-theme={theme} aria-label={t('ludo_board_label')}>
              {PLAYER_COLORS.map((color) => {
                const { column, row } = BASE_GRID[color];
                const playerIndex = pieceColors.get(color) ?? 0;
                const player = currentGame.players[playerIndex];
                const active = playerIndex === currentGame.turn && currentGame.phase !== 'finished';
                return (
                  <div
                    key={`base-${color}`}
                    className={`ludo-base-zone ludo-base--${color}`}
                    data-home-color={color}
                    data-active={active}
                    style={{ gridColumn: `${column} / span 6`, gridRow: `${row} / span 6` }}
                  >
                    <div className="ludo-base-heading">
                      <span className="truncate">{colorName(color, language)} {isSwahili ? 'nyumbani' : 'HOME'}</span>
                      <span className="text-muted-foreground">{player?.isAI ? 'AI' : isSwahili ? 'Mchezaji' : 'Player'}</span>
                    </div>
                    <div className="ludo-base-pieces">
                      {currentGame.tokens[playerIndex].map((storedProgress, tokenIndex) => {
                        const progress = moving?.player === playerIndex && moving.token === tokenIndex ? moving.progress : storedProgress;
                        return progress === -1
                        ? pieceButton({ playerIndex, tokenIndex, color, progress }, `yard-${color}-${tokenIndex}`, true)
                        : <span key={`empty-${color}-${tokenIndex}`} aria-hidden="true" />;
                      })}
                    </div>
                    {(() => {
                      const progressTotal = currentGame.tokens[playerIndex].reduce((total, value) => total + (value < 0 ? 0 : Math.min(value, FINISH_PROGRESS)), 0);
                      const progressPercent = Math.round(progressTotal / (4 * FINISH_PROGRESS) * 100);
                      const dieFace = rolling ? rollingFace : (currentGame.lastRoll ?? 1);
                      const canRollHere = active && currentGame.phase === 'roll' && !player?.isAI && !rolling && !moving;
                      return (
                        <div className="ludo-yard-footer">
                          <div className="ludo-yard-progress" aria-label={`${colorName(color, language)} progress ${progressPercent}%`}>
                            <span>{isSwahili ? 'Maendeleo' : 'Progress'} <b>{progressPercent}%</b></span>
                            <div className="ludo-yard-progress-track"><i style={{ width: `${progressPercent}%` }} /></div>
                          </div>
                          {active && (
                            <button
                              type="button"
                              className={`ludo-yard-die ${canRollHere ? 'is-rollable' : ''}`}
                              disabled={!canRollHere}
                              onClick={() => canRollHere && rollFor(currentGame)}
                              aria-label={canRollHere ? `${colorName(color, language)}: touch to roll dice` : `${colorName(color, language)} dice`}
                            >
                              {DIE_PIPS[dieFace].map((position) => <i key={position} style={{ gridArea: `${Math.floor(position / 3) + 1} / ${position % 3 + 1}` }} />)}
                              {canRollHere && <small>{isSwahili ? 'GUSA' : 'ROLL'}</small>}
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}

              {Array.from(boardSquares.entries()).map(([key, square]) => {
                const [xString, yString] = key.split(':');
                const x = Number(xString);
                const y = Number(yString);
                const occupants = piecesAt(x, y);
                const safe = square.safe;
                const isStart = square.color !== undefined;
                return (
                  <div
                    key={`square-${key}`}
                    className={`ludo-square ${safe ? 'ludo-square--safe' : ''} ${square.type === 'lane' ? `ludo-lane--${square.color}` : ''} ${isStart ? `ludo-square--start-${square.color}` : ''}`}
                    style={{ gridColumn: x + 1, gridRow: y + 1 }}
                    aria-label={safe ? (isSwahili ? 'Kisanduku salama' : 'Safe square') : undefined}
                  >
                    {occupants.length > 0 && (
                      <span className="ludo-piece-cluster">
                        {occupants.map((piece) => pieceButton(piece, `track-${piece.playerIndex}-${piece.tokenIndex}`))}
                      </span>
                    )}
                  </div>
                );
              })}

              <div className="ludo-center" style={{ gridColumn: '7 / span 3', gridRow: '7 / span 3' }} aria-hidden="true">
                <span className="font-display text-[0.7rem] font-bold tracking-wide">BONGO<br />LUDO</span>
              </div>
              {piecesAt(7, 7).map((piece) => (
                <span className="ludo-piece-cluster" key={`finish-${piece.playerIndex}-${piece.tokenIndex}`} style={{ gridColumn: '7 / span 3', gridRow: '7 / span 3' }}>
                  {pieceButton(piece, `finish-${piece.playerIndex}-${piece.tokenIndex}`)}
                </span>
              ))}
              </div>
              <div className="ludo-player-rail ludo-player-rail--bottom">
                {(['yellow', 'blue'] as PlayerColor[]).map((color) => {
                  const index = pieceColors.get(color);
                  const player = index === undefined ? undefined : currentGame.players[index];
                  const homeCount = index === undefined ? 0 : currentGame.tokens[index].filter((value) => value === FINISH_PROGRESS).length;
                  const isActive = index === currentGame.turn && currentGame.phase !== 'finished';
                  return (
                    <div className={`ludo-player-card ludo-player-card--${color}`} data-active={isActive} key={`hud-bottom-${color}`}>
                      <span className="ludo-player-avatar" aria-hidden="true">♟</span>
                      <span className="ludo-player-card-copy">
                        <b>{player?.isAI ? 'AI PLAYER' : 'HUMAN'}</b>
                        <small>{colorName(color, language)} · {homeCount}/4 home</small>
                      </span>
                      <span className="ludo-player-score">{homeCount}<small>HOME</small></span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mx-auto mt-3 flex max-w-[740px] items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(['classic', 'midnight', 'carnival'] as const).map((item) => (
                  <Button
                    type="button"
                    key={item}
                    variant="ghost"
                    size="sm"
                    className="ludo-theme-button h-auto rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                    aria-pressed={theme === item}
                    onClick={() => setTheme(item)}
                  >
                    {item === 'classic' ? t('ludo_theme_classic') : item === 'midnight' ? t('ludo_theme_night') : t('ludo_theme_carnival')}
                  </Button>
                ))}
              </div>
              <p className="hidden text-[10px] text-muted-foreground sm:block">{isSwahili ? 'Miduara = visanduku salama' : 'Outlined rings = safe squares'}</p>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="border-y border-border/70 py-4" aria-live="polite">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase text-muted-foreground">{t('ludo_current_turn')}</p>
                  <h2 className={`mt-1 truncate font-display text-2xl font-semibold ${activeColor ? COLOR_TEXT[activeColor] : ''}`}>{turnText}</h2>
                </div>

              </div>
              <p className="mt-3 min-h-5 text-sm text-muted-foreground" aria-live="polite">{currentGame.notice || (currentGame.phase === 'move' ? t('ludo_select_token') : '')}</p>

              {currentGame.winner !== null ? (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-primary/10 p-3">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Crown className="h-4 w-4 text-primary" />{turnText}</span>
                  <Button size="sm" className="gap-2" onClick={() => startGame(currentGame.mode)}><RotateCcw className="h-3.5 w-3.5" />{t('ludo_new_game')}</Button>
                </div>
              ) : currentPlayer?.isAI ? (
                <Button className="mt-3 w-full" disabled><Sparkles className="mr-2 h-4 w-4 animate-pulse" />{t('ludo_waiting')}</Button>
              ) : currentGame.phase === 'roll' ? (
                <p className="mt-3 rounded-md bg-primary/5 px-3 py-2 text-center text-sm font-medium text-primary">{isSwahili ? 'Gusa kete kwenye eneo lako la nyumbani ili kurusha.' : 'Touch the dice in your coloured yard to roll.'}</p>
              ) : (
                <p className="mt-3 rounded-md bg-primary/5 px-3 py-2 text-center text-sm font-medium text-primary">{t('ludo_select_token')}</p>
              )}
            </section>

            <section aria-label={isSwahili ? 'Wachezaji' : 'Players'}>
              <h2 className="mb-3 text-xs font-medium uppercase text-muted-foreground">{isSwahili ? 'Wachezaji' : 'Players'}</h2>
              <ol className="divide-y divide-border/60">
                {currentGame.players.map((player, index) => {
                  const homeCount = currentGame.tokens[index].filter((progress) => progress === FINISH_PROGRESS).length;
                  const yardCount = currentGame.tokens[index].filter((progress) => progress === -1).length;
                  return (
                    <li key={player.color} className={`flex items-center gap-3 py-3 ${index === currentGame.turn ? 'opacity-100' : 'opacity-65'}`}>
                      <span className={`h-3 w-3 shrink-0 rounded-full ${COLOR_DOT[player.color]}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{colorName(player.color, language)} <span className="font-normal text-muted-foreground">· {player.isAI ? 'AI' : isSwahili ? 'Mchezaji' : 'Player'}</span></span>
                        <span className="text-[11px] text-muted-foreground">{homeCount}/4 {isSwahili ? 'nyumbani' : 'home'} · {yardCount} {isSwahili ? 'msingi' : 'in base'}</span>
                      </span>
                      {index === currentGame.turn && <span className="h-2 w-2 rounded-full bg-primary" aria-label={isSwahili ? 'Zamu ya sasa' : 'Current turn'} />}
                    </li>
                  );
                })}
              </ol>
            </section>

          </aside>
        </div>
      )}
    </div>
  );
};

export default Ludo;