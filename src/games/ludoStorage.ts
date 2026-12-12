import { PLAYER_COLORS, type GameMode, type LudoState } from './ludoEngine';

export type LudoTheme = 'classic' | 'midnight' | 'carnival';

export interface SavedLudoGame {
  version: 1;
  game: LudoState;
  theme: LudoTheme;
  savedAt: number;
}

const STORAGE_KEY = 'bongo-ludo-saved-game';
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isGameMode(value: unknown): value is GameMode {
  return value === 'ai' || value === 'pass-and-play';
}

function isSavedLudoGame(value: unknown): value is SavedLudoGame {
  if (!value || typeof value !== 'object') return false;
  const save = value as Partial<SavedLudoGame>;
  const game = save.game;
  if (save.version !== 1 || !['classic', 'midnight', 'carnival'].includes(save.theme ?? '')) return false;
  if (!Number.isFinite(save.savedAt) || !game || !isGameMode(game.mode)) return false;
  if (!Array.isArray(game.players) || game.players.length !== PLAYER_COLORS.length) return false;
  if (!game.players.every((player, index) => player?.color === PLAYER_COLORS[index]
    && typeof player.isAI === 'boolean'
    && player.isAI === (game.mode === 'ai' && index > 0))) return false;
  if (!Array.isArray(game.tokens) || game.tokens.length !== PLAYER_COLORS.length) return false;
  if (!game.tokens.every((tokens) => Array.isArray(tokens) && tokens.length === 4
    && tokens.every((progress) => Number.isInteger(progress) && progress >= -1 && progress <= 57))) return false;
  if (!Number.isInteger(game.turn) || game.turn < 0 || game.turn >= PLAYER_COLORS.length) return false;
  if (!['roll', 'move', 'finished'].includes(game.phase)) return false;
  if (game.phase === 'move') {
    const dieValue = game.dieValue;
    if (typeof dieValue !== 'number' || !Number.isInteger(dieValue) || dieValue < 1 || dieValue > 6) return false;
  } else if (game.dieValue !== null) {
    return false;
  }
  if (!Number.isInteger(game.consecutiveSixes) || game.consecutiveSixes < 0 || game.consecutiveSixes > 2) return false;
  if (game.lastRoll !== null && (!Number.isInteger(game.lastRoll) || game.lastRoll < 1 || game.lastRoll > 6)) return false;
  if (game.winner !== null && (!Number.isInteger(game.winner) || game.winner < 0 || game.winner >= PLAYER_COLORS.length)) return false;
  if ((game.phase === 'finished') !== (game.winner !== null) || typeof game.notice !== 'string') return false;
  return true;
}

export function loadLudoSave(storage?: StoragePort): SavedLudoGame | null {
  let target: StoragePort | undefined;
  try {
    target = storage ?? window.localStorage;
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSavedLudoGame(parsed)) {
      target.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      target?.removeItem(STORAGE_KEY);
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
    return null;
  }
}

export function saveLudoGame(game: LudoState, theme: LudoTheme, storage?: StoragePort): boolean {
  try {
    const target = storage ?? window.localStorage;
    const save: SavedLudoGame = { version: 1, game, theme, savedAt: Date.now() };
    target.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}