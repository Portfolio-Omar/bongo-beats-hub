import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { AudioProvider } from "@/context/AudioContext";
import { LanguageProvider } from "@/context/LanguageContext";
import Layout from "@/components/layout/Layout";
import EnhancedAudioPlayer from "@/components/ui-custom/EnhancedAudioPlayer";
import AIChatbot from "@/components/chat/AIChatbot";
import ReferralNotifier from "@/components/monetization/ReferralNotifier";

import Index from "./pages/Index";
import Music from "./pages/Music";
import BeatArena from "./pages/BeatArena";
import Discover from "./pages/Discover";
import FanClubs from "./pages/FanClubs";
import Quiz from "./pages/Quiz";
import Radio from "./pages/Radio";
import WrappedDaily from "./pages/WrappedDaily";
import WrappedTracker from "./components/wrapped/WrappedTracker";
import Player from "./pages/Player";
import Contact from "./pages/Contact";
import Admin from "./pages/Admin";
import Auth from "./pages/Auth";
import Feedback from "./pages/Feedback";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import MobileMenu from "./pages/MobileMenu";
import Blog from "./pages/Blog";
import BlogDetail from "./pages/BlogDetail";
import Favorites from "./pages/Favorites";
import Playlists from "./pages/Playlists";
import Monetization from "./pages/Monetization";
import Leaderboard from "./pages/Leaderboard";
import Profile from "./pages/Profile";
import Community from "./pages/Community";
import Shorts from "./pages/Shorts";
import CreateShort from "./pages/CreateShort";
import Install from "./pages/Install";
import Live from "./pages/Live";
import Downloads from "./pages/Downloads";
import Messages from "./pages/Messages";
import AudioRooms from "./pages/AudioRooms";
import RecordingDetail from "./pages/RecordingDetail";
import Podcasts from "./pages/Podcasts";
import ListenTogether from "./pages/ListenTogether";
import ListenRoom from "./pages/ListenRoom";
import Ludo from "./pages/Ludo";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Cookies from "./pages/Cookies";
import ListeningRewardTracker from "./components/monetization/ListeningRewardTracker";
import SecurityTracker from "./components/SecurityTracker";
import LiveNotifier from "./components/live/LiveNotifier";
import GamificationTracker from "./components/gamification/GamificationTracker";
import MessageNotifier from "./components/messaging/MessageNotifier";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <AudioProvider>
          <LanguageProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Routes>
                <Route path="/player" element={<Player />} />
                <Route path="*" element={
                  <Layout>
                    <Routes>
                      <Route path="/" element={<Index />} />
                      <Route path="/music" element={<Music />} />
                      <Route path="/beatarena" element={<BeatArena />} />
                      <Route path="/discover" element={<Discover />} />
                      <Route path="/fan-clubs" element={<FanClubs />} />
                      <Route path="/quiz" element={<Quiz />} />
                      <Route path="/radio" element={<Radio />} />
                      <Route path="/wrapped" element={<WrappedDaily />} />
                      <Route path="/contact" element={<Contact />} />
                      <Route path="/feedback" element={<Feedback />} />
                      <Route path="/favorites" element={<Favorites />} />
                      <Route path="/playlists" element={<Playlists />} />
                      <Route path="/admin" element={<Admin />} />
                      <Route path="/auth" element={<Auth />} />
                      <Route path="/settings" element={<Settings />} />
                      <Route path="/menu" element={<MobileMenu />} />
                      <Route path="/blog" element={<Blog />} />
                      <Route path="/blog/:slug" element={<BlogDetail />} />
                      <Route path="/monetization" element={<Monetization />} />
                      <Route path="/leaderboard" element={<Leaderboard />} />
                      <Route path="/profile" element={<Profile />} />
                      <Route path="/community" element={<Community />} />
                      <Route path="/shorts" element={<Shorts />} />
                      <Route path="/create-short" element={<CreateShort />} />
                      <Route path="/install" element={<Install />} />
                      <Route path="/live" element={<Live />} />
                      <Route path="/downloads" element={<Downloads />} />
                      <Route path="/messages" element={<Messages />} />
                      <Route path="/audio-rooms" element={<AudioRooms />} />
                      <Route path="/recordings/:id" element={<RecordingDetail />} />
                      <Route path="/podcasts" element={<Podcasts />} />
                      <Route path="/listen" element={<ListenTogether />} />
                      <Route path="/listen/:id" element={<ListenRoom />} />
                      <Route path="/ludo" element={<Ludo />} />
                      <Route path="/terms" element={<Terms />} />
                      <Route path="/privacy" element={<Privacy />} />
                      <Route path="/cookies" element={<Cookies />} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Layout>
                } />
              </Routes>
              <EnhancedAudioPlayer />
              <ListeningRewardTracker />
              <SecurityTracker />
              <ReferralNotifier />
              <LiveNotifier />
              <GamificationTracker />
              <WrappedTracker />
              <MessageNotifier />
              <AIChatbot />
            </BrowserRouter>
          </LanguageProvider>
        </AudioProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
