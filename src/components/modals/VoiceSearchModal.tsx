import React, { useState, useEffect } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Mic, X, Sparkles } from 'lucide-react';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({ isOpen, onClose }) => {
  const { setSearchQuery, addRecentSearch, setActiveTab, currentAccent, themeSettings } = useAudio();
  const [transcript, setTranscript] = useState('');

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  const samplePrompts = [
    'David Herick',
    'Lofi Girl relax beats',
    'Chopin piano noturno',
    'Violão acústico instrumental',
  ];

  useEffect(() => {
    if (isOpen) {
      setTranscript('Ouvindo música ou nome do canal...');

      const timer = setTimeout(() => {
        const randomPrompt = samplePrompts[Math.floor(Math.random() * samplePrompts.length)];
        setTranscript(`"${randomPrompt}"`);
      }, 1500);

      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectQuery = (text: string) => {
    const cleaned = text.replace(/"/g, '');
    setSearchQuery(cleaned);
    addRecentSearch(cleaned);
    setActiveTab('search');
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xl animate-fade-in"
    >
      <div
        className={`w-full max-w-sm border rounded-3xl p-6 text-center shadow-2xl space-y-6 animate-scale-up backdrop-blur-2xl ${
          isLight
            ? 'bg-white/90 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/90 border-white/15 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5' : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Animated Mic Pulse */}
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          <div className={`absolute inset-0 rounded-full ${currentAccent.bgClass} opacity-20 animate-ping`} />
          <div className={`absolute inset-2 rounded-full ${currentAccent.bgClass} opacity-40 animate-pulse`} />
          <div
            className={`relative z-10 w-16 h-16 rounded-full ${currentAccent.bgClass} text-white flex items-center justify-center shadow-xl ${currentAccent.glowClass}`}
          >
            <Mic className="w-8 h-8 animate-bounce" />
          </div>
        </div>

        <div>
          <h3 className={`font-bold text-xl ${titleText}`}>Pesquisa por Voz</h3>
          <p className={`text-sm mt-2 font-medium italic min-h-[40px] flex items-center justify-center ${mutedText}`}>
            {transcript}
          </p>
        </div>

        {/* Preset Voice Prompt Chips */}
        <div className="space-y-2 pt-2">
          <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
            Sugestões rápidas:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {samplePrompts.map((p) => (
              <button
                key={p}
                onClick={() => handleSelectQuery(p)}
                className={`px-3 py-1.5 rounded-full border text-xs transition-colors flex items-center gap-1.5 ${
                  isLight
                    ? 'bg-slate-900/5 border-slate-900/10 text-slate-700 hover:bg-slate-900/10'
                    : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-3 h-3 text-amber-400" />
                {p}
              </button>
            ))}
          </div>
        </div>

        {transcript.startsWith('"') && (
          <button
            onClick={() => handleSelectQuery(transcript)}
            className={`w-full py-3.5 rounded-2xl font-bold text-sm text-white ${currentAccent.bgClass} shadow-lg transition-transform active:scale-95`}
          >
            Pesquisar Termo
          </button>
        )}
      </div>
    </div>
  );
};
