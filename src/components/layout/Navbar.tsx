import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';
import { Menu, Home, Music, Settings, Moon, Sun, User, LogOut, Heart, LogIn, MessageSquare, Globe, Radio, Dice5, Swords } from 'lucide-react';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { useLanguage } from '@/context/LanguageContext';
import GamificationWidget from '@/components/gamification/GamificationWidget';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';
import { Badge } from '@/components/ui/badge';
import logo from '@/assets/logo.png';
import NotificationBell from '@/components/notifications/NotificationBell';

const Navbar: React.FC = () => {
  const { isAuthenticated, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const unreadCount = useUnreadMessages();

  const navItems = [
    { name: t('home'), path: '/', icon: <Home className="h-4 w-4" /> },
    { name: t('music'), path: '/music', icon: <Music className="h-4 w-4" /> },
    { name: 'BeatArena', path: '/beatarena', icon: <Swords className="h-4 w-4" /> },
    { name: t('podcasts'), path: '/podcasts', icon: <Radio className="h-4 w-4" /> },
    { name: t('play_ludo'), path: '/ludo', icon: <Dice5 className="h-4 w-4" /> },
    { name: t('messages'), path: '/messages', icon: <MessageSquare className="h-4 w-4" />, badge: unreadCount },
  ];

  return (
    <header className="fixed top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <nav className="container mx-auto px-4">
        <div className="flex min-h-14 items-center gap-3 py-2">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <img src={logo} alt="Bongo Old Skool" className="h-9 w-9 rounded-full object-cover" />
            <span className="font-heading font-bold text-lg hidden sm:block bg-gradient-to-r from-gold to-yellow-600 bg-clip-text text-transparent">
              Bongo Old Skool
            </span>
          </Link>

          <div className="hidden xl:flex flex-1 min-w-0 items-center justify-center gap-0.5">
            {navItems.map((item: any) => (
              <Link key={item.path} to={item.path}>
                <Button variant="ghost" size="sm"
                  className={cn("gap-1 px-2 text-xs whitespace-nowrap transition-all relative", location.pathname === item.path && "bg-primary/10 text-primary")}>
                  {item.icon}{item.name}
                  {item.badge ? (
                    <Badge className="ml-1 h-4 min-w-[16px] px-1 text-[10px] bg-red-500 text-white border-0">
                      {item.badge > 99 ? '99+' : item.badge}
                    </Badge>
                  ) : null}
                </Button>
              </Link>
            ))}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {isAuthenticated && <NotificationBell />}
            {isAuthenticated && <div className="hidden 2xl:block"><GamificationWidget compact /></div>}
            <Button variant="ghost" size="icon" onClick={() => setLanguage(language === 'en' ? 'sw' : 'en')} 
              className="rounded-full h-9 w-9" title={language === 'en' ? 'Switch to Swahili' : 'Switch to English'}>
              <Globe className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full h-9 w-9">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {isAuthenticated ? (
              <div className="hidden xl:flex items-center gap-1">
                <Link to="/profile">
                  <Button variant="ghost" size="icon" className="rounded-full h-9 w-9"><User className="h-4 w-4" /></Button>
                </Link>
                <Link to="/favorites">
                  <Button variant="ghost" size="icon" className="rounded-full h-9 w-9"><Heart className="h-4 w-4" /></Button>
                </Link>
                <Link to="/settings">
                  <Button variant="ghost" size="icon" className="rounded-full h-9 w-9"><Settings className="h-4 w-4" /></Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={signOut} className="gap-2">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="hidden xl:flex items-center gap-2">
                <Link to="/auth">
                  <Button variant="outline" size="sm" className="gap-2 border-gold/50 hover:bg-gold/10">
                    <LogIn className="h-4 w-4" />Sign In
                  </Button>
                </Link>
              </div>
            )}

            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild className="xl:hidden">
                <Button variant="ghost" size="icon" className="rounded-full h-9 w-9"><Menu className="h-5 w-5" /></Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 p-0">
                <div className="flex flex-col h-full">
                  <div className="p-4 border-b border-border/40 flex items-center gap-3">
                    <img src={logo} alt="Bongo Old Skool" className="h-10 w-10 rounded-full object-cover" />
                    <span className="font-heading font-bold bg-gradient-to-r from-gold to-yellow-600 bg-clip-text text-transparent">
                      Bongo Old Skool
                    </span>
                  </div>
                  <div className="flex-1 py-4 space-y-1 px-2">
                    {navItems.map((item: any) => (
                      <Link key={item.path} to={item.path} onClick={() => setMobileMenuOpen(false)}>
                        <Button variant="ghost"
                          className={cn("w-full justify-start gap-3 relative", location.pathname === item.path && "bg-primary/10 text-primary")}>
                          {item.icon}{item.name}
                          {item.badge ? (
                            <Badge className="ml-auto h-4 min-w-[16px] px-1 text-[10px] bg-red-500 text-white border-0">
                              {item.badge > 99 ? '99+' : item.badge}
                            </Badge>
                          ) : null}
                        </Button>
                      </Link>
                    ))}
                    {isAuthenticated && (
                      <>
                        <Link to="/profile" onClick={() => setMobileMenuOpen(false)}>
                          <Button variant="ghost" className="w-full justify-start gap-3"><User className="h-4 w-4" /> Profile</Button>
                        </Link>
                        <Link to="/favorites" onClick={() => setMobileMenuOpen(false)}>
                          <Button variant="ghost" className="w-full justify-start gap-3"><Heart className="h-4 w-4" /> Favorites</Button>
                        </Link>
                        <Link to="/settings" onClick={() => setMobileMenuOpen(false)}>
                          <Button variant="ghost" className="w-full justify-start gap-3"><Settings className="h-4 w-4" /> Settings</Button>
                        </Link>
                      </>
                    )}
                  </div>
                  <div className="p-4 border-t border-border/40">
                    {isAuthenticated ? (
                      <Button variant="outline" className="w-full gap-2" onClick={() => { signOut(); setMobileMenuOpen(false); }}>
                        <LogOut className="h-4 w-4" /> Sign Out
                      </Button>
                    ) : (
                      <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>
                        <Button className="w-full gap-2 bg-gold hover:bg-gold/90 text-gold-foreground">
                          <User className="h-4 w-4" /> Register / Sign In
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
