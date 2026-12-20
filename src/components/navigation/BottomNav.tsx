import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { Home, Search, Library, Settings } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, currentAccent, themeSettings } = useAudio();
  const isLight = themeSettings.mode === 'light';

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
    <nav
      className={`fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-4 right-4 max-w-md mx-auto z-30 rounded-[28px] border backdrop-blur-2xl px-2 py-1.5 select-none transition-colors ${
        isLight
          ? 'bg-white/75 border-slate-900/10 shadow-[0_12px_32px_rgba(15,23,42,0.12)]'
          : 'bg-zinc-900/65 border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.55)]'
      }`}
    >
      <div className="flex items-center justify-around gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`min-h-[44px] flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-[22px] transition-all duration-150 ${
                isActive
                  ? `${currentAccent.textClass} font-bold ${
                      isLight ? 'bg-slate-900/[0.06]' : 'bg-white/[0.11]'
                    }`
                  : isLight
                  ? 'text-slate-500 hover:text-slate-900'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight mt-0.5 whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
