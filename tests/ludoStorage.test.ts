import { describe, expect, test } from 'bun:test';
import { createLudoGame, rollLudoDie } from '../src/games/ludoEngine';
import { loadLudoSave, saveLudoGame } from '../src/games/ludoStorage';

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

describe('Ludo save and resume', () => {
  test('restores the saved game state and board theme after a fresh load', () => {
    const storage = memoryStorage();
    const game = rollLudoDie(createLudoGame('ai'), 6);

    expect(saveLudoGame(game, 'midnight', storage)).toBe(true);
    const restored = loadLudoSave(storage);

    expect(restored?.game).toEqual(game);
    expect(restored?.theme).toBe('midnight');
    expect(restored?.version).toBe(1);
  });

  test('clears invalid or outdated saved data rather than restoring a broken game', () => {
    const storage = memoryStorage();
    storage.setItem('bongo-ludo-saved-game', JSON.stringify({ version: 0, game: {} }));

    expect(loadLudoSave(storage)).toBeNull();
    expect(storage.getItem('bongo-ludo-saved-game')).toBeNull();
  });
});