import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { ListMusic, X, Trash2, Play, Volume2, MoveUp, MoveDown } from 'lucide-react';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ isOpen, onClose }) => {
  const {
    queue,
    queueIndex,
    currentTrack,
    playTrack,
    removeFromQueue,
    reorderQueue,
    clearQueue,
    currentAccent,
  } = useAudio();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-lg h-[80vh] bg-zinc-950/95 border border-zinc-800/80 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl flex flex-col space-y-4 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <ListMusic className={`w-5 h-5 ${currentAccent.textClass}`} />
            <div>
              <h3 className="font-bold text-lg text-white">Playback Queue</h3>
              <p className="text-xs text-zinc-400">{queue.length} tracks in queue</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {queue.length > 1 && (
              <button
                onClick={clearQueue}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/30 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Queue Items List */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-2">
          {queue.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-500">
              <ListMusic className="w-12 h-12 mb-3 opacity-40" />
              <p className="font-medium text-sm">Queue is empty</p>
            </div>
          ) : (
            queue.map((track, idx) => {
              const isNowPlaying = currentTrack?.id === track.id && queueIndex === idx;

              return (
                <div
                  key={`${track.id}-${idx}`}
                  className={`group flex items-center justify-between p-3 rounded-2xl border transition-all ${
                    isNowPlaying
                      ? 'bg-zinc-900/90 border-zinc-700/80 shadow-md'
                      : 'bg-zinc-950/60 border-zinc-800/50 hover:bg-zinc-900/50'
                  }`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, queue)}
                  >
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0">
                      <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                      {isNowPlaying && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                          <Volume2 className={`w-5 h-5 ${currentAccent.textClass} animate-pulse`} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${isNowPlaying ? currentAccent.textClass : 'text-white'}`}>
                        {track.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
                    </div>
                  </div>

                  {/* Reorder and Delete Actions */}
                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    {idx > 0 && (
                      <button
                        onClick={() => reorderQueue(idx, idx - 1)}
                        title="Move Up"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < queue.length - 1 && (
                      <button
                        onClick={() => reorderQueue(idx, idx + 1)}
                        title="Move Down"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => removeFromQueue(idx)}
                      title="Remove from queue"
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
