import React, { useState } from 'react';
import { useAudio, ACCENT_COLORS } from '../../context/AudioContext';
import { OblivionIcon } from '../common/OblivionIcon';
import {
  Moon,
  Palette,
  Volume2,
  Trash2,
  Check,
  Shield,
  Zap,
  Sparkles,
  Globe,
  Radio,
  Sliders,
  Info,
} from 'lucide-react';

export const SettingsScreen: React.FC = () => {
  const { themeSettings, updateThemeSettings, currentAccent } = useAudio();
  const [cacheCleared, setCacheCleared] = useState(false);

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
        <h1 className="text-2xl font-black text-white tracking-tight">Configurações</h1>
        <p className="text-xs text-zinc-400 mt-1">Personalize o tema, reprodução, desempenho e privacidade do Oblivion.</p>
      </div>

      {/* SECTION 1: APARÊNCIA & TEMAS */}
      <div className="p-5 rounded-3xl bg-black/60 border border-white/10 space-y-4 backdrop-blur-2xl">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <Palette className="w-4 h-4 text-violet-400" />
          Aparência Visual & Tema
        </h2>

        {/* Dark Mode vs AMOLED */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-400">Modo de Fundo Escuro</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => updateThemeSettings({ mode: 'amoled' })}
              className={`p-3 rounded-2xl border text-left transition-all ${
                themeSettings.mode === 'amoled'
                  ? `${currentAccent.borderClass} bg-white/10 text-white font-bold`
                  : 'border-white/10 bg-black/40 text-zinc-400 hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs">Preto AMOLED (Padrão)</span>
                {themeSettings.mode === 'amoled' && <Check className="w-4 h-4 text-violet-400" />}
              </div>
              <p className="text-[10px] text-zinc-500 mt-1">Preto puro (#000000)</p>
            </button>

            <button
              onClick={() => updateThemeSettings({ mode: 'dark' })}
              className={`p-3 rounded-2xl border text-left transition-all ${
                themeSettings.mode === 'dark'
                  ? `${currentAccent.borderClass} bg-white/10 text-white font-bold`
                  : 'border-white/10 bg-black/40 text-zinc-400 hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs">Escuro Premium</span>
                {themeSettings.mode === 'dark' && <Check className="w-4 h-4 text-violet-400" />}
              </div>
              <p className="text-[10px] text-zinc-500 mt-1">Tom azulado profundo (#0D0F17)</p>
            </button>
          </div>
        </div>

        {/* Accent Color Picker */}
        <div className="space-y-2 pt-2">
          <label className="text-xs font-semibold text-zinc-400">Cor de Destaque (Liquid Accent)</label>
          <div className="grid grid-cols-5 gap-2">
            {ACCENT_COLORS.map((color) => {
              const isSelected = themeSettings.accentColorId === color.id;
              return (
                <button
                  key={color.id}
                  onClick={() => updateThemeSettings({ accentColorId: color.id })}
                  className={`h-11 rounded-2xl ${color.bgClass} flex items-center justify-center transition-transform active:scale-90 ${
                    isSelected ? 'ring-2 ring-white scale-105 shadow-lg' : 'opacity-70 hover:opacity-100'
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
        <div className="space-y-2 pt-2 border-t border-white/5">
          <label className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" /> Velocidade de Animações
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'normal', label: 'Suave (Padrão)' },
              { id: 'snappy', label: 'Rápida' },
              { id: 'reduced', label: 'Reduzida' },
            ].map((anim) => (
              <button
                key={anim.id}
                onClick={() => updateThemeSettings({ animationSpeed: anim.id as any })}
                className={`py-2 px-2 rounded-xl text-xs font-bold border ${
                  themeSettings.animationSpeed === anim.id
                    ? `${currentAccent.bgClass} text-white border-transparent`
                    : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {anim.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 2: AUDIO & REPRODUÇÃO */}
      <div className="p-5 rounded-3xl bg-black/60 border border-white/10 space-y-4 backdrop-blur-2xl">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-cyan-400" />
          Qualidade & Áudio
        </h2>

        {/* Audio Quality */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-zinc-400">Qualidade da Transmissão de Áudio</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'standard', label: 'Padrão (160kbps)' },
              { id: 'high', label: 'Alta (256kbps)' },
              { id: 'lossless', label: 'Ultra (320kbps)' },
            ].map((q) => (
              <button
                key={q.id}
                onClick={() => updateThemeSettings({ audioQuality: q.id as any })}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold border ${
                  themeSettings.audioQuality === q.id
                    ? `${currentAccent.bgClass} text-white border-transparent`
                    : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 3: IDIOMA & PRIVACIDADE */}
      <div className="p-5 rounded-3xl bg-black/60 border border-white/10 space-y-4 backdrop-blur-2xl">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <Globe className="w-4 h-4 text-emerald-400" />
          Idioma & Privacidade
        </h2>

        {/* Language Selector */}
        <div className="flex items-center justify-between pt-1">
          <div>
            <p className="text-xs font-bold text-white">Idioma do Aplicativo</p>
            <p className="text-[11px] text-zinc-500">Interface e recomendações</p>
          </div>
          <div className="flex bg-black p-1 rounded-xl border border-white/10">
            <button
              onClick={() => updateThemeSettings({ language: 'pt' })}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                (themeSettings.language || 'pt') === 'pt' ? `${currentAccent.bgClass} text-white` : 'text-zinc-400'
              }`}
            >
              Português
            </button>
            <button
              onClick={() => updateThemeSettings({ language: 'en' })}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                themeSettings.language === 'en' ? `${currentAccent.bgClass} text-white` : 'text-zinc-400'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Privacy Note */}
        <div className="flex items-start gap-3 pt-3 border-t border-white/5 text-xs text-zinc-400">
          <Shield className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-zinc-300">Privacidade em Primeiro Lugar</p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              O Oblivion não coleta dados pessoais. Todo o seu histórico e preferências permanecem salvos localmente no seu dispositivo.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 4: ARMAZENAMENTO & CACHE */}
      <div className="p-5 rounded-3xl bg-black/60 border border-white/10 space-y-4 backdrop-blur-2xl">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-rose-400" />
          Cache & Armazenamento
        </h2>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-white">Limpar Cache Temporário</p>
            <p className="text-[11px] text-zinc-500">Apaga histórico de pesquisas e buscas salvas</p>
          </div>

          <button
            onClick={handleClearCache}
            className="px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 text-xs font-bold transition-all"
          >
            {cacheCleared ? 'Cache Limpo!' : 'Limpar'}
          </button>
        </div>
      </div>

      {/* SECTION 5: SOBRE O APLICATIVO */}
      <div className="p-6 rounded-3xl bg-black/60 border border-white/10 text-center space-y-3 backdrop-blur-2xl">
        <OblivionIcon size={48} className="mx-auto" />
        <div>
          <h3 className="text-base font-black text-white font-syne uppercase tracking-wider">OBLIVION</h3>
          <p className="text-xs text-zinc-400">Versão 2.0.0 Premium Audio Engine</p>
        </div>
        <p className="text-[11px] text-zinc-500 max-w-xs mx-auto">
          Desenvolvido para oferecer a melhor experiência minimalista e imersiva de áudio a partir de vídeos online.
        </p>
      </div>
    </div>
  );
};
