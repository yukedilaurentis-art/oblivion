import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { ListMusic, X, Trash2, Volume2, MoveUp, MoveDown } from 'lucide-react';
import { SmartThumbnail } from '../common/SmartThumbnail';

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
    themeSettings,
  } = useAudio();

  if (!isOpen) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xl animate-fade-in"
    >
      <div
        className={`w-full max-w-lg h-[80vh] border rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl flex flex-col space-y-4 animate-slide-up backdrop-blur-2xl ${
          isLight
            ? 'bg-white/90 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/90 border-white/15 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className={`flex items-center justify-between border-b pb-4 ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ListMusic className={`w-5 h-5 ${currentAccent.textClass}`} />
            <div>
              <h3 className={`font-bold text-lg ${titleText}`}>Fila de Reprodução</h3>
              <p className={`text-xs ${mutedText}`}>{queue.length} itens na fila</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {queue.length > 1 && (
              <button
                onClick={clearQueue}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors ${
                  isLight ? 'bg-white border-slate-900/10' : 'bg-white/5 border-white/10'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}
            <button
              onClick={onClose}
              className={`p-2 rounded-full transition-colors ${
                isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5' : 'text-zinc-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Queue Items List */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-2 no-scrollbar">
          {queue.length === 0 ? (
            <div className={`h-full flex flex-col items-center justify-center text-center p-6 ${mutedText}`}>
              <ListMusic className="w-12 h-12 mb-3 opacity-40" />
              <p className="font-medium text-sm">A fila está vazia</p>
            </div>
          ) : (
            queue.map((track, idx) => {
              const isNowPlaying = currentTrack?.id === track.id && queueIndex === idx;

              return (
                <div
                  key={`${track.id}-${idx}`}
                  className={`group flex items-center justify-between gap-2 p-3 rounded-2xl border transition-all ${
                    isNowPlaying
                      ? isLight
                        ? 'bg-slate-900/5 border-slate-900/15 shadow-sm'
                        : 'bg-white/10 border-white/20 shadow-md'
                      : isLight
                      ? 'bg-white/60 border-slate-900/10 hover:bg-white'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, queue)}
                  >
                    <div className="relative w-20 aspect-video rounded-xl overflow-hidden shrink-0">
                      <SmartThumbnail
                        src={track.thumbnail}
                        highResSrc={track.highResThumbnail}
                        videoId={track.id}
                        alt={track.title}
                        fallbackLabel={track.artist}
                        size="small"
                        containerClassName="w-full h-full"
                        className="w-full h-full object-cover"
                      />
                      {isNowPlaying && (
                        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                          <Volume2 className={`w-5 h-5 ${currentAccent.textClass} animate-pulse`} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${isNowPlaying ? currentAccent.textClass : titleText}`}>
                        {track.title}
                      </p>
                      <p className={`text-xs truncate ${mutedText}`}>{track.artist}</p>
                    </div>
                  </div>

                  {/* Reorder and Delete Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {idx > 0 && (
                      <button
                        onClick={() => reorderQueue(idx, idx - 1)}
                        title="Mover para cima"
                        className={`p-1.5 rounded-lg transition-colors ${mutedText} ${
                          isLight ? 'hover:text-slate-900 hover:bg-slate-900/5' : 'hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < queue.length - 1 && (
                      <button
                        onClick={() => reorderQueue(idx, idx + 1)}
                        title="Mover para baixo"
                        className={`p-1.5 rounded-lg transition-colors ${mutedText} ${
                          isLight ? 'hover:text-slate-900 hover:bg-slate-900/5' : 'hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => removeFromQueue(idx)}
                      title="Remover da fila"
                      className={`p-1.5 rounded-lg hover:text-rose-500 transition-colors ${mutedText} ${
                        isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/10'
                      }`}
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
