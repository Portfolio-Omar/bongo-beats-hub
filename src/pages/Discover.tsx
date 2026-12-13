import React, { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Heart, X, Play, SkipForward, Sparkles, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAudio } from '@/context/AudioContext';
import { Song } from '@/types/music';

const Discover: React.FC = () => {
  const { playSong } = useAudio();
  const [index, setIndex] = useState(0);
  const [liked, setLiked] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('bongo-discover-liked') || '[]'); } catch { return []; }
  });
  const [direction, setDirection] = useState<'left' | 'right' | null>(null);
  const touchStartX = useRef<number | null>(null);
  const { data: songs = [], isLoading } = useQuery({
    queryKey: ['discover-songs'],
    queryFn: async () => {
      const { data, error } = await supabase.from('songs').select('*').eq('published', true);
      if (error) throw error;
      return (data || []) as Song[];
    },
  });
  const ordered = useMemo(() => [...songs].sort((a,b) => (b.download_count || 0) - (a.download_count || 0)), [songs]);
  const song = ordered[index];
  const next = (side: 'left' | 'right') => {
    if (!song) return;
    setDirection(side);
    if (side === 'right') {
      const nextLiked = Array.from(new Set([...liked, song.id]));
      setLiked(nextLiked);
      localStorage.setItem('bongo-discover-liked', JSON.stringify(nextLiked));
    }
    window.setTimeout(() => { setIndex(i => i + 1); setDirection(null); }, 160);
  };
  const restart = () => setIndex(0);
  if (isLoading) return <div className="container py-20 text-center text-muted-foreground">Finding your next favourite…</div>;
  return <main className="container mx-auto max-w-5xl px-4 py-8 pb-36">
    <div className="mb-8 text-center"><Badge className="mb-3"><Sparkles className="mr-1 h-3 w-3"/> Your next favourite</Badge><h1 className="text-3xl sm:text-5xl font-black">Discover Music</h1><p className="mt-2 text-muted-foreground">Swipe right to save a song, left to skip. Tap play to listen.</p><p className="mt-3 text-xs text-muted-foreground">{Math.min(index + 1, ordered.length)} of {ordered.length} songs · {liked.length} liked</p></div>
    {song ? <div className="mx-auto max-w-md">
      <div onTouchStart={e => { touchStartX.current = e.touches[0].clientX; }} onTouchEnd={e => { if (touchStartX.current === null) return; const delta = e.changedTouches[0].clientX - touchStartX.current; if (Math.abs(delta) > 55) next(delta > 0 ? 'right' : 'left'); touchStartX.current = null; }} className={`touch-pan-y overflow-hidden rounded-3xl border bg-card shadow-2xl transition-all duration-150 ${direction === 'right' ? 'translate-x-16 rotate-6 opacity-0' : direction === 'left' ? '-translate-x-16 -rotate-6 opacity-0' : ''}`}>
        <div className="relative aspect-square bg-muted">{song.cover_url ? <img src={song.cover_url} alt={song.title} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-7xl">🎵</div>}<div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-6 pt-20 text-white"><p className="text-xs uppercase tracking-widest text-white/70">{song.genre || 'Bongo Flava'} {song.year ? '· '+song.year : ''}</p><h2 className="mt-1 text-3xl font-black">{song.title}</h2><p className="text-white/80">{song.artist}</p></div></div>
        <div className="flex items-center justify-center gap-5 p-5"><Button size="icon" variant="outline" className="h-14 w-14 rounded-full border-2" onClick={()=>next('left')} aria-label="Skip song"><X className="h-6 w-6"/></Button><Button size="icon" className="h-16 w-16 rounded-full bg-primary" onClick={()=>playSong(song, ordered)} aria-label="Play song"><Play className="h-7 w-7 fill-current"/></Button><Button size="icon" className="h-14 w-14 rounded-full bg-rose-600 text-white hover:bg-rose-700" onClick={()=>next('right')} aria-label="Like song"><Heart className="h-6 w-6"/></Button></div>
      </div>
      <div className="mt-4 flex justify-between text-xs text-muted-foreground"><span>← Skip</span><span>Like →</span></div>
    </div> : <div className="mx-auto max-w-md rounded-3xl border bg-card p-10 text-center"><div className="text-5xl">🎧</div><h2 className="mt-4 text-2xl font-bold">You've heard them all!</h2><p className="my-2 text-muted-foreground">You liked {liked.length} songs during this discovery session.</p><Button onClick={restart} className="mt-4"><RotateCcw className="mr-2 h-4 w-4"/> Start again</Button></div>}
    {liked.length > 0 && <div className="mt-8 text-center"><Button variant="ghost" onClick={()=>{setLiked([]);localStorage.removeItem('bongo-discover-liked');}}><Heart className="mr-2 h-4 w-4"/> Clear liked discoveries</Button></div>}
  </main>;
};
export default Discover;