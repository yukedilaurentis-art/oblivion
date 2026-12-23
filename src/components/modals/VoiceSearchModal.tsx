import React from 'react';
import { createPortal } from 'react-dom';
import { useAudio } from '../../context/AudioContext';
import { Mic, Square } from 'lucide-react';

interface VoiceSearchModalProps {
  isOpen: boolean;
  liveText: string;
  onStop: () => void;
}

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({
  isOpen,
  liveText,
  onStop,
}) => {
  const { themeSettings } = useAudio();

  if (!isOpen) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  return createPortal(
    <div
      onClick={onStop}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xl animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-64 aspect-square border rounded-3xl p-5 text-center shadow-2xl flex flex-col items-center justify-between backdrop-blur-2xl ${
          isLight
            ? 'bg-white/95 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/95 border-white/15 text-white'
        }`}
      >
        <div className="relative w-16 h-16 flex items-center justify-center mt-2">
          <div className="absolute inset-0 rounded-full bg-rose-500/25 animate-ping" />
          <div className="relative z-10 w-14 h-14 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg">
            <Mic className="w-6 h-6" />
          </div>
        </div>

        <div className="space-y-1 px-1">
          <p className={`text-sm font-bold ${titleText}`}>Ouvindo... pode falar</p>
          {liveText && (
            <p className={`text-xs line-clamp-2 ${mutedText}`}>{liveText}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onStop}
          className={`w-full py-2.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
            isLight
              ? 'bg-slate-900/5 border-slate-900/10 text-slate-800 hover:bg-slate-900/10'
              : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
          }`}
        >
          <Square className="w-3.5 h-3.5 fill-current text-rose-500" />
          Parar
        </button>
      </div>
    </div>,
    document.body
  );
};
