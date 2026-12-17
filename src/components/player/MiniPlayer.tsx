import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { Play, Pause, SkipForward, ChevronUp } from 'lucide-react';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    nextTrack,
    setIsFullPlayerOpen,
    currentAccent,
  } = useAudio();

  if (!currentTrack) return null;

  return (
    <div
      onClick={() => setIsFullPlayerOpen(true)}
      className="fixed bottom-[calc(70px+env(safe-area-inset-bottom))] left-3 right-3 z-40 cursor-pointer group animate-fade-in"
    >
      <div className="relative overflow-hidden rounded-2xl bg-black/80 border border-white/10 backdrop-blur-2xl p-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.8)] transition-all duration-300 hover:border-white/20 active:scale-[0.99]">
        {/* Glowing Top Accent Line */}
        <div className={`absolute top-0 left-0 right-0 h-[2px] ${currentAccent.bgClass} opacity-80`} />

        <div className="flex items-center justify-between gap-3">
          {/* Artwork */}
          <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 shadow-md border border-white/10">
            <img
              src={currentTrack.thumbnail}
              alt={currentTrack.title}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Track Metadata */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate group-hover:text-zinc-100">
              {currentTrack.title}
            </p>
            <p className="text-xs text-zinc-400 truncate flex items-center gap-1.5 mt-0.5">
              <span>{currentTrack.artist}</span>
              <span className="w-1 h-1 rounded-full bg-zinc-600" />
              <span className="text-[10px] text-zinc-500 font-medium">Oblivion Engine</span>
            </p>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={togglePlayPause}
              className={`p-2.5 rounded-xl text-white ${currentAccent.bgClass} shadow-md transition-transform active:scale-90`}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button
              onClick={nextTrack}
              className="p-2.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsFullPlayerOpen(true)}
              className="p-2 rounded-xl text-zinc-500 hover:text-zinc-300 transition-colors hidden sm:block"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
