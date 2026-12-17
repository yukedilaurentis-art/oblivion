import React, { useState, useEffect } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Mic, X, Sparkles, Volume2 } from 'lucide-react';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({ isOpen, onClose }) => {
  const { setSearchQuery, addRecentSearch, setActiveTab, currentAccent } = useAudio();
  const [isListening, setIsListening] = useState(true);
  const [transcript, setTranscript] = useState('');

  const samplePrompts = [
    'Lofi Girl relax study beats',
    'Chopin piano nocturnes',
    'Synthwave cyber 80s',
    'Acoustic guitar instrumental',
  ];

  useEffect(() => {
    if (isOpen) {
      setIsListening(true);
      setTranscript('Listening for music or artist name...');

      // Simulated voice recognition delay
      const timer = setTimeout(() => {
        const randomPrompt = samplePrompts[Math.floor(Math.random() * samplePrompts.length)];
        setTranscript(`"${randomPrompt}"`);
      }, 1800);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in">
      <div
        className="w-full max-w-sm bg-zinc-950/90 border border-zinc-800/90 rounded-3xl p-6 text-center shadow-2xl space-y-6 animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/60"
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
          <h3 className="font-bold text-xl text-white">Voice Search</h3>
          <p className="text-sm text-zinc-400 mt-2 font-medium italic min-h-[40px] flex items-center justify-center">
            {transcript}
          </p>
        </div>

        {/* Preset Voice Prompt Chips */}
        <div className="space-y-2 pt-2">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Try saying or tap:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {samplePrompts.map((p) => (
              <button
                key={p}
                onClick={() => handleSelectQuery(p)}
                className="px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs text-zinc-300 hover:text-white transition-colors flex items-center gap-1.5"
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
            Search Voice Query
          </button>
        )}
      </div>
    </div>
  );
};
