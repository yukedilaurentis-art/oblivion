import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Moon, X, Check, Clock } from 'lucide-react';

interface SleepTimerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({ isOpen, onClose }) => {
  const { sleepTimerMinutes, setSleepTimer, currentAccent } = useAudio();
  const [customInput, setCustomInput] = useState<string>('');
  const [showCustom, setShowCustom] = useState<boolean>(false);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-md bg-zinc-950/90 border border-zinc-800/80 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Moon className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className="font-semibold text-lg text-white">Sleep Timer</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sleepTimerMinutes !== null && (
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-violet-950/40 border border-violet-800/50">
            <div className="flex items-center gap-2 text-violet-300 text-sm font-medium">
              <Clock className="w-4 h-4" />
              Active Timer: {sleepTimerMinutes} minutes
            </div>
            <button
              onClick={handleCancelTimer}
              className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 transition-colors"
            >
              Turn Off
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
                    : 'bg-zinc-900/80 hover:bg-zinc-800/80 border-zinc-800/70 text-zinc-200'
                }`}
              >
                <span>{mins} mins</span>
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
                placeholder="Enter minutes (e.g. 25)..."
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                autoFocus
                className="flex-1 px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="submit"
                disabled={!customInput}
                className={`px-5 py-3 rounded-2xl font-medium text-sm text-white ${currentAccent.bgClass} disabled:opacity-50`}
              >
                Set
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowCustom(true)}
            className="w-full py-3 rounded-2xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900/60 text-zinc-300 hover:text-white text-sm font-medium transition-colors"
          >
            Custom Duration...
          </button>
        )}
      </div>
    </div>
  );
};
