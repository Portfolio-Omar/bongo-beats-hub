import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Clock3, Headphones, Music2, Share2, Flame, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { readWrappedDays, WRAPPED_KEY, WrappedDay } from '@/components/wrapped/WrappedTracker';

const today = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
const formatTime = (seconds:number) => { const m=Math.floor(seconds/60); const h=Math.floor(m/60); return h ? h+'h '+m%60+'m' : m+' min'; };
const moodFor = (songs: WrappedDay['songs']) => {
  const text=songs.map(s=>(s.title+' '+s.artist).toLowerCase()).join(' ');
  if (/gospel|worship|praise/.test(text)) return { label:'Soulful & Inspired', emoji:'🙏', note:'You leaned into uplifting sounds today.' };
  if (/love|heart|romantic/.test(text)) return { label:'The Romantic', emoji:'❤️', note:'Your soundtrack carried feelings today.' };
  if (/dance|party|singeli/.test(text)) return { label:'The Party Starter', emoji:'🎉', note:'Your listening was full of energy.' };
  if (/old|classic|90s|2000/.test(text)) return { label:'The Nostalgia Keeper', emoji:'📻', note:'Classic sounds kept calling you back.' };
  return { label:'The Bongo Explorer', emoji:'🎧', note:'You explored your own rhythm today.' };
};

export default function WrappedDaily() {
  const [days,setDays]=useState<WrappedDay[]>([]);
  const refresh=()=>setDays(readWrappedDays());
  useEffect(()=>{ refresh(); const interval=window.setInterval(refresh,5000); window.addEventListener('bongo-wrapped-updated',refresh); window.addEventListener('storage',refresh); return ()=>{window.clearInterval(interval);window.removeEventListener('bongo-wrapped-updated',refresh);window.removeEventListener('storage',refresh);}; },[]);
  const day=days.find(d=>d.date===today()) || {date:today(),seconds:0,plays:0,songs:[]};
  const sorted=[...day.songs].sort((a,b)=>b.seconds-a.seconds || b.plays-a.plays);
  const topSong=sorted[0];
  const artists=day.songs.reduce<Record<string,number>>((acc,s)=>{acc[s.artist]=(acc[s.artist]||0)+s.seconds;return acc;},{});
  const topArtist=Object.entries(artists).sort((a,b)=>b[1]-a[1])[0];
  const mood=moodFor(day.songs);
  const streak=useMemo(()=>{let count=0;const keys=new Set(days.filter(d=>d.seconds>0).map(d=>d.date));const cursor=new Date();if(!keys.has(today()))cursor.setDate(cursor.getDate()-1);while(keys.has([cursor.getFullYear(),String(cursor.getMonth()+1).padStart(2,'0'),String(cursor.getDate()).padStart(2,'0')].join('-'))){count++;cursor.setDate(cursor.getDate()-1);}return count;},[days]);
  const share=()=>{const message='🎧 My Bongo Wrapped Daily\n'+formatTime(day.seconds)+' listening time · '+day.plays+' plays\nTop song: '+(topSong?.title||'Not yet')+(topSong?' — '+topSong.artist:'')+'\nTop artist: '+(topArtist?.[0]||'Discovering')+'\nMy mood: '+mood.emoji+' '+mood.label+'\nListen on Bongo Beats!';
    if(navigator.share) navigator.share({title:'My Bongo Wrapped Daily',text:message}).catch(()=>{}); else if(navigator.clipboard) navigator.clipboard.writeText(message);
  };
  const clear=()=>{if(!window.confirm('Clear your personal Wrapped listening history on this device?'))return;localStorage.removeItem(WRAPPED_KEY);refresh();};
  return <main className="container mx-auto max-w-5xl px-4 py-8 pb-36">
    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-violet-950 via-fuchsia-900 to-orange-700 p-7 text-white shadow-2xl sm:p-12">
      <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-pink-400/20 blur-3xl"/><div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl"/>
      <div className="relative"><Badge className="mb-5 border-white/30 bg-white/15 text-white"><CalendarDays className="mr-1 h-3 w-3"/> YOUR DAILY RECAP</Badge>
      <p className="text-sm font-semibold uppercase tracking-[.25em] text-white/75">Bongo Beats presents</p><h1 className="mt-2 text-5xl font-black tracking-tight sm:text-7xl">WRAPPED<span className="text-amber-300">.</span></h1>
      <p className="mt-3 max-w-xl text-white/80">Your day. Your songs. Your soundtrack. A personal snapshot of what you've been listening to.</p>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[{icon:Clock3,value:formatTime(day.seconds),label:'Listening time'},{icon:Music2,value:String(day.plays),label:'Song plays'},{icon:Headphones,value:String(day.songs.length),label:'Unique songs'},{icon:Flame,value:String(streak),label:'Day streak'}].map((x)=><div key={x.label} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur"><x.icon className="mb-3 h-5 w-5 text-amber-300"/><p className="text-2xl font-black sm:text-3xl">{x.value}</p><p className="mt-1 text-xs text-white/70">{x.label}</p></div>)}
      </div></div>
    </section>
    {day.plays===0 ? <section className="mt-7 rounded-3xl border bg-card p-8 text-center sm:p-12"><div className="text-5xl">🎶</div><h2 className="mt-4 text-2xl font-black">Your story starts with a song</h2><p className="mx-auto mt-2 max-w-md text-muted-foreground">Play music on Bongo Beats. Your daily recap will build automatically as you listen.</p><Button asChild className="mt-6"><Link to="/music">Start listening</Link></Button></section> : <>
      <div className="mt-7 grid gap-5 md:grid-cols-2">
        <section className="rounded-3xl border bg-card p-6"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Your top track today</p>{topSong&&<div className="mt-4 flex items-center gap-4">{topSong.cover_url?<img src={topSong.cover_url} alt="" className="h-24 w-24 rounded-2xl object-cover"/>:<div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-muted text-3xl">🎵</div>}<div className="min-w-0"><h2 className="truncate text-xl font-black">{topSong.title}</h2><p className="truncate text-muted-foreground">{topSong.artist}</p><p className="mt-2 text-sm font-semibold text-primary">{formatTime(topSong.seconds)} listened</p></div></div>}</section>
        <section className="rounded-3xl border bg-card p-6"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Artist of the day</p><div className="mt-4"><div className="text-5xl">🌟</div><h2 className="mt-3 text-2xl font-black">{topArtist?.[0]||'Keep listening'}</h2><p className="text-muted-foreground">{topArtist?formatTime(topArtist[1])+' of your listening time':'Your favourite artist will appear here.'}</p></div></section>
      </div>
      <section className="mt-5 rounded-3xl border bg-card p-6"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Your music personality</p><div className="mt-3 flex items-center gap-4"><span className="text-5xl">{mood.emoji}</span><div><h2 className="text-2xl font-black">{mood.label}</h2><p className="text-muted-foreground">{mood.note}</p></div></div></section>
      <section className="mt-5 rounded-3xl border bg-card p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-black">Your soundtrack today</h2><span className="text-xs text-muted-foreground">{sorted.length} tracks</span></div><div className="mt-4 divide-y">{sorted.slice(0,8).map((s,i)=><div key={s.id} className="flex items-center gap-3 py-3"><span className="w-5 text-sm text-muted-foreground">{i+1}</span>{s.cover_url?<img src={s.cover_url} alt="" className="h-12 w-12 rounded-lg object-cover"/>:<div className="h-12 w-12 rounded-lg bg-muted"/>}<div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.title}</p><p className="truncate text-sm text-muted-foreground">{s.artist}</p></div><div className="text-right text-xs text-muted-foreground">{formatTime(s.seconds)}<br/>{s.plays} plays</div></div>)}</div></section>
    </>}
    <div className="mt-6 flex flex-wrap gap-3"><Button onClick={share} className="bg-gradient-to-r from-violet-600 to-pink-600 text-white"><Share2 className="mr-2 h-4 w-4"/> Share my Wrapped</Button><Button asChild variant="outline"><Link to="/music">Play more music</Link></Button></div>
    <p className="mt-6 text-center text-xs text-muted-foreground">Your listening recap is private and stored on this device. Listening time is estimated while playback is active.</p>
    <button onClick={clear} className="mx-auto mt-3 block text-xs text-muted-foreground underline">Clear my Wrapped history</button>
  </main>;
}
