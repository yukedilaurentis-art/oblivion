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
  const { activeTab } = useAudio();

  return (
    <main className="min-h-screen bg-transparent text-white font-sans antialiased selection:bg-violet-500 selection:text-white pb-20">
      {/* Background YouTube Audio Engine (Hidden/Offscreen) */}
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
