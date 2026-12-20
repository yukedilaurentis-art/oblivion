import React, { useState } from 'react';
import { useAudio, ACCENT_COLORS } from '../../context/AudioContext';
import { OblivionIcon } from '../common/OblivionIcon';
import {
  Palette,
  Volume2,
  Trash2,
  Check,
  Shield,
  Zap,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';

export const SettingsScreen: React.FC = () => {
  const { themeSettings, updateThemeSettings, currentAccent } = useAudio();
  const [cacheCleared, setCacheCleared] = useState(false);

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const sectionHeaderText = isLight ? 'text-slate-700' : 'text-zinc-200';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const inactiveBtn = isLight
    ? 'border-slate-900/10 bg-white/55 text-slate-600 hover:text-slate-900 hover:bg-white/80'
    : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/10';
  const activeModeBtn = isLight
    ? `${currentAccent.borderClass} bg-white text-slate-900 font-bold shadow-md`
    : `${currentAccent.borderClass} bg-white/15 text-white font-bold shadow-md`;

  const handleClearCache = () => {
    try {
      localStorage.removeItem('oblivion_history_v2');
      localStorage.removeItem('oblivion_recent_searches_v2');
      setCacheCleared(true);
      setTimeout(() => setCacheCleared(false), 3000);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-6 animate-fade-in select-none">
      {/* Title */}
      <div>
        <h1 className={`text-2xl font-black tracking-tight ${titleText}`}>Configurações</h1>
      </div>

      {/* SECTION 1: APARÊNCIA & TEMAS */}
      <div className="p-5 rounded-3xl glass-panel space-y-4">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Palette className={`w-4 h-4 ${currentAccent.textClass}`} />
          Aparência Visual & Tema
        </h2>

        {/* 3 Theme Modes: AMOLED, Escuro, Claro */}
        <div className="space-y-2">
          <label className={`text-xs font-semibold ${mutedText}`}>Tema do Aplicativo</label>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => updateThemeSettings({ mode: 'amoled' })}
              className={`p-3 rounded-2xl border text-left transition-all ${
                themeSettings.mode === 'amoled' ? activeModeBtn : inactiveBtn
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Moon className="w-3.5 h-3.5 shrink-0" />
                {themeSettings.mode === 'amoled' && <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />}
              </div>
              <p className="text-xs font-bold mt-2">AMOLED</p>
              <p className={`text-[10px] mt-0.5 ${mutedText}`}>Preto puro</p>
            </button>

            <button
              onClick={() => updateThemeSettings({ mode: 'dark' })}
              className={`p-3 rounded-2xl border text-left transition-all ${
                themeSettings.mode === 'dark' ? activeModeBtn : inactiveBtn
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {themeSettings.mode === 'dark' && <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />}
              </div>
              <p className="text-xs font-bold mt-2">Escuro</p>
              <p className={`text-[10px] mt-0.5 ${mutedText}`}>Azul profundo</p>
            </button>

            <button
              onClick={() => updateThemeSettings({ mode: 'light' })}
              className={`p-3 rounded-2xl border text-left transition-all ${
                themeSettings.mode === 'light' ? activeModeBtn : inactiveBtn
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Sun className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                {themeSettings.mode === 'light' && <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />}
              </div>
              <p className="text-xs font-bold mt-2">Claro</p>
              <p className={`text-[10px] mt-0.5 ${mutedText}`}>Vidro luminoso</p>
            </button>
          </div>
        </div>

        {/* Accent Color Picker */}
        <div className="space-y-2 pt-2">
          <label className={`text-xs font-semibold ${mutedText}`}>Cor de Destaque (Liquid Accent)</label>
          <div className="grid grid-cols-5 gap-2">
            {ACCENT_COLORS.map((color) => {
              const isSelected = themeSettings.accentColorId === color.id;
              return (
                <button
                  key={color.id}
                  onClick={() => updateThemeSettings({ accentColorId: color.id })}
                  className={`h-11 rounded-2xl ${color.bgClass} flex items-center justify-center transition-transform active:scale-90 ${
                    isSelected
                      ? isLight
                        ? 'ring-2 ring-slate-900 scale-105 shadow-lg'
                        : 'ring-2 ring-white scale-105 shadow-lg'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  title={color.name}
                >
                  {isSelected && <Check className="w-5 h-5 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Animation Speed Control */}
        <div className={`space-y-2 pt-3 border-t ${isLight ? 'border-slate-900/10' : 'border-white/10'}`}>
          <label className={`text-xs font-semibold flex items-center gap-1.5 ${mutedText}`}>
            <Zap className="w-3.5 h-3.5 text-amber-500" /> Velocidade de Animações
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'normal', label: 'Suave' },
              { id: 'snappy', label: 'Rápida' },
              { id: 'reduced', label: 'Reduzida' },
            ].map((anim) => (
              <button
                key={anim.id}
                onClick={() => updateThemeSettings({ animationSpeed: anim.id as any })}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                  themeSettings.animationSpeed === anim.id
                    ? `${currentAccent.bgClass} text-white border-transparent shadow-md`
                    : inactiveBtn
                }`}
              >
                {anim.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 2: ÁUDIO & REPRODUÇÃO */}
      <div className="p-5 rounded-3xl glass-panel space-y-4">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Volume2 className="w-4 h-4 text-cyan-500" />
          Qualidade & Áudio
        </h2>

        <div className="space-y-2">
          <label className={`text-xs font-semibold ${mutedText}`}>Qualidade da Transmissão de Áudio</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'standard', label: 'Padrão (160k)' },
              { id: 'high', label: 'Alta (256k)' },
              { id: 'lossless', label: 'Ultra (320k)' },
            ].map((q) => (
              <button
                key={q.id}
                onClick={() => updateThemeSettings({ audioQuality: q.id as any })}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                  themeSettings.audioQuality === q.id
                    ? `${currentAccent.bgClass} text-white border-transparent shadow-md`
                    : inactiveBtn
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 3: PRIVACIDADE */}
      <div className="p-5 rounded-3xl glass-panel space-y-4">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Shield className="w-4 h-4 text-emerald-500" />
          Privacidade
        </h2>

        <div className={`flex items-start gap-3 text-xs ${mutedText}`}>
          <Shield className={`w-4 h-4 shrink-0 mt-0.5 ${currentAccent.textClass}`} />
          <div>
            <p className={`font-bold ${titleText}`}>Privacidade em Primeiro Lugar</p>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              O Oblivion não coleta dados pessoais. Todo o seu histórico, playlists e preferências permanecem salvos localmente no seu dispositivo.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 4: ARMAZENAMENTO & CACHE */}
      <div className="p-5 rounded-3xl glass-panel space-y-4">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Trash2 className="w-4 h-4 text-rose-500" />
          Cache & Armazenamento
        </h2>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={`text-xs font-bold ${titleText}`}>Limpar Cache Temporário</p>
            <p className={`text-[11px] ${mutedText}`}>Apaga histórico de reproduções e buscas salvas</p>
          </div>

          <button
            onClick={handleClearCache}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-500 hover:bg-rose-500/25 text-xs font-bold transition-all shrink-0 whitespace-nowrap"
          >
            {cacheCleared ? 'Cache Limpo!' : 'Limpar'}
          </button>
        </div>
      </div>

      {/* SECTION 5: SOBRE O APLICATIVO */}
      <div className="p-6 rounded-3xl glass-panel text-center space-y-3">
        <OblivionIcon size={48} className="mx-auto" />
        <div>
          <h3 className={`text-base font-black font-syne uppercase tracking-wider ${titleText}`}>OBLIVION</h3>
          <p className={`text-xs ${mutedText}`}>Versão 2.0.0 Premium Audio & Video Engine</p>
        </div>
        <p className={`text-[11px] max-w-xs mx-auto ${mutedText}`}>
          Desenvolvido para oferecer uma experiência rápida, fluida e imersiva com reprodução em PiP e segundo plano.
        </p>
      </div>
    </div>
  );
};
