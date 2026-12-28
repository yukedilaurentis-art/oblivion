import React, { startTransition } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Home, Search, Library, Settings } from 'lucide-react';

type TabId = 'home' | 'search' | 'library' | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'search', label: 'Pesquisar', icon: Search },
  { id: 'library', label: 'Biblioteca', icon: Library },
  { id: 'settings', label: 'Ajustes', icon: Settings },
];

const BottomNavInner: React.FC = () => {
  const { activeTab, setActiveTab, setIsProfileScreenOpen } = useAudio();

  const handleNavClick = (id: TabId) => {
    setIsProfileScreenOpen(false);
    if (id === 'home' && activeTab === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.dispatchEvent(new CustomEvent('oblivion-home-scroll-top'));
    } else {
      startTransition(() => {
        setActiveTab(id);
      });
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
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`relative z-10 h-12 min-h-[48px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 ${
                active
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-600/85 dark:text-neutral-300/70 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.35 : 1.85} />
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export const BottomNav = React.memo(BottomNavInner);
