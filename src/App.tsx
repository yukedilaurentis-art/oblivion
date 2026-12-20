import React from 'react';
import { AudioProvider, useAudio } from './context/AudioContext';
import { HiddenYouTubeEngine } from './components/player/HiddenYouTubeEngine';
import { MiniPlayer } from './components/player/MiniPlayer';
import { FullPlayerModal } from './components/player/FullPlayerModal';
import { BottomNav } from './components/navigation/BottomNav';
import { HomeScreen } from './components/home/HomeScreen';
import { SearchScreen } from './components/search/SearchScreen';
import { LibraryScreen } from './components/library/LibraryScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';

const MainContent: React.FC = () => {
  const { activeTab, themeSettings, currentAccent } = useAudio();
  const isLight = themeSettings.mode === 'light';

  return (
    <main
      className={`relative min-h-screen font-sans antialiased selection:bg-violet-500 selection:text-white pb-20 transition-colors duration-200 ${
        isLight ? 'text-slate-900' : 'text-white'
      }`}
    >
      {/* Subtle fast ambient glow backdrop so translucent blur shines cleanly */}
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

      {/* Background / Repositionable YouTube Playback Engine */}
      <HiddenYouTubeEngine />

      {/* Screen Views */}
      {activeTab === 'home' && <HomeScreen />}
      {activeTab === 'search' && <SearchScreen />}
      {activeTab === 'library' && <LibraryScreen />}
      {activeTab === 'settings' && <SettingsScreen />}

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
