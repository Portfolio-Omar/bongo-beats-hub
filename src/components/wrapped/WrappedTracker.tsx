import { useEffect, useRef } from 'react';
import { useAudio } from '@/context/AudioContext';

export interface WrappedSongStat { id: string; title: string; artist: string; cover_url?: string; plays: number; seconds: number; }
export interface WrappedDay { date: string; seconds: number; plays: number; songs: WrappedSongStat[]; }
export const WRAPPED_KEY = 'bongo-wrapped-daily-v1';

export function readWrappedDays(): WrappedDay[] {
  try { return JSON.parse(localStorage.getItem(WRAPPED_KEY) || '[]') as WrappedDay[]; } catch { return []; }
}
function saveWrappedDays(days: WrappedDay[]) {
  try { localStorage.setItem(WRAPPED_KEY, JSON.stringify(days.slice(0, 90))); } catch {}
}
function todayKey() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

export default function WrappedTracker() {
  const { currentSong, isPlaying } = useAudio();
  const lastSongId = useRef<string | null>(null);

  useEffect(() => {
    if (!currentSong || currentSong.id === lastSongId.current) return;
    lastSongId.current = currentSong.id;
    const days = readWrappedDays();
    const key = todayKey();
    const day = days.find(d => d.date === key) || { date: key, seconds: 0, plays: 0, songs: [] };
    day.plays += 1;
    const song = day.songs.find(s => s.id === currentSong.id);
    if (song) song.plays += 1;
    else day.songs.push({ id: currentSong.id, title: currentSong.title, artist: currentSong.artist, cover_url: currentSong.cover_url, plays: 1, seconds: 0 });
    saveWrappedDays([day, ...days.filter(d => d.date !== key)]);
    window.dispatchEvent(new Event('bongo-wrapped-updated'));
  }, [currentSong]);

  useEffect(() => {
    if (!isPlaying || !currentSong) return;
    const timer = window.setInterval(() => {
      const days = readWrappedDays();
      const key = todayKey();
      const day = days.find(d => d.date === key) || { date: key, seconds: 0, plays: 0, songs: [] };
      day.seconds += 10;
      const song = day.songs.find(s => s.id === currentSong.id);
      if (song) song.seconds += 10;
      else day.songs.push({ id: currentSong.id, title: currentSong.title, artist: currentSong.artist, cover_url: currentSong.cover_url, plays: 0, seconds: 10 });
      saveWrappedDays([day, ...days.filter(d => d.date !== key)]);
      window.dispatchEvent(new Event('bongo-wrapped-updated'));
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentSong]);
  return null;
}
