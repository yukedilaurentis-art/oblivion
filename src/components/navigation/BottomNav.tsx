import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { Home, Search, Library, Settings } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, currentAccent } = useAudio();

  const navItems = [
    { id: 'home', label: 'Início', icon: Home },
    { id: 'search', label: 'Pesquisar', icon: Search },
    { id: 'library', label: 'Biblioteca', icon: Library },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ] as const;

  const handleNavClick = (id: 'home' | 'search' | 'library' | 'settings') => {
    if (id === 'home' && activeTab === 'home') {
      window.dispatchEvent(new CustomEvent('oblivion-refresh-home'));
    } else {
      setActiveTab(id);
    }
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-black/85 border-t border-white/10 backdrop-blur-2xl px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] select-none">
      <div className="max-w-md mx-auto flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-3 rounded-2xl transition-all duration-200 relative ${
                isActive ? `${currentAccent.textClass} scale-105 font-bold` : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight mt-1">{item.label}</span>

              {/* Active Glow Pill */}
              {isActive && (
                <span
                  className={`absolute -top-2 w-8 h-1 rounded-full ${currentAccent.bgClass} shadow-md shadow-violet-500/50`}
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
