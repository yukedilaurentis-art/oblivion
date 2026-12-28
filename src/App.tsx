import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AudioProvider, useAudio } from './context/AudioContext';
import { HiddenYouTubeEngine } from './components/player/HiddenYouTubeEngine';
import { MiniPlayer } from './components/player/MiniPlayer';
import { FullPlayerModal } from './components/player/FullPlayerModal';
import { BottomNav } from './components/navigation/BottomNav';
import { HomeScreen } from './components/home/HomeScreen';

const loadSearchScreen = () => import('./components/search/SearchScreen');
const loadLibraryScreen = () => import('./components/library/LibraryScreen');
const loadSettingsScreen = () => import('./components/settings/SettingsScreen');

const SearchScreen = React.lazy(() =>
  loadSearchScreen().then((m) => ({ default: m.SearchScreen }))
);
const LibraryScreen = React.lazy(() =>
  loadLibraryScreen().then((m) => ({ default: m.LibraryScreen }))
);
const SettingsScreen = React.lazy(() =>
  loadSettingsScreen().then((m) => ({ default: m.SettingsScreen }))
);

type TabKey = 'home' | 'search' | 'library' | 'settings';

const TabLoadingFallback: React.FC = () => (
  <div className="min-h-[60vh] w-full flex items-center justify-center pt-[calc(5.25rem+env(safe-area-inset-top))]">
    <div
      className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white/80 animate-spin"
      aria-label="Carregando"
    />
  </div>
);

const MainContent: React.FC = () => {
  const { activeTab, themeSettings } = useAudio();
  const isLight = themeSettings.mode === 'light';
  const isPureAmoled = themeSettings.mode === 'amoled_black' || themeSettings.mode === 'dark';
  const isAmoledPro = !isLight && !isPureAmoled;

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

  // Idle-prefetch secondary tab bundles so the first switch feels instant
  useEffect(() => {
    const prefetch = () => {
      void loadSearchScreen();
      void loadLibraryScreen();
      void loadSettingsScreen();
    };
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetch, { timeout: 2200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 900);
    return () => window.clearTimeout(timer);
  }, []);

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
      className={`relative w-full min-h-screen font-sans antialiased selection:bg-violet-500 selection:text-white pb-[calc(6.75rem+env(safe-area-inset-bottom))] transition-colors duration-200 ${
        isLight ? 'text-slate-900' : 'text-white'
      }`}
    >
      {/* Dedicated base background layer guaranteeing full-viewport coverage in every mode */}
      <div
        className="fixed inset-0 z-0 pointer-events-none transition-colors duration-300"
        style={{
          backgroundColor: isLight ? '#f4f6fa' : '#000000',
        }}
        aria-hidden="true"
      />

      {/* AMOLED Pro: pure #000000 base with soft diffuse diagonal ambient blurs tinted dynamically by var(--accent-rgb) */}
      {isAmoledPro && (
        <div className="amoled-ambient-layer" aria-hidden="true">
          <div className="amoled-glow amoled-glow-top-right" />
          <div className="amoled-glow amoled-glow-mid-left" />
          <div className="amoled-glow amoled-glow-bottom-right" />
          <div className="amoled-grain" />
        </div>
      )}

      {/* Light mode: subtle ambient accent tint (AMOLED stays pure #000000 with NO colored blur blobs) */}
      {isLight && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
          <div
            className="absolute -top-32 -left-28 w-[58vw] max-w-[540px] aspect-square rounded-full blur-[120px] opacity-[0.12] transition-colors duration-500"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          <div
            className="absolute bottom-[8%] -right-28 w-[54vw] max-w-[500px] aspect-square rounded-full blur-[130px] opacity-[0.08] transition-colors duration-500"
            style={{ backgroundColor: 'var(--accent)' }}
          />
        </div>
      )}

      {/* Single Persistent Playback Engine (never recreated/moved across tabs or modes) */}
      <HiddenYouTubeEngine />

      {/* Kept-alive Screen Views (code-split & lazy-mounted on first visit, hidden via CSS when inactive) */}
      {(mountedTabs.home || activeTab === 'home') && (
        <div className={activeTab === 'home' ? 'relative z-[1] block w-full tab-panel-active' : 'hidden'}>
          <HomeScreen isActive={activeTab === 'home'} />
        </div>
      )}
      {(mountedTabs.search || activeTab === 'search') && (
        <div className={activeTab === 'search' ? 'relative z-[1] block w-full tab-panel-active' : 'hidden'}>
          <Suspense fallback={<TabLoadingFallback />}>
            <SearchScreen isActive={activeTab === 'search'} />
          </Suspense>
        </div>
      )}
      {(mountedTabs.library || activeTab === 'library') && (
        <div className={activeTab === 'library' ? 'relative z-[1] block w-full tab-panel-active' : 'hidden'}>
          <Suspense fallback={<TabLoadingFallback />}>
            <LibraryScreen isActive={activeTab === 'library'} />
          </Suspense>
        </div>
      )}
      {(mountedTabs.settings || activeTab === 'settings') && (
        <div className={activeTab === 'settings' ? 'relative z-[1] block w-full tab-panel-active' : 'hidden'}>
          <Suspense fallback={<TabLoadingFallback />}>
            <SettingsScreen isActive={activeTab === 'settings'} />
          </Suspense>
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

      {/* Icon-Only Liquid Glass Navigation */}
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
