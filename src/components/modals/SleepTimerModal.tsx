import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Moon, X, Check, Clock } from 'lucide-react';

interface SleepTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({ isOpen, onClose }) => {
  const { sleepTimerMinutes, setSleepTimer, currentAccent, themeSettings } = useAudio();
  const [customInput, setCustomInput] = useState<string>('');
  const [showCustom, setShowCustom] = useState<boolean>(false);

  if (!isOpen) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  const presets = [15, 30, 45, 60, 90, 120];

  const handleSelectPreset = (mins: number) => {
    setSleepTimer(mins);
    onClose();
  };

  const handleCancelTimer = () => {
    setSleepTimer(null);
    onClose();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(customInput, 10);
    if (!isNaN(val) && val > 0) {
      setSleepTimer(val);
      setCustomInput('');
      setShowCustom(false);
      onClose();
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xl animate-fade-in"
    >
      <div
        className={`w-full max-w-md border rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up backdrop-blur-2xl ${
          isLight
            ? 'bg-white/90 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/90 border-white/15 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center justify-between border-b pb-3 ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Moon className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className={`font-semibold text-lg ${titleText}`}>Timer para Dormir</h3>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5' : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sleepTimerMinutes !== null && (
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-violet-500/15 border border-violet-500/30">
            <div className={`flex items-center gap-2 text-sm font-medium ${currentAccent.textClass}`}>
              <Clock className="w-4 h-4" />
              Timer ativo: {sleepTimerMinutes} min
            </div>
            <button
              onClick={handleCancelTimer}
              className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-rose-500/20 text-rose-500 hover:bg-rose-500/30 transition-colors"
            >
              Desativar
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {presets.map((mins) => {
            const isSelected = sleepTimerMinutes === mins;
            return (
              <button
                key={mins}
                onClick={() => handleSelectPreset(mins)}
                className={`py-3.5 px-4 rounded-2xl font-medium text-sm border flex items-center justify-between transition-all ${
                  isSelected
                    ? `${currentAccent.bgClass} text-white border-transparent shadow-lg ${currentAccent.glowClass}`
                    : isLight
                    ? 'bg-white/70 hover:bg-white border-slate-900/10 text-slate-800'
                    : 'bg-white/[0.06] hover:bg-white/10 border-white/10 text-zinc-200'
                }`}
              >
                <span>{mins} min</span>
                {isSelected && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>

        {showCustom ? (
          <form onSubmit={handleCustomSubmit} className="space-y-3 pt-2">
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                max="300"
                placeholder="Minutos (ex: 25)..."
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                autoFocus
                className={`flex-1 px-4 py-3 rounded-2xl border text-base focus:outline-none focus:ring-2 focus:ring-violet-500 ${
                  isLight
                    ? 'bg-white border-slate-900/15 text-slate-900 placeholder-slate-400'
                    : 'bg-white/5 border-white/15 text-white placeholder-zinc-500'
                }`}
              />
              <button
                type="submit"
                disabled={!customInput}
                className={`px-5 py-3 rounded-2xl font-medium text-sm text-white ${currentAccent.bgClass} disabled:opacity-50`}
              >
                Definir
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowCustom(true)}
            className={`w-full py-3 rounded-2xl border text-sm font-medium transition-colors ${
              isLight
                ? 'border-slate-900/10 bg-slate-900/5 text-slate-700 hover:bg-slate-900/10'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            Duração personalizada...
          </button>
        )}
      </div>
    </div>
  );
};
