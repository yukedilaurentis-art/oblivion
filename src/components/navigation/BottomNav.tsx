import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { Home, Search, Library, Settings } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, setIsProfileScreenOpen, currentAccent, themeSettings } = useAudio();
  const isLight = themeSettings.mode === 'light';

  const navItems = [
    { id: 'home', label: 'Início', icon: Home },
    { id: 'search', label: 'Pesquisar', icon: Search },
    { id: 'library', label: 'Biblioteca', icon: Library },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ] as const;

  const handleNavClick = (id: 'home' | 'search' | 'library' | 'settings') => {
    setIsProfileScreenOpen(false);
    if (id === 'home' && activeTab === 'home') {
      window.dispatchEvent(new CustomEvent('oblivion-refresh-home'));
    } else {
      setActiveTab(id);
    }
  };

  const activeIndex = Math.max(
    0,
    navItems.findIndex((item) => item.id === activeTab)
  );

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-[calc(0.9rem+env(safe-area-inset-bottom,0px))] left-4 right-4 max-w-md mx-auto z-[45] select-none"
    >
      <div
        className={`relative p-1.5 rounded-[28px] border backdrop-blur-2xl transition-colors duration-200 ${
          isLight
            ? 'bg-white/70 border-slate-900/10 shadow-[0_12px_36px_rgba(15,23,42,0.14)]'
            : 'bg-zinc-950/65 border-white/15 shadow-[0_18px_44px_rgba(0,0,0,0.65)]'
        }`}
      >
        <div className="relative grid grid-cols-4">
          {/* Smooth GPU-only sliding Liquid Glass pill matching exact existing active style */}
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="pointer-events-none absolute top-0 bottom-0 left-0 w-1/4 p-0.5 will-change-transform"
          >
            <div
              className={`w-full h-full rounded-[22px] ${
                isLight ? 'bg-slate-900/[0.08]' : 'bg-white/[0.12]'
              }`}
            />
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative z-10 flex flex-col items-center justify-center min-h-[52px] rounded-[22px] px-1 py-1.5 transition-transform duration-150 active:scale-95 ${
                  isActive ? 'bg-transparent' : 'bg-transparent hover:bg-white/[0.05]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 transition-transform duration-150 ${
                    isActive
                      ? `scale-105 ${currentAccent.textClass}`
                      : isLight
                      ? 'text-slate-500'
                      : 'text-zinc-400'
                  }`}
                />
                <span
                  className={`text-[10px] leading-tight mt-1 whitespace-nowrap tracking-tight transition-colors ${
                    isActive
                      ? `font-bold ${currentAccent.textClass}`
                      : isLight
                      ? 'font-medium text-slate-600'
                      : 'font-medium text-zinc-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
