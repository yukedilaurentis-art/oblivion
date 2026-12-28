import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { Home, Search, Library, Settings } from 'lucide-react';

type TabId = 'home' | 'search' | 'library' | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'search', label: 'Pesquisar', icon: Search },
  { id: 'library', label: 'Biblioteca', icon: Library },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, setIsProfileScreenOpen } = useAudio();

  const handleNavClick = (id: TabId) => {
    setIsProfileScreenOpen(false);
    if (id === 'home' && activeTab === 'home') {
      window.dispatchEvent(new CustomEvent('oblivion-refresh-home'));
    } else {
      setActiveTab(id);
    }
  };

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((i) => i.id === activeTab)
  );

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-0 right-0 z-[45] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] flex items-center justify-center pointer-events-none select-none">
      <nav
        aria-label="Navegação principal"
        className="pointer-events-auto liquid-glass rounded-full p-1.5 relative grid grid-cols-4 items-center w-full max-w-[360px]"
      >
        {/* Sliding Fluid Indicator Pill */}
        <div
          aria-hidden="true"
          className="liquid-glass-pill absolute top-1.5 bottom-1.5 left-1.5 rounded-full pointer-events-none"
          style={{
            width: 'calc((100% - 12px) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`relative z-10 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 ${
                active
                  ? 'text-accent dark:text-white font-semibold'
                  : 'text-slate-600/90 dark:text-slate-300/80 font-medium'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 1.9} />
              <span className="text-[10px] leading-none whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

