import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Swords, Trophy, Flame, Music2, Users, Clock3, Share2, Play, Plus, Loader2, Crown, Radio, ShieldCheck, Sparkles, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useAudio } from '@/context/AudioContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type BattleType = 'song' | 'artist';
type Side = 'left' | 'right';
type Song = { id: string; title: string; artist: string; cover_url: string | null; audio_url: string };
type Battle = {
  id: string; battle_type: BattleType; title: string; description: string | null;
  left_label: string; right_label: string; left_song_id: string | null; right_song_id: string | null;
  left_cover_url: string | null; right_cover_url: string | null;
  left_votes: number; right_votes: number; status: string; closes_at: string; created_at: string;
  leftSong?: Song; rightSong?: Song;
};

const TOKEN_KEY = 'bongo-beatarena-voter-v1';
let fallbackVoterToken: string | null = null;
function getVoterToken() {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 3 | 8)).toString(16);
          });
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    try {
      let token = sessionStorage.getItem(TOKEN_KEY);
      if (!token) { token = 'session-' + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem(TOKEN_KEY, token); }
      return token;
    } catch {
      fallbackVoterToken ||= 'session-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      return fallbackVoterToken;
    }
  }
}
function isClosed(battle: Battle) {
  return battle.status !== 'active' || new Date(battle.closes_at).getTime() <= Date.now();
}
function formatTimeLeft(date: string) {
  const ms = new Date(date).getTime() - Date.now();
  if (ms <= 0) return 'Voting closed';
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`;
}

const BeatArena: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const { playSong } = useAudio();
  const [battles, setBattles] = useState<Battle[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, Side>>({});
  const [loading, setLoading] = useState(true);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | BattleType>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [battleType, setBattleType] = useState<BattleType>('song');
  const [leftSongId, setLeftSongId] = useState('');
  const [rightSongId, setRightSongId] = useState('');
  const [battleTitle, setBattleTitle] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const loadArena = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: battleRows, error: battleError }, { data: songRows, error: songError }] = await Promise.all([
        (supabase as any).from('arena_battles').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('songs').select('id,title,artist,cover_url,audio_url').eq('published', true).order('title').limit(500),
      ]);
      if (battleError) throw battleError;
      if (songError) throw songError;
      const songList = (songRows || []) as Song[];
      setSongs(songList);
      const songMap = new Map(songList.map(song => [song.id, song]));
      const mapped = ((battleRows || []) as Battle[]).map(b => ({
        ...b,
        leftSong: b.left_song_id ? songMap.get(b.left_song_id) : undefined,
        rightSong: b.right_song_id ? songMap.get(b.right_song_id) : undefined,
      }));
      setBattles(mapped);
      try {
        const stored = JSON.parse(localStorage.getItem('bongo-beatarena-votes') || '{}');
        setMyVotes(stored && typeof stored === 'object' ? stored : {});
      } catch { setMyVotes({}); }
    } catch (error: any) {
      console.error('BeatArena load failed:', error);
      toast.error(error?.message || 'Could not load BeatArena. Apply the database migration and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadArena(); }, [loadArena]);

  useEffect(() => {
    const channel = supabase.channel('beatarena-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'arena_battles' }, () => {
        loadArena();
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadArena]);

  const activeBattles = useMemo(() => battles.filter(b => !isClosed(b)), [battles]);
  const completedBattles = useMemo(() => battles.filter(isClosed), [battles]);
  const visibleBattles = useMemo(() => (filter === 'all' ? activeBattles : activeBattles.filter(b => b.battle_type === filter)), [activeBattles, filter]);
  const totalVotes = battles.reduce((sum, b) => sum + (b.left_votes || 0) + (b.right_votes || 0), 0);
  const champion = [...completedBattles].sort((a, b) => (b.left_votes + b.right_votes) - (a.left_votes + a.right_votes))[0];

  const vote = async (battle: Battle, side: Side) => {
    if (isClosed(battle)) { toast.error('This battle has closed.'); return; }
    if (myVotes[battle.id]) { toast.error('You have already voted in this battle on this browser.'); return; }
    setVotingId(battle.id);
    try {
      const { data, error } = await (supabase as any).rpc('cast_arena_vote', {
        p_battle_id: battle.id, p_side: side, p_voter_token: getVoterToken(),
      });
      if (error) throw error;
      if (data?.already_voted) {
        const originalSide = (data.voted_side === 'right' ? 'right' : 'left') as Side;
        setMyVotes(prev => ({ ...prev, [battle.id]: originalSide }));
        toast.error('A vote from this browser has already been recorded.');
        return;
      }
      if (!data?.success) throw new Error('Vote could not be recorded.');
      const next = { ...myVotes, [battle.id]: side };
      setMyVotes(next);
      try { localStorage.setItem('bongo-beatarena-votes', JSON.stringify(next)); } catch {}
      setBattles(prev => prev.map(b => b.id === battle.id ? {
        ...b,
        left_votes: Number(data.left_votes ?? b.left_votes + (side === 'left' ? 1 : 0)),
        right_votes: Number(data.right_votes ?? b.right_votes + (side === 'right' ? 1 : 0)),
      } : b));
      toast.success(`Your vote for ${side === 'left' ? battle.left_label : battle.right_label} is in!`);
    } catch (error: any) {
      console.error('BeatArena vote failed:', error);
      toast.error(error?.message || 'Your vote could not be recorded.');
    } finally {
      setVotingId(null);
    }
  };

  const createBattle = async () => {
    const left = songs.find(s => s.id === leftSongId);
    const right = songs.find(s => s.id === rightSongId);
    if (!left || !right || left.id === right.id) { toast.error('Choose two different songs.'); return; }
    if (battleType === 'artist' && left.artist.trim().toLowerCase() === right.artist.trim().toLowerCase()) {
      toast.error('Choose songs from two different artists.'); return;
    }
    const leftLabel = battleType === 'song' ? left.title : left.artist;
    const rightLabel = battleType === 'song' ? right.title : right.artist;
    setCreating(true);
    try {
      const payload = {
        battle_type: battleType,
        title: battleTitle.trim() || `${leftLabel} vs ${rightLabel}`,
        description: description.trim() || null,
        left_label: leftLabel, right_label: rightLabel,
        left_song_id: left.id, right_song_id: right.id,
        left_cover_url: left.cover_url, right_cover_url: right.cover_url,
        created_by: user?.id,
        closes_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      };
      const { error } = await (supabase as any).from('arena_battles').insert(payload);
      if (error) throw error;
      toast.success('Battle launched! The arena is open.');
      setCreateOpen(false); setBattleTitle(''); setDescription(''); setLeftSongId(''); setRightSongId('');
      await loadArena();
    } catch (error: any) {
      console.error('BeatArena create failed:', error);
      toast.error(error?.message || 'Could not create battle. Admin access and the database migration are required.');
    } finally { setCreating(false); }
  };

  const shareBattle = async (battle: Battle) => {
    const url = `${window.location.origin}/beatarena`;
    const text = `🔥 ${battle.title} — vote in the Bongo Beats BeatArena!`;
    try {
      if (navigator.share) await navigator.share({ title: 'BeatArena', text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); toast.success('Battle link copied.'); }
    } catch { /* share sheet dismissed */ }
  };

  const renderBattle = (battle: Battle, index: number, closed = false) => {
    const total = battle.left_votes + battle.right_votes;
    const leftPct = total ? Math.round(battle.left_votes / total * 100) : 0;
    const rightPct = total ? 100 - leftPct : 0;
    const voted = myVotes[battle.id];
    const winner = battle.left_votes === battle.right_votes ? null : battle.left_votes > battle.right_votes ? 'left' : 'right';
    const leftSong = battle.leftSong;
    const rightSong = battle.rightSong;
    return (
      <motion.article key={battle.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.04, 0.2) }}
        className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#10121b] shadow-xl shadow-black/20">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />
        <div className="p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge className={battle.battle_type === 'artist' ? 'border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-200' : 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200'}>
                {battle.battle_type === 'artist' ? 'ARTIST BATTLE' : 'SONG BATTLE'}
              </Badge>
              {closed ? <Badge variant="secondary">FINAL</Badge> : <Badge className="border-emerald-400/30 bg-emerald-500/15 text-emerald-200">LIVE</Badge>}
            </div>
            <span className="flex items-center gap-1 text-xs text-slate-400"><Clock3 className="h-3.5 w-3.5" />{closed ? 'Voting closed' : formatTimeLeft(battle.closes_at)}</span>
          </div>
          <h2 className="mb-1 text-lg font-black tracking-tight text-white sm:text-xl">{battle.title}</h2>
          {battle.description && <p className="mb-4 text-sm text-slate-400">{battle.description}</p>}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <div className="min-w-0 text-center">
              <div className="relative mx-auto mb-3 aspect-square w-full max-w-[180px] overflow-hidden rounded-xl border border-cyan-300/30 bg-gradient-to-br from-cyan-500/30 to-blue-950 shadow-lg shadow-cyan-950/30">
                {(battle.left_cover_url || leftSong?.cover_url) ? <img src={battle.left_cover_url || leftSong?.cover_url || ''} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Music2 className="h-12 w-12 text-cyan-100/60" /></div>}
                {leftSong && <button onClick={() => playSong(leftSong as any)} className="absolute bottom-2 right-2 rounded-full bg-black/75 p-2 text-white hover:bg-cyan-500" aria-label="Preview left entry"><Play className="h-4 w-4 fill-current" /></button>}
              </div>
              <p className="line-clamp-2 min-h-10 text-sm font-bold text-white sm:text-base">{battle.left_label}</p>
              {battle.battle_type === 'artist' && leftSong && <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">Featured: {leftSong.title}</p>}
              <p className="mt-2 text-2xl font-black tabular-nums text-cyan-300">{leftPct}%</p>
              <p className="text-[11px] text-slate-500">{battle.left_votes.toLocaleString()} votes</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-gradient-to-br from-fuchsia-600 to-rose-600 text-sm font-black italic text-white shadow-lg shadow-fuchsia-950/50 sm:h-16 sm:w-16 sm:text-lg">VS</div>
            <div className="min-w-0 text-center">
              <div className="relative mx-auto mb-3 aspect-square w-full max-w-[180px] overflow-hidden rounded-xl border border-fuchsia-300/30 bg-gradient-to-br from-fuchsia-500/30 to-purple-950 shadow-lg shadow-fuchsia-950/30">
                {(battle.right_cover_url || rightSong?.cover_url) ? <img src={battle.right_cover_url || rightSong?.cover_url || ''} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Music2 className="h-12 w-12 text-fuchsia-100/60" /></div>}
                {rightSong && <button onClick={() => playSong(rightSong as any)} className="absolute bottom-2 right-2 rounded-full bg-black/75 p-2 text-white hover:bg-fuchsia-500" aria-label="Preview right entry"><Play className="h-4 w-4 fill-current" /></button>}
              </div>
              <p className="line-clamp-2 min-h-10 text-sm font-bold text-white sm:text-base">{battle.right_label}</p>
              {battle.battle_type === 'artist' && rightSong && <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">Featured: {rightSong.title}</p>}
              <p className="mt-2 text-2xl font-black tabular-nums text-fuchsia-300">{rightPct}%</p>
              <p className="text-[11px] text-slate-500">{battle.right_votes.toLocaleString()} votes</p>
            </div>
          </div>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white/10">
            <div className="bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-700" style={{ width: `${leftPct}%` }} />
            <div className="bg-gradient-to-r from-fuchsia-500 to-rose-500 transition-all duration-700" style={{ width: `${rightPct}%` }} />
          </div>
          {!closed ? (
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button disabled={!!voted || votingId === battle.id} onClick={() => vote(battle, 'left')}
                className="h-11 border border-cyan-300/30 bg-cyan-500/15 font-bold text-cyan-100 hover:bg-cyan-500/25">
                {votingId === battle.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : voted === 'left' ? <ShieldCheck className="mr-2 h-4 w-4" /> : null}
                {voted === 'left' ? 'VOTED' : 'VOTE LEFT'}
              </Button>
              <Button disabled={!!voted || votingId === battle.id} onClick={() => vote(battle, 'right')}
                className="h-11 border border-fuchsia-300/30 bg-fuchsia-500/15 font-bold text-fuchsia-100 hover:bg-fuchsia-500/25">
                {votingId === battle.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : voted === 'right' ? <ShieldCheck className="mr-2 h-4 w-4" /> : null}
                {voted === 'right' ? 'VOTED' : 'VOTE RIGHT'}
              </Button>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-400/10 p-3 text-center">
              <Crown className="mx-auto mb-1 h-5 w-5 text-amber-300" />
              <p className="text-sm font-bold text-amber-100">{winner ? `${winner === 'left' ? battle.left_label : battle.right_label} wins the battle!` : 'This battle ended in a draw!'}</p>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-500">
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{total.toLocaleString()} total votes</span>
            <button onClick={() => shareBattle(battle)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-slate-300 hover:bg-white/10 hover:text-white"><Share2 className="h-3.5 w-3.5" /> Share battle</button>
          </div>
        </div>
      </motion.article>
    );
  };

  const topBattles = [...battles].sort((a, b) => (b.left_votes + b.right_votes) - (a.left_votes + a.right_votes)).slice(0, 5);

  return (
    <div className="min-h-screen bg-[#080a12] pb-28 text-white">
      <section className="relative isolate overflow-hidden border-b border-white/10 bg-[#0d1020]">
        <div className="absolute inset-0 -z-10 opacity-60" style={{ backgroundImage: 'radial-gradient(ellipse at 15% 20%, rgba(6,182,212,.25), transparent 42%), radial-gradient(ellipse at 85% 25%, rgba(217,70,239,.22), transparent 42%), linear-gradient(135deg,#0d1020,#111326 55%,#090b14)' }} />
        <div className="container mx-auto px-4 py-10 sm:py-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold tracking-[.2em] text-emerald-200"><Radio className="h-3 w-3" /> THE ARENA IS OPEN</div>
              <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-black tracking-tight sm:text-6xl">
                BEAT<span className="bg-gradient-to-r from-cyan-300 via-fuchsia-400 to-amber-300 bg-clip-text text-transparent">ARENA</span>
              </motion.h1>
              <p className="mt-3 max-w-xl text-sm text-slate-300 sm:text-base">Two songs. Two artists. One community. Pick your champion and make your voice count.</p>
            </div>
            {isAdmin && (
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild><Button className="h-11 gap-2 bg-gradient-to-r from-cyan-500 to-fuchsia-600 font-bold text-white hover:brightness-110"><Plus className="h-4 w-4" /> Launch a battle</Button></DialogTrigger>
                <DialogContent className="max-h-[90vh] overflow-y-auto">
                  <DialogHeader><DialogTitle>Launch a new arena battle</DialogTitle></DialogHeader>
                  <div className="space-y-4">
                    <div><label className="mb-1 block text-sm font-medium">Battle format</label><select value={battleType} onChange={e => setBattleType(e.target.value as BattleType)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="song">Song vs Song</option><option value="artist">Artist vs Artist</option></select></div>
                    <div><label className="mb-1 block text-sm font-medium">{battleType === 'song' ? 'First song' : 'First artist (choose a representative song)'}</label><select value={leftSongId} onChange={e => setLeftSongId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose entry A</option>{songs.map(s => <option key={s.id} value={s.id}>{s.title} — {s.artist}</option>)}</select></div>
                    <div><label className="mb-1 block text-sm font-medium">{battleType === 'song' ? 'Second song' : 'Second artist (choose a representative song)'}</label><select value={rightSongId} onChange={e => setRightSongId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose entry B</option>{songs.map(s => <option key={s.id} value={s.id}>{s.title} — {s.artist}</option>)}</select></div>
                    <div><label className="mb-1 block text-sm font-medium">Battle headline (optional)</label><Input value={battleTitle} onChange={e => setBattleTitle(e.target.value)} placeholder="e.g. The Bongo Flava Showdown" maxLength={100} /></div>
                    <div><label className="mb-1 block text-sm font-medium">Challenge details (optional)</label><Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Tell fans what this battle is about..." maxLength={400} /></div>
                    <p className="text-xs text-muted-foreground">Voting stays open for 24 hours. Only published songs can be selected.</p>
                    <Button className="w-full" disabled={creating || !leftSongId || !rightSongId} onClick={createBattle}>{creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Swords className="mr-2 h-4 w-4" />}Launch battle</Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </div>
          <div className="mt-8 grid grid-cols-3 gap-2 sm:max-w-xl sm:gap-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3"><Swords className="mb-2 h-5 w-5 text-cyan-300" /><p className="text-2xl font-black">{battles.length}</p><p className="text-[10px] uppercase tracking-wider text-slate-400 sm:text-xs">Battles</p></div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3"><Users className="mb-2 h-5 w-5 text-fuchsia-300" /><p className="text-2xl font-black">{totalVotes.toLocaleString()}</p><p className="text-[10px] uppercase tracking-wider text-slate-400 sm:text-xs">Community votes</p></div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3"><Flame className="mb-2 h-5 w-5 text-amber-300" /><p className="text-2xl font-black">{activeBattles.length}</p><p className="text-[10px] uppercase tracking-wider text-slate-400 sm:text-xs">Live now</p></div>
          </div>
        </div>
      </section>

      <div className="container mx-auto grid gap-7 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-black sm:text-2xl">Live battles</h2><p className="text-xs text-slate-400">Listen to both sides, then cast your anonymous vote.</p></div>
            <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-white/5 p-1">
              {(['all', 'song', 'artist'] as const).map(value => <button key={value} onClick={() => setFilter(value)} className={`rounded-md px-3 py-1.5 text-xs font-bold capitalize transition ${filter === value ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-white/10'}`}>{value === 'all' ? 'All' : value === 'song' ? 'Songs' : 'Artists'}</button>)}
            </div>
          </div>
          {loading ? <div className="flex min-h-56 items-center justify-center gap-2 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" />Loading the arena…</div> :
            visibleBattles.length ? <div className="space-y-5">{visibleBattles.map((battle, i) => renderBattle(battle, i))}</div> :
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[.03] px-5 py-12 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-fuchsia-500/20"><Swords className="h-8 w-8 text-cyan-200" /></div>
              <h3 className="text-lg font-bold">The arena is waiting</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-400">{isAdmin ? 'Launch the first battle using the button above.' : 'No live battles yet. Check back soon when the next showdown begins.'}</p>
              <Button variant="outline" onClick={loadArena} className="mt-5 gap-2 border-white/15 bg-white/5 text-white hover:bg-white/10"><RefreshCw className="h-4 w-4" />Refresh arena</Button>
            </div>
          }
          {completedBattles.length > 0 && <section className="mt-10"><h2 className="mb-4 flex items-center gap-2 text-xl font-black"><Trophy className="h-5 w-5 text-amber-300" />Hall of Fame</h2><div className="space-y-4">{completedBattles.slice(0, 3).map((battle, i) => renderBattle(battle, i, true))}</div></section>}
        </main>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-amber-300/20 bg-gradient-to-br from-amber-500/10 to-transparent p-4">
            <div className="mb-3 flex items-center gap-2 text-amber-200"><Trophy className="h-5 w-5" /><h3 className="font-black">Arena Hall of Fame</h3></div>
            {champion ? <><p className="text-xs text-slate-400">Most participated closed battle</p><p className="mt-1 font-bold text-white">{champion.title}</p><p className="mt-2 text-2xl font-black text-amber-200">{(champion.left_votes + champion.right_votes).toLocaleString()} <span className="text-xs font-medium text-slate-400">votes</span></p></> : <p className="text-sm text-slate-400">Champions will appear here when battles finish.</p>}
          </section>
          <section className="rounded-2xl border border-white/10 bg-[#10121b] p-4">
            <div className="mb-3 flex items-center gap-2"><Sparkles className="h-5 w-5 text-cyan-300" /><h3 className="font-black">Most contested</h3></div>
            {topBattles.length ? <div className="space-y-3">{topBattles.map((battle, i) => <div key={battle.id} className="flex items-start gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-xs font-black text-cyan-200">{i + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{battle.title}</p><p className="text-xs text-slate-500">{(battle.left_votes + battle.right_votes).toLocaleString()} votes</p></div></div>)}</div> : <p className="text-sm text-slate-500">No rankings yet.</p>}
          </section>
          <section className="rounded-2xl border border-cyan-300/15 bg-cyan-500/[.06] p-4">
            <div className="mb-2 flex items-center gap-2 text-cyan-200"><ShieldCheck className="h-5 w-5" /><h3 className="font-bold">Anonymous voting</h3></div>
            <p className="text-xs leading-relaxed text-slate-400">No account is needed. This browser receives a private voting token, and the database accepts one vote per token per battle. Clearing browser storage or switching devices can create a new token.</p>
          </section>
          <section className="rounded-2xl border border-white/10 bg-[#10121b] p-4">
            <h3 className="mb-2 font-bold">How to play</h3>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-400"><li>01. Preview both songs using the play controls.</li><li>02. Pick the song or artist you support.</li><li>03. Cast one anonymous vote per battle.</li><li>04. Watch the live scoreboard update.</li></ol>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default BeatArena;
