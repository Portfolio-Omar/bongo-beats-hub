import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useQuery } from '@tanstack/react-query';
import { 
  Activity, Play, Music2, Headphones, Heart, Sparkles, Mic2, Radio, LogIn, User, Trophy, Wallet, Zap,
  ListMusic, Users, Clapperboard, BookOpen, MessageSquare, Download, Mic, TrendingUp, Swords, Flame, ChevronRight
} from 'lucide-react';
import { motion } from 'framer-motion';
import SongOfTheWeek from '@/components/ui-custom/SongOfTheWeek';
import RecentlyPlayed from '@/components/ui-custom/RecentlyPlayed';
import ContinueListening from '@/components/ui-custom/ContinueListening';
import PublicUpload from '@/components/ui-custom/PublicUpload';
import PromotedSongs from '@/components/monetization/PromotedSongs';
import { useAuth } from '@/context/AuthContext';
import { useAudio } from '@/context/AudioContext';
import { supabase } from '@/integrations/supabase/client';
import { Song } from '@/types/music';
import logo from '@/assets/logo.png';
import diamondPlatnumzBg from '@/assets/artist-diamond-platnumz.jpg';
import alikibaBg from '@/assets/artist-alikiba.jpg';

// Artist portraits used in the homepage hero slideshow.
const artistImages = [
  'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/3b/53/22/3b5322f7-4bdd-6531-d3ca-403a95912eb8/198999613797.jpg/1200x630bb.jpg', // Mr. Nice
  diamondPlatnumzBg,
  alikibaBg,
  'https://www.mwananchi.co.tz/resource/image/2992178/landscape_ratio3x2/1620/1080/debd1e2943f0084458a4267da7a9ac52/rh/pic-nature.jpg', // Juma Nature
  'https://i.scdn.co/image/ab6761610000e5ebdf7bdee8da8ab703c4d2713e', // Jose Chameleone
  'https://www.thecitizen.co.tz/resource/image/3844352/portrait_ratio1x1/1600/1600/c469212801d752cb60f514384eda0ba7/GD/prof-jay.jpg', // Professor Jay
  'https://commons.wikimedia.org/wiki/Special:FilePath/Judith_Wambura%2C.jpg', // Lady Jaydee
];
const heroImages = artistImages;

const Index: React.FC = () => {
  const { playSong } = useAudio();
  const { isAuthenticated } = useAuth();
  const [heroIndex, setHeroIndex] = React.useState(0);

  React.useEffect(() => {
    const interval = setInterval(() => {
      setHeroIndex(prev => (prev + 1) % heroImages.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const { data: featuredSongs } = useQuery({
    queryKey: ['featured-songs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('songs').select('*').eq('published', true)
        .order('created_at', { ascending: false }).limit(6);
      if (error) throw error;
      return data || [];
    }
  });

  const { data: mostDownloaded } = useQuery({
    queryKey: ['most-downloaded-home'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('songs')
        .select('*')
        .eq('published', true)
        .gt('download_count', 0)
        .order('download_count', { ascending: false })
        .limit(6);
      if (error) throw error;
      return data as Song[];
    }
  });

  const { data: platformStats } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: async () => {
      const [songsRes, earningsRes] = await Promise.all([
        supabase.from('songs').select('id', { count: 'exact', head: true }),
        supabase.from('user_earnings').select('total_earned'),
      ]);
      const totalEarned = earningsRes.data?.reduce((sum, r) => sum + Number(r.total_earned), 0) || 0;
      return {
        totalSongs: songsRes.count || 0,
        totalEarned,
        totalListeners: earningsRes.data?.length || 0,
      };
    }
  });

  const handlePlaySong = (song: Song) => {
    playSong(song, featuredSongs || []);
  };

  const handleRandomPlay = () => {
    if (featuredSongs && featuredSongs.length > 0) {
      const randomSong = featuredSongs[Math.floor(Math.random() * featuredSongs.length)];
      handlePlaySong(randomSong);
    }
  };

  // Sections that were removed from nav, now on homepage
  const quickLinks = [
    { name: 'Wrapped Daily', path: '/wrapped', icon: Activity, desc: 'Your personal daily music recap', color: 'text-fuchsia-500' },
    { name: 'Discover Music', path: '/discover', icon: Sparkles, desc: 'Swipe to find your next favourite', color: 'text-pink-500' },
    { name: 'Fan Clubs', path: '/fan-clubs', icon: Users, desc: 'Join artist communities', color: 'text-amber-500' },
    { name: 'Bongo Music Quiz', path: '/quiz', icon: Trophy, desc: 'Test your music knowledge', color: 'text-violet-500' },
    { name: 'Bongo Radio', path: '/radio', icon: Radio, desc: 'Listen to themed music stations', color: 'text-rose-500' },
    { name: 'Listen Together', path: '/listen', icon: Users, desc: 'Shared listening sessions', color: 'text-fuchsia-500' },
    { name: 'Podcasts', path: '/podcasts', icon: Mic, desc: 'Bongo Old Skool podcasts', color: 'text-amber-500' },
    { name: 'Rooms', path: '/audio-rooms', icon: Headphones, desc: 'Live audio listening rooms', color: 'text-sky-500' },
    { name: 'Downloads', path: '/downloads', icon: Download, desc: 'Offline music library', color: 'text-cyan-500' },
    { name: 'Playlists', path: '/playlists', icon: ListMusic, desc: 'Playlists & collections', color: 'text-purple-500' },
    { name: 'Community', path: '/community', icon: Users, desc: 'Chat with music lovers', color: 'text-blue-500' },
    { name: 'Messages', path: '/messages', icon: MessageSquare, desc: 'Private chats & song sharing', color: 'text-violet-500' },
    { name: 'Shorts', path: '/shorts', icon: Play, desc: 'Watch & create short videos', color: 'text-pink-500' },
    { name: 'Create Short', path: '/create-short', icon: Clapperboard, desc: 'Make your own short', color: 'text-orange-500' },
    { name: 'Live', path: '/live', icon: Radio, desc: 'Live streams & DJ sets', color: 'text-red-500' },
    { name: 'Earn', path: '/monetization', icon: Wallet, desc: 'Earn KSh by listening', color: 'text-green-500' },
    { name: 'Leaderboard', path: '/leaderboard', icon: Trophy, desc: 'Top earners & listeners', color: 'text-gold' },
    { name: 'Blog', path: '/blog', icon: BookOpen, desc: 'Music stories & news', color: 'text-indigo-500' },
    { name: 'Feedback', path: '/feedback', icon: MessageSquare, desc: 'Share your thoughts', color: 'text-teal-500' },
  ];

  return (
    <div className="min-h-screen bg-background home-page">
      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden home-hero">
        {heroImages.map((img, i) => (
          <div key={i} className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-[1200ms]"
            style={{ backgroundImage: `url(${img})`, opacity: i === heroIndex ? 1 : 0, filter: "brightness(1.22) saturate(1.12)" }} />
        ))}
        
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}
          className="relative text-center px-4 max-w-5xl mx-auto py-20 home-hero-content">
          
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.6, type: "spring" }}
            className="flex justify-center mb-8">
            <img src={logo} alt="Bongo Old Skool" className="w-32 h-32 md:w-40 md:h-40 rounded-full object-cover shadow-2xl border-4 border-gold/30" />
          </motion.div>

          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, delay: 0.2 }}>
            <h1 className="text-3xl sm:text-5xl md:text-7xl lg:text-8xl font-heading font-bold mb-6 bg-gradient-to-r from-gold via-yellow-500 to-gold bg-clip-text text-transparent">
              Welcome to Bongo Old Skool!
            </h1>
          </motion.div>
          
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
            className="text-base sm:text-xl md:text-3xl mb-4 text-muted-foreground font-display">
            Where every beat, every lyric, and every heartbreak from the 2000s still lives rent-free in our hearts.
          </motion.p>
          
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="space-y-3 mb-10">
            <p className="text-sm sm:text-lg md:text-xl text-muted-foreground italic">"If you don't know who Mr. Nice is, this site will confuse you."</p>
          </motion.div>
          
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}
            className="flex flex-col sm:flex-row gap-4 justify-center flex-wrap">
            <Button size="lg" asChild className="text-lg px-8 py-6 bg-gold hover:bg-gold/90 text-gold-foreground font-heading">
              <Link to="/music"><Music2 className="mr-2 h-5 w-5" />Take Me to the Music</Link>
            </Button>
            <Button size="lg" variant="outline" onClick={handleRandomPlay}
              className="text-lg px-8 py-6 border-gold/50 hover:bg-gold/10 font-heading">
              <Headphones className="mr-2 h-5 w-5" />Play a Random Old Skool Hit
            </Button>
            <Button size="lg" asChild variant="secondary"
              className="text-lg px-8 py-6 font-heading bg-amber-500/90 hover:bg-amber-500 text-white">
              <Link to="/podcasts"><Mic className="mr-2 h-5 w-5" />Listen to Podcasts</Link>
            </Button>
          </motion.div>

          {!isAuthenticated && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}
              className="mt-8 flex flex-col sm:flex-row gap-3 justify-center items-center">
              <p className="text-muted-foreground text-sm">Sign up to download songs & create playlists</p>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm" className="border-gold/50 hover:bg-gold/10">
                  <Link to="/auth"><LogIn className="mr-1 h-4 w-4" />Sign In</Link>
                </Button>
                <Button asChild size="sm" className="bg-gold hover:bg-gold/90 text-gold-foreground">
                  <Link to="/auth"><User className="mr-1 h-4 w-4" />Register Free</Link>
                </Button>
              </div>
            </motion.div>
          )}
        </motion.div>
      </section>

      {/* BeatArena spotlight */}
      <section className="relative overflow-hidden px-4 py-16 sm:py-20">
        <div className="absolute inset-0 bg-gradient-to-br from-[#071b2a] via-[#17102b] to-[#090d19]" />
        <div className="absolute -left-20 top-0 h-72 w-72 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="container relative mx-auto max-w-6xl">
          <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            className="grid items-center gap-8 rounded-3xl border border-white/10 bg-white/[.06] p-6 shadow-2xl backdrop-blur-sm sm:p-10 lg:grid-cols-[1.15fr_.85fr]">
            <div>
              <Badge className="mb-4 border border-cyan-300/30 bg-cyan-400/10 text-cyan-200">
                <Flame className="mr-1 h-3 w-3" /> FAN BATTLES · VOTE ANONYMOUSLY
              </Badge>
              <h2 className="text-4xl font-black tracking-tight text-white sm:text-5xl">
                THE MUSIC <span className="bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-amber-200 bg-clip-text text-transparent">ARENA</span>
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Your favourite songs. Your favourite legends. One winner. Enter BeatArena, choose your side and let the fans decide who rules Bongo music.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg" className="h-12 bg-gradient-to-r from-cyan-500 to-fuchsia-600 px-6 font-bold text-white hover:brightness-110">
                  <Link to="/beatarena"><Swords className="mr-2 h-5 w-5" />Enter BeatArena <ChevronRight className="ml-1 h-5 w-5" /></Link>
                </Button>
                <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/20 px-4 py-2 text-sm text-slate-300">
                  <Users className="h-4 w-4 text-cyan-300" /> No account needed to vote
                </div>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-md">
              <div className="absolute inset-4 rounded-full bg-fuchsia-500/20 blur-3xl" />
              <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                <div className="overflow-hidden rounded-2xl border border-cyan-300/40 bg-cyan-950/50 shadow-xl shadow-cyan-950/40">
                  <img src={alikibaBg} alt="Ali Kiba" className="aspect-[4/5] w-full object-cover" />
                  <div className="bg-cyan-950/90 p-2 text-center text-xs font-black tracking-wide text-cyan-100 sm:text-sm">TEAM ALI KIBA</div>
                </div>
                <div className="z-10 -mx-3 flex h-12 w-12 items-center justify-center rounded-full border border-fuchsia-300/50 bg-gradient-to-br from-fuchsia-600 to-rose-600 text-sm font-black italic text-white shadow-lg shadow-fuchsia-950/50 sm:h-16 sm:w-16 sm:text-lg">VS</div>
                <div className="overflow-hidden rounded-2xl border border-fuchsia-300/40 bg-fuchsia-950/50 shadow-xl shadow-fuchsia-950/40">
                  <img src={diamondPlatnumzBg} alt="Diamond Platnumz" className="aspect-[4/5] w-full object-cover" />
                  <div className="bg-fuchsia-950/90 p-2 text-center text-xs font-black tracking-wide text-fuchsia-100 sm:text-sm">TEAM DIAMOND</div>
                </div>
              </div>
              <p className="relative mt-4 text-center text-xs font-semibold uppercase tracking-[.25em] text-slate-400">Who owns the crown? You decide.</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Continue Listening */}
      <ContinueListening />

      {/* Platform Stats */}
      {platformStats && (
        <section className="py-12 px-4 bg-gradient-to-b from-card to-background">
          <div className="container mx-auto max-w-5xl">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { icon: Music2, label: 'Old Skool Tracks', value: `${platformStats.totalSongs}+`, color: 'text-gold' },
                { icon: Headphones, label: 'Active Listeners', value: `${platformStats.totalListeners}`, color: 'text-primary' },
                { icon: Wallet, label: 'Total Earned by Users', value: `KSh ${platformStats.totalEarned.toFixed(0)}`, color: 'text-green-500' },
              ].map((stat, i) => (
                <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }} viewport={{ once: true }}>
                  <Card className="text-center border-gold/20 hover:border-gold/50 transition-colors">
                    <CardContent className="pt-6">
                      <stat.icon className={`h-8 w-8 mx-auto mb-3 ${stat.color}`} />
                      <p className="text-3xl font-heading font-bold">{stat.value}</p>
                      <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>
      )}

      {/* Quick Access Sections */}
      <section className="py-16 px-4">
        <div className="container mx-auto max-w-6xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10">
            <h2 className="text-3xl md:text-5xl font-heading font-bold mb-3">Explore Everything</h2>
            <p className="text-muted-foreground">Quick access to all features</p>
          </motion.div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {quickLinks.map((link, i) => (
              <motion.div key={link.name} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }} viewport={{ once: true }}>
                <Link to={link.path}>
                  <Card className="group hover:shadow-lg transition-all duration-300 border-border hover:border-primary/30 h-full">
                    <CardContent className="p-4 text-center flex flex-col items-center gap-2">
                      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center group-hover:scale-110 transition-transform">
                        <link.icon className={`h-6 w-6 ${link.color}`} />
                      </div>
                      <h3 className="font-semibold text-sm">{link.name}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2">{link.desc}</p>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Earn While Listening CTA */}
      <section className="py-16 px-4 bg-gradient-to-r from-primary/5 via-gold/5 to-primary/5">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <Zap className="h-12 w-12 text-gold mx-auto mb-4" />
            <h2 className="text-3xl md:text-5xl font-heading font-bold mb-4">
              Listen & <span className="bg-gradient-to-r from-gold to-yellow-600 bg-clip-text text-transparent">Earn KSh</span>
            </h2>
            <p className="text-lg text-muted-foreground mb-6 max-w-2xl mx-auto">
              Get paid KSh 1.5 per song you listen to. Boost your earnings up to KSh 15/song with boosters. Share with friends & earn referral bonuses!
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button size="lg" asChild className="bg-gold hover:bg-gold/90 text-gold-foreground font-heading">
                <Link to="/monetization"><Wallet className="mr-2 h-5 w-5" />Start Earning Now</Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="border-gold/50 hover:bg-gold/10">
                <Link to="/leaderboard"><Trophy className="mr-2 h-5 w-5" />View Leaderboard</Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* The Golden Era */}
      <section className="py-20 px-4 bg-gradient-to-b from-card to-background">
        <div className="container mx-auto max-w-6xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-4xl md:text-6xl font-heading font-bold mb-6 bg-gradient-to-r from-gold to-yellow-600 bg-clip-text text-transparent">
              Before Wi-Fi, there was Wenge… and we survived!
            </h2>
            <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto mb-8">
              Step back to the days when phones had buttons, music videos had fog machines, and Dully Sykes was on every playlist.
            </p>
            <Button size="lg" asChild className="bg-gold hover:bg-gold/90 text-gold-foreground font-heading">
              <Link to="/music"><Headphones className="mr-2 h-5 w-5" />Start Vibing →</Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Legends */}
      <section className="py-20 px-4 bg-gradient-to-b from-background to-card">
        <div className="container mx-auto max-w-6xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-4xl md:text-6xl font-heading font-bold mb-6">Meet the OGs Who Made History</h2>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
            {[
              { name: 'Professor Jay', desc: 'Bars sharper than your teacher\'s cane.', icon: Mic2 },
              { name: 'Lady Jaydee', desc: 'The queen who made heartbreak sound sweet.', icon: Heart },
              { name: 'Juma Nature', desc: 'Every verse, a Nairobi–Dar express trip.', icon: Radio }
            ].map((legend, index) => (
              <motion.div key={legend.name} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }} viewport={{ once: true }}>
                <Card className="group hover:shadow-xl transition-all duration-300 border-gold/20 hover:border-gold/50">
                  <CardContent className="p-6 text-center">
                    <div className="mb-4 flex justify-center">
                      <div className="w-16 h-16 rounded-full bg-gold/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <legend.icon className="w-8 h-8 text-gold" />
                      </div>
                    </div>
                    <h3 className="text-2xl font-heading font-bold mb-3">{legend.name}</h3>
                    <p className="text-muted-foreground italic">"{legend.desc}"</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.4 }} viewport={{ once: true }} className="text-center">
            <Button size="lg" asChild className="bg-gold hover:bg-gold/90 text-gold-foreground font-heading">
              <Link to="/music"><Sparkles className="mr-2 h-5 w-5" />See More Legends →</Link>
            </Button>
          </motion.div>
        </div>
      </section>

      <SongOfTheWeek />
      <RecentlyPlayed />

      <section className="py-12 px-4">
        <div className="container mx-auto max-w-7xl">
          <PromotedSongs />
        </div>
      </section>

      <PublicUpload />

      {/* Most Downloaded Hits */}
      {mostDownloaded && mostDownloaded.length > 0 && (
        <section className="py-16 px-4 bg-gradient-to-b from-background to-card">
          <div className="container mx-auto max-w-7xl">
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10">
              <TrendingUp className="h-10 w-10 text-gold mx-auto mb-3" />
              <h2 className="text-3xl md:text-4xl font-heading font-bold mb-2">Most Downloaded Hits</h2>
              <p className="text-muted-foreground">The throwbacks fans can't stop saving offline</p>
            </motion.div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
              {mostDownloaded.map((song, i) => (
                <motion.div key={song.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }} viewport={{ once: true }}>
                  <Card
                    className="group cursor-pointer hover:shadow-lg transition-all duration-300 border-gold/20 hover:border-gold/50 overflow-hidden"
                    onClick={() => handlePlaySong(song)}
                  >
                    <CardContent className="p-0">
                      <div className="relative">
                        <img
                          src={song.cover_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80'}
                          alt={`${song.title} cover`} className="w-full aspect-square object-cover" loading="lazy"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300 flex items-center justify-center">
                          <Button variant="secondary" size="icon"
                            className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gold hover:bg-gold/90 text-gold-foreground">
                            <Play className="h-5 w-5" />
                          </Button>
                        </div>
                      </div>
                      <div className="p-3">
                        <p className="font-heading font-semibold text-sm line-clamp-1">{song.title}</p>
                        <p className="text-xs text-muted-foreground line-clamp-1">{song.artist}</p>
                        <Badge variant="secondary" className="mt-2 text-xs bg-gold/15 text-gold-foreground border-0">
                          <Download className="h-3 w-3 mr-1" />{song.download_count || 0}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Latest Hits */}
      <section className="py-20 px-4 bg-gradient-to-b from-card to-background">
        <div className="container mx-auto max-w-7xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} viewport={{ once: true }} className="text-center mb-12">
            <h2 className="text-4xl md:text-6xl font-heading font-bold mb-4">Latest Old Skool Hits</h2>
            <p className="text-lg text-muted-foreground">Fresh additions to the nostalgia collection</p>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.2 }} viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            {featuredSongs?.slice(0, 6).map((song, index) => (
              <motion.div key={song.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.1 }} viewport={{ once: true }}>
                <Card className="group hover:shadow-xl transition-all duration-300 cursor-pointer border-gold/20 hover:border-gold/50">
                  <CardContent className="p-0">
                    <div className="relative">
                      <img src={song.cover_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300&q=80'}
                        alt={`${song.title} cover`} className="w-full h-48 object-cover rounded-t-lg" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300 rounded-t-lg flex items-center justify-center">
                        <Button variant="secondary" size="icon"
                          className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-gold hover:bg-gold/90 text-gold-foreground"
                          onClick={() => handlePlaySong(song)}>
                          <Play className="h-6 w-6" />
                        </Button>
                      </div>
                    </div>
                    <div className="p-4">
                      <h3 className="font-heading font-semibold text-lg mb-1 line-clamp-1">{song.title}</h3>
                      <p className="text-muted-foreground mb-2 line-clamp-1">{song.artist}</p>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.4 }} viewport={{ once: true }} className="text-center">
            <Button size="lg" asChild className="bg-gold hover:bg-gold/90 text-gold-foreground font-heading">
              <Link to="/music">View All Music →</Link>
            </Button>
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default Index;
