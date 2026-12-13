import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Swords, RefreshCw, Trash2, CheckCircle2, Loader2, Plus } from 'lucide-react';

type Song = { id: string; title: string; artist: string; cover_url: string | null };
type Battle = {
  id: string; battle_type: 'song' | 'artist'; title: string; description: string | null;
  left_label: string; right_label: string; left_votes: number; right_votes: number;
  status: string; closes_at: string; created_at: string;
};

const fieldClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

const BeatArenaTab: React.FC = () => {
  const { user } = useAuth();
  const [battles, setBattles] = useState<Battle[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<'song' | 'artist'>('song');
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [battleResult, songResult] = await Promise.all([
        (supabase as any).from('arena_battles').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('songs').select('id,title,artist,cover_url').eq('published', true).order('title').limit(500),
      ]);
      if (battleResult.error) throw battleResult.error;
      if (songResult.error) throw songResult.error;
      setBattles((battleResult.data || []) as Battle[]);
      setSongs((songResult.data || []) as Song[]);
    } catch (error: any) {
      toast.error(error?.message || 'Could not load BeatArena. Confirm the database migration has been run.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const createBattle = async () => {
    const left = songs.find(song => song.id === leftId);
    const right = songs.find(song => song.id === rightId);
    if (!left || !right || left.id === right.id) {
      toast.error('Choose two different published songs.');
      return;
    }
    if (type === 'artist' && left.artist.trim().toLowerCase() === right.artist.trim().toLowerCase()) {
      toast.error('Choose songs by two different artists.');
      return;
    }
    const leftLabel = type === 'song' ? left.title : left.artist;
    const rightLabel = type === 'song' ? right.title : right.artist;
    setSaving(true);
    try {
      const { error } = await (supabase as any).from('arena_battles').insert({
        battle_type: type,
        title: title.trim() || `${leftLabel} vs ${rightLabel}`,
        description: description.trim() || null,
        left_label: leftLabel,
        right_label: rightLabel,
        left_song_id: left.id,
        right_song_id: right.id,
        left_cover_url: left.cover_url,
        right_cover_url: right.cover_url,
        created_by: user?.id,
        closes_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      if (error) throw error;
      toast.success('Battle launched successfully.');
      setLeftId(''); setRightId(''); setTitle(''); setDescription('');
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || 'Battle creation failed. Your signed-in account needs the Supabase admin role.');
    } finally { setSaving(false); }
  };

  const updateStatus = async (battle: Battle, status: 'active' | 'completed') => {
    const { error } = await (supabase as any).from('arena_battles').update({ status }).eq('id', battle.id);
    if (error) toast.error(error.message);
    else { toast.success(status === 'completed' ? 'Battle closed.' : 'Battle reopened.'); refresh(); }
  };

  const removeBattle = async (battle: Battle) => {
    if (!window.confirm(`Delete “${battle.title}” and its votes permanently?`)) return;
    const { error } = await (supabase as any).from('arena_battles').delete().eq('id', battle.id);
    if (error) toast.error(error.message);
    else { toast.success('Battle deleted.'); refresh(); }
  };

  const totalVotes = battles.reduce((sum, battle) => sum + battle.left_votes + battle.right_votes, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold"><Swords className="h-5 w-5 text-primary" />BeatArena management</h2>
          <p className="text-sm text-muted-foreground">Launch song or artist battles, monitor votes, and manage competitions.</p>
        </div>
        <Button variant="outline" onClick={refresh} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-4"><p className="text-2xl font-bold">{battles.length}</p><p className="text-xs text-muted-foreground">Total battles</p></div>
        <div className="rounded-lg border bg-card p-4"><p className="text-2xl font-bold">{battles.filter(b => b.status === 'active' && new Date(b.closes_at) > new Date()).length}</p><p className="text-xs text-muted-foreground">Live battles</p></div>
        <div className="col-span-2 rounded-lg border bg-card p-4 sm:col-span-1"><p className="text-2xl font-bold">{totalVotes.toLocaleString()}</p><p className="text-xs text-muted-foreground">Community votes</p></div>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-semibold"><Plus className="h-4 w-4" />Launch a new battle</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm"><span className="font-medium">Battle format</span><select className={fieldClass} value={type} onChange={e => setType(e.target.value as 'song' | 'artist')}><option value="song">Song vs Song</option><option value="artist">Artist vs Artist</option></select></label>
          <label className="space-y-1 text-sm"><span className="font-medium">First entry</span><select className={fieldClass} value={leftId} onChange={e => setLeftId(e.target.value)}><option value="">Choose song / artist</option>{songs.map(song => <option key={song.id} value={song.id}>{song.title} — {song.artist}</option>)}</select></label>
          <label className="space-y-1 text-sm"><span className="font-medium">Second entry</span><select className={fieldClass} value={rightId} onChange={e => setRightId(e.target.value)}><option value="">Choose song / artist</option>{songs.map(song => <option key={song.id} value={song.id}>{song.title} — {song.artist}</option>)}</select></label>
          <label className="space-y-1 text-sm"><span className="font-medium">Battle title (optional)</span><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Bongo Flava legends" maxLength={100} /></label>
        </div>
        <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Battle description (optional)" maxLength={400} />
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Voting runs for 24 hours. Only published songs can be selected.</p><Button onClick={createBattle} disabled={saving || !leftId || !rightId}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Swords className="mr-2 h-4 w-4" />}Launch battle</Button></div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">All battles</h3>
        {loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading battles…</div> :
          battles.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No battles yet. Launch your first battle above.</div> :
          battles.map(battle => {
            const closed = battle.status !== 'active' || new Date(battle.closes_at) <= new Date();
            return <div key={battle.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1"><div className="mb-1 flex flex-wrap items-center gap-2"><Badge variant={closed ? 'secondary' : 'default'}>{closed ? 'CLOSED' : 'LIVE'}</Badge><Badge variant="outline">{battle.battle_type === 'artist' ? 'ARTIST' : 'SONG'}</Badge><span className="text-xs text-muted-foreground">{new Date(battle.created_at).toLocaleDateString()}</span></div><p className="font-semibold">{battle.title}</p><p className="text-sm text-muted-foreground">{battle.left_label} ({battle.left_votes}) vs {battle.right_label} ({battle.right_votes})</p><p className="text-xs text-muted-foreground">Total votes: {(battle.left_votes + battle.right_votes).toLocaleString()} · Ends: {new Date(battle.closes_at).toLocaleString()}</p></div>
              <div className="flex shrink-0 flex-wrap gap-2">{closed ? <Button size="sm" variant="outline" onClick={() => updateStatus(battle, 'active')}><Swords className="mr-1 h-4 w-4" />Reopen</Button> : <Button size="sm" variant="outline" onClick={() => updateStatus(battle, 'completed')}><CheckCircle2 className="mr-1 h-4 w-4" />Close</Button>}<Button size="sm" variant="destructive" onClick={() => removeBattle(battle)}><Trash2 className="mr-1 h-4 w-4" />Delete</Button></div>
            </div>;
          })}
      </section>
      <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">If actions are rejected by Supabase, sign in with an account assigned the admin role in the user_roles table. The Admin Dashboard password unlocks this panel but does not grant database permissions.</p>
    </div>
  );
};

export default BeatArenaTab;
