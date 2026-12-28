import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AudioProvider, useAudio } from './context/AudioContext';
import { HiddenYouTubeEngine } from './components/player/HiddenYouTubeEngine';
import { MiniPlayer } from './components/player/MiniPlayer';
import { FullPlayerModal } from './components/player/FullPlayerModal';
import { BottomNav } from './components/navigation/BottomNav';
import { HomeScreen } from './components/home/HomeScreen';
import { SearchScreen } from './components/search/SearchScreen';
import { LibraryScreen } from './components/library/LibraryScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';

type TabKey = 'home' | 'search' | 'library' | 'settings';

const MainContent: React.FC = () => {
  const { activeTab, themeSettings, currentAccent } = useAudio();
  const isLight = themeSettings.mode === 'light';

  const [mountedTabs, setMountedTabs] = useState<Record<TabKey, boolean>>({
    home: activeTab === 'home',
    search: activeTab === 'search',
    library: activeTab === 'library',
    settings: activeTab === 'settings',
  });
  const prevTabRef = useRef<TabKey>(activeTab as TabKey);
  const scrollByTabRef = useRef<Record<TabKey, number>>({
    home: 0,
    search: 0,
    library: 0,
    settings: 0,
  });

  useEffect(() => {
    const tab = activeTab as TabKey;
    setMountedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [activeTab]);

  useEffect(() => {
    const onScroll = () => {
      const current = prevTabRef.current;
      scrollByTabRef.current[current] = window.scrollY || document.documentElement.scrollTop || 0;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const nextTab = activeTab as TabKey;
    const prevTab = prevTabRef.current;
    if (prevTab === nextTab) return;
    prevTabRef.current = nextTab;
    const targetY = scrollByTabRef.current[nextTab] || 0;
    window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  // Dismiss static zero-flicker opening screen only after first frames are painted
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const dismiss = (window as unknown as { __oblivionDismissSplash?: (immediate?: boolean) => void }).__oblivionDismissSplash;
        if (typeof dismiss === 'function') {
          dismiss(false);
        }
      });
    });
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  return (
    <main
      className={`relative min-h-screen font-sans antialiased selection:bg-violet-500 selection:text-white pb-[calc(6.75rem+env(safe-area-inset-bottom))] transition-colors duration-200 ${
        isLight ? 'text-slate-900' : 'text-white'
      }`}
    >
      {/* Subtle fast ambient glow backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div
          className={`absolute -top-28 -left-24 w-72 h-72 rounded-full blur-3xl ${currentAccent.bgClass} ${
            isLight ? 'opacity-[0.12]' : 'opacity-[0.16]'
          }`}
        />
        <div
          className={`absolute top-1/3 -right-24 w-64 h-64 rounded-full blur-3xl ${currentAccent.bgClass} ${
            isLight ? 'opacity-[0.08]' : 'opacity-[0.11]'
          }`}
        />
      </div>

      {/* Background / Repositionable Playback Engine (background logic preserved) */}
      <HiddenYouTubeEngine />

      {/* Kept-alive Screen Views (lazy-mounted on first visit, hidden via CSS when inactive) */}
      {(mountedTabs.home || activeTab === 'home') && (
        <div className={activeTab === 'home' ? 'block tab-panel-active' : 'hidden'}>
          <HomeScreen isActive={activeTab === 'home'} />
        </div>
      )}
      {(mountedTabs.search || activeTab === 'search') && (
        <div className={activeTab === 'search' ? 'block tab-panel-active' : 'hidden'}>
          <SearchScreen isActive={activeTab === 'search'} />
        </div>
      )}
      {(mountedTabs.library || activeTab === 'library') && (
        <div className={activeTab === 'library' ? 'block tab-panel-active' : 'hidden'}>
          <LibraryScreen isActive={activeTab === 'library'} />
        </div>
      )}
      {(mountedTabs.settings || activeTab === 'settings') && (
        <div className={activeTab === 'settings' ? 'block tab-panel-active' : 'hidden'}>
          <SettingsScreen isActive={activeTab === 'settings'} />
        </div>
      )}

      {/* Inverted bottom blur barrier behind BottomNav (captures taps so videos behind are never clicked) */}
      <div
        className="app-bottom-blur"
        aria-hidden="true"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      />

      {/* Floating Mini Player */}
      <MiniPlayer />

      {/* Full Player Modal */}
      <FullPlayerModal />

      {/* Navigation */}
      <BottomNav />
    </main>
  );
};

export default function App() {
  return (
    <AudioProvider>
      <MainContent />
    </AudioProvider>
  );
}
