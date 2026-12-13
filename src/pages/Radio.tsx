import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Radio as RadioIcon, Play, SkipForward, Pause, Music2, Headphones, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAudio } from '@/context/AudioContext';
import { Song } from '@/types/music';

const stations = [
  {id:'oldskool',name:'Old Skool Classics',tag:'Golden era favourites',emoji:'📻',terms:['old skool','old school','classic','90s','2000s'],color:'from-amber-500 to-orange-700'},
  {id:'love',name:'Bongo Love',tag:'Love songs & slow jams',emoji:'❤️',terms:['love','r&b','slow','romantic'],color:'from-rose-500 to-pink-700'},
  {id:'hits',name:'Bongo Hits',tag:'Popular Bongo Flava',emoji:'🔥',terms:['bongo','afropop','afrobeats','flava'],color:'from-fuchsia-500 to-purple-700'},
  {id:'gospel',name:'Gospel Corner',tag:'Praise & inspiration',emoji:'🙏',terms:['gospel','worship','praise'],color:'from-sky-500 to-blue-700'},
  {id:'party',name:'Party Mode',tag:'Upbeat dance favourites',emoji:'🎉',terms:['dance','party','singeli','afro'],color:'from-emerald-500 to-teal-700'},
];
const Radio: React.FC = () => {
  const { playSong, currentSong, isPlaying, togglePlayPause } = useAudio();
  const [stationId,setStationId] = useState('oldskool');
  const [position,setPosition] = useState(0);
  const {data:songs=[],isLoading} = useQuery({queryKey:['radio-songs'],queryFn:async()=>{const {data,error}=await supabase.from('songs').select('*').eq('published',true);if(error)throw error;return (data||[]) as Song[];}});
  const station = stations.find(s=>s.id===stationId)!;
  const queue = useMemo(()=>{
    const matches=songs.filter(song=>{const text=(song.genre+' '+song.title+' '+song.artist+' '+song.year).toLowerCase();return station.terms.some(term=>text.includes(term));});
    return (matches.length>=3?matches:songs).slice().sort((a,b)=>((b.download_count||0)-(a.download_count||0)));
  },[songs,station]);
  const start=(index=0)=>{if(queue[index]){setPosition(index);playSong(queue[index],queue);}};
  const next=()=>start((position+1)%Math.max(queue.length,1));
  return <main className="container mx-auto max-w-6xl px-4 py-8 pb-36">
    <div className="mb-8"><Badge className="mb-3"><RadioIcon className="mr-1 h-3 w-3"/> Always in the groove</Badge><h1 className="text-3xl sm:text-5xl font-black">Bongo Radio</h1><p className="mt-2 text-muted-foreground">Choose a station and let the music flow.</p></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{stations.map(s=><button key={s.id} onClick={()=>{setStationId(s.id);setPosition(0);}} className={`group rounded-2xl bg-gradient-to-br ${s.color} p-5 text-left text-white shadow-lg transition hover:-translate-y-1 ${stationId===s.id?'ring-4 ring-primary ring-offset-2 ring-offset-background':''}`}><div className="flex items-start justify-between"><span className="text-4xl">{s.emoji}</span>{stationId===s.id&&<Badge variant="secondary">Selected</Badge>}</div><h2 className="mt-8 text-xl font-black">{s.name}</h2><p className="text-sm text-white/80">{s.tag}</p></button>)}</div>
    <section className="mt-8 overflow-hidden rounded-3xl border bg-card"><div className={`bg-gradient-to-r ${station.color} p-6 text-white sm:p-8`}><div className="flex items-center gap-3"><RadioIcon className="h-6 w-6"/><span className="text-xs font-bold uppercase tracking-[.2em]">Now broadcasting</span></div><div className="mt-3 flex flex-wrap items-end justify-between gap-4"><div><p className="text-3xl font-black">{station.name}</p><p className="text-white/80">{station.tag}</p></div><div className="text-5xl">{station.emoji}</div></div></div>
    <div className="p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-widest text-muted-foreground">Station library</p><h3 className="text-xl font-bold">{queue.length} tracks available</h3></div><div className="flex gap-2"><Button onClick={()=>start(0)} disabled={!queue.length||isLoading}><Play className="mr-2 h-4 w-4"/> Play station</Button><Button variant="outline" size="icon" onClick={next} disabled={!queue.length}><SkipForward className="h-4 w-4"/></Button></div></div>
    {currentSong&&queue.some(s=>s.id===currentSong.id)&&<div className="mt-5 flex items-center gap-3 rounded-xl bg-muted p-3"><img src={currentSong.cover_url} className="h-14 w-14 rounded-lg object-cover" alt=""/><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">Playing now</p><p className="truncate font-semibold">{currentSong.title}</p><p className="truncate text-sm text-muted-foreground">{currentSong.artist}</p></div><Button size="icon" variant="ghost" onClick={togglePlayPause}>{isPlaying?<Pause/>:<Play/>}</Button></div>}
    <div className="mt-5 divide-y">{queue.slice(0,15).map((s,i)=><button key={s.id} onClick={()=>start(i)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-muted/60"><span className="w-6 text-center text-sm text-muted-foreground">{i+1}</span><img src={s.cover_url} alt="" className="h-11 w-11 rounded-md object-cover bg-muted"/><span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.title}</span><span className="block truncate text-sm text-muted-foreground">{s.artist}</span></span><Play className="h-4 w-4 text-primary"/></button>)}</div>
    {!queue.length&&!isLoading&&<p className="py-8 text-center text-muted-foreground">No songs are published yet. Add songs in Admin to bring this station to life.</p>}</div></section>
  </main>;
};
export default Radio;