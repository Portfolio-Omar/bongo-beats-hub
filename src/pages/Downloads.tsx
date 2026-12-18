import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/context/AuthContext';
import { useAudio } from '@/context/AudioContext';
import { supabase } from '@/integrations/supabase/client';
import {
  Download, Play, Pause, Search, Trash2, Music, Wifi, WifiOff,
  HardDrive, Loader2, CheckCircle, X, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import type { Song } from '@/types/music';
import {
  deleteOfflineSong, getOfflineSongs, getOfflineStorageEstimate,
  requestPersistentOfflineStorage, saveOfflineSong, type OfflineSongInfo
} from '@/lib/offline-music';

interface AvailableSong {
  id: string;
  title: string;
  artist: string;
  audio_url: string;
  cover_url: string | null;
}

interface DownloadProgress {
  percent: number;
  loaded: number;
  total: number | null;
}

const Downloads: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const { playSong, currentSong, isPlaying, togglePlayPause } = useAudio();
  const navigate = useNavigate();
  const [downloads, setDownloads] = useState<OfflineSongInfo[]>([]);
  const [availableSongs, setAvailableSongs] = useState<AvailableSong[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloading, setDownloading] = useState<Record<string, DownloadProgress>>({});
  const [tab, setTab] = useState<'downloaded' | 'browse'>('downloaded');
  const [online, setOnline] = useState(navigator.onLine);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const aborters = useRef<Map<string, AbortController>>(new Map());

  const loadDownloads = useCallback(async () => {
    try {
      const [songs, estimate] = await Promise.all([getOfflineSongs(), getOfflineStorageEstimate()]);
      setDownloads(songs);
      setStorage(estimate);
    } catch (error) {
      console.error('Failed to load offline library:', error);
      toast.error(error instanceof Error ? error.message : 'Could not read offline music storage.');
    }
  }, []);

  useEffect(() => {
    void requestPersistentOfflineStorage();
    void loadDownloads();
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const fetchSongs = async () => {
      try {
        const { data, error } = await supabase
          .from('songs')
          .select('id, title, artist, audio_url, cover_url')
          .eq('published', true)
          .order('title');
        if (error) throw error;
        if (data) setAvailableSongs(data as AvailableSong[]);
      } catch (error) {
        console.warn('Could not refresh the online song catalogue:', error);
      }
    };
    void fetchSongs();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      aborters.current.forEach(controller => controller.abort());
      aborters.current.clear();
    };
  }, [loadDownloads]);

  const downloadSong = async (song: AvailableSong) => {
    if (!online) {
      toast.error('Connect to the internet before downloading music.');
      return;
    }
    if (aborters.current.has(song.id)) return;

    const controller = new AbortController();
    aborters.current.set(song.id, controller);
    setDownloading(prev => ({ ...prev, [song.id]: { percent: 0, loaded: 0, total: null } }));

    try {
      const response = await fetch(song.audio_url, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`The music server returned ${response.status}. Please try again.`);

      const contentLength = Number(response.headers.get('content-length')) || null;
      const chunks: BlobPart[] = [];
      let loaded = 0;

      if (response.body) {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          loaded += value.byteLength;
          setDownloading(prev => ({
            ...prev,
            [song.id]: {
              loaded,
              total: contentLength,
              percent: contentLength ? Math.min(99, Math.round((loaded / contentLength) * 100)) : 0,
            },
          }));
        }
      } else {
        const blob = await response.blob();
        chunks.push(blob);
        loaded = blob.size;
      }

      const blob = new Blob(chunks, {
        type: response.headers.get('content-type') || 'audio/mpeg',
      });
      if (!blob.size) throw new Error('The downloaded audio file is empty. Please try again.');

      await saveOfflineSong({
        id: song.id,
        title: song.title,
        artist: song.artist,
        audio_url: song.audio_url,
        cover_url: song.cover_url,
        audio_blob: blob,
        size: blob.size,
        downloaded_at: Date.now(),
        content_type: blob.type,
      });

      await loadDownloads();
      setDownloading(prev => {
        const next = { ...prev };
        delete next[song.id];
        return next;
      });
      toast.success(`"${song.title}" is saved for offline listening.`);
    } catch (error) {
      if (controller.signal.aborted) {
        toast.info(`Download cancelled: ${song.title}`);
      } else {
        console.error('Offline download failed:', error);
        const message = error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'Your phone is low on storage. Delete some downloads and try again.'
          : error instanceof Error ? error.message : 'Download failed. Check your connection and try again.';
        toast.error(message);
      }
      setDownloading(prev => {
        const next = { ...prev };
        delete next[song.id];
        return next;
      });
    } finally {
      aborters.current.delete(song.id);
    }
  };

  const cancelDownload = (id: string) => aborters.current.get(id)?.abort();

  const deleteSong = async (id: string) => {
    try {
      await deleteOfflineSong(id);
      await loadDownloads();
      toast.success('Song removed from offline storage.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not remove this download.');
    }
  };

  const playOffline = async (song: OfflineSongInfo) => {
    const selected = availableSongs.find(item => item.id === song.id);
    const playableSong: Song = {
      id: song.id,
      title: song.title,
      artist: song.artist,
      genre: '',
      year: '',
      duration: '',
      audio_url: song.audio_url || selected?.audio_url || '',
      cover_url: song.cover_url || '',
      created_at: '',
      published: true,
      download_count: 0,
    };
    if (currentSong?.id === song.id && isPlaying) {
      togglePlayPause();
      return;
    }
    await playSong(playableSong, [playableSong]);
  };

  const isDownloaded = (id: string) => downloads.some(song => song.id === id);
  const filteredAvailable = availableSongs.filter(song =>
    song.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    song.artist.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredDownloads = downloads.filter(song =>
    song.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    song.artist.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const totalSize = downloads.reduce((sum, song) => sum + song.size, 0);
  const formatSize = (bytes: number) => bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(0)} KB`;

  if (!isAuthenticated) {
    return (
      <div className="container py-12 text-center">
        <h1 className="text-2xl font-bold mb-4">Sign In Required</h1>
        <p className="text-muted-foreground mb-4">Sign in to download songs for offline listening.</p>
        <Button onClick={() => navigate('/auth')}>Sign In</Button>
      </div>
    );
  }

  return (
    <div className="container max-w-4xl py-6 sm:py-12">
      <div className="flex items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <Download className="h-6 w-6 text-primary" /> Downloads
          </h1>
          <p className="text-muted-foreground text-sm mt-1 flex items-center gap-2">
            {online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
            {online ? 'Online — download music for offline listening' : 'Offline — your saved music is still available'}
          </p>
        </div>
        <Badge variant="secondary" className="flex items-center gap-1 shrink-0">
          <HardDrive className="h-3 w-3" /> {downloads.length} songs · {formatSize(totalSize)}
        </Badge>
      </div>

      {storage && (
        <p className="text-xs text-muted-foreground mb-4">
          Device storage used by this app: {formatSize(storage.usage)}
          {storage.quota ? ` of ${formatSize(storage.quota)} available to the app` : ''}
        </p>
      )}

      <div className="flex gap-2 mb-6">
        <Button variant={tab === 'downloaded' ? 'default' : 'outline'} onClick={() => setTab('downloaded')} className="gap-2">
          <WifiOff className="h-4 w-4" /> My Downloads ({downloads.length})
        </Button>
        <Button variant={tab === 'browse' ? 'default' : 'outline'} onClick={() => setTab('browse')} className="gap-2">
          <Wifi className="h-4 w-4" /> Browse & Download
        </Button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search songs..." value={searchQuery} onChange={event => setSearchQuery(event.target.value)} className="pl-9" />
      </div>

      {tab === 'downloaded' ? (
        <div className="space-y-2">
          {filteredDownloads.length === 0 ? (
            <div className="text-center py-16">
              <Download className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No downloaded songs</h3>
              <p className="text-muted-foreground mb-4">Save songs while online, then play them here without data.</p>
              <Button onClick={() => setTab('browse')}>Browse Songs</Button>
            </div>
          ) : filteredDownloads.map(song => (
            <Card key={song.id} className="border-border hover:border-primary/30 transition-colors">
              <CardContent className="p-3 flex items-center gap-3">
                <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                  {song.cover_url ? <img src={song.cover_url} alt="" className="w-full h-full object-cover" /> : <Music className="h-5 w-5 text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{song.title}</p>
                  <p className="text-sm text-muted-foreground truncate">{song.artist}</p>
                  <p className="text-xs text-muted-foreground">{formatSize(song.size)} · Saved offline</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => void playOffline(song)}>
                    {currentSong?.id === song.id && isPlaying ? <Pause className="h-4 w-4 text-primary" /> : <Play className="h-4 w-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => void deleteSong(song.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <ScrollArea className="h-[60vh]">
          <div className="space-y-2">
            {filteredAvailable.map(song => {
              const progress = downloading[song.id];
              const saved = isDownloaded(song.id);
              return (
                <Card key={song.id} className="border-border hover:border-primary/30 transition-colors">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                      {song.cover_url ? <img src={song.cover_url} alt="" className="w-full h-full object-cover" /> : <Music className="h-5 w-5 text-muted-foreground" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{song.title}</p>
                      <p className="text-sm text-muted-foreground truncate">{song.artist}</p>
                      {progress && (
                        <div className="mt-2 space-y-1">
                          <Progress value={progress.percent} className="h-1.5" />
                          <p className="text-xs text-muted-foreground">
                            {formatSize(progress.loaded)}{progress.total ? ` / ${formatSize(progress.total)}` : ' downloaded'}
                            {progress.total ? ` · ${progress.percent}%` : ''}
                          </p>
                        </div>
                      )}
                    </div>
                    {saved ? (
                      <Badge variant="secondary" className="gap-1 text-xs shrink-0"><CheckCircle className="h-3 w-3" /> Saved</Badge>
                    ) : progress ? (
                      <Button size="icon" variant="outline" onClick={() => cancelDownload(song.id)} aria-label="Cancel download">
                        <X className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" className="gap-1" disabled={!online} onClick={() => void downloadSong(song)}>
                        <Download className="h-3 w-3" /> Save
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            {!online && <p className="text-sm text-muted-foreground text-center py-4">Connect to the internet to browse and download more songs.</p>}
          </div>
        </ScrollArea>
      )}
      <div className="flex justify-end mt-4">
        <Button variant="ghost" size="sm" className="gap-2" onClick={() => void loadDownloads()}>
          <RefreshCw className="h-4 w-4" /> Refresh library
        </Button>
      </div>
    </div>
  );
};

export default Downloads;
