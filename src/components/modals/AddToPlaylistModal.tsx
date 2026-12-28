import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track } from '../../types/player';
import { Plus, Check, X, ListMusic } from 'lucide-react';
import { SmartThumbnail } from '../common/SmartThumbnail';

interface AddToPlaylistModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({ track, isOpen, onClose }) => {
  const { playlists, addTrackToPlaylist, createPlaylist, currentAccent, themeSettings } = useAudio();
  const [showCreateNew, setShowCreateNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [addedIds, setAddedIds] = useState<string[]>([]);

  if (!isOpen || !track) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  const handleTogglePlaylist = (playlistId: string) => {
    addTrackToPlaylist(playlistId, track);
    setAddedIds((prev) => [...prev, playlistId]);

    setTimeout(() => {
      onClose();
    }, 500);
  };

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const newPl = createPlaylist(newTitle.trim());
    addTrackToPlaylist(newPl.id, track);
    setAddedIds((prev) => [...prev, newPl.id]);
    setNewTitle('');
    setShowCreateNew(false);

    setTimeout(() => {
      onClose();
    }, 500);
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
            <ListMusic className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className={`font-semibold text-lg ${titleText}`}>Adicionar à Playlist</h3>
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

        {/* Selected Track Preview (16:9 thumbnail) */}
        <div
          className={`flex items-center gap-3 p-3 rounded-2xl border ${
            isLight ? 'bg-slate-900/5 border-slate-900/10' : 'bg-white/5 border-white/10'
          }`}
        >
          <SmartThumbnail
            src={track.thumbnail}
            highResSrc={track.highResThumbnail}
            videoId={track.id}
            alt={track.title}
            fallbackLabel={track.artist}
            size="small"
            priority
            containerClassName="w-20 aspect-video rounded-xl shadow-sm shrink-0"
            className="w-full h-full object-cover"
            loading="eager"
          />
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-medium truncate ${titleText}`}>{track.title}</p>
            <p className={`text-xs truncate ${mutedText}`}>{track.artist}</p>
          </div>
        </div>

        {/* Playlists List */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1 no-scrollbar">
          {playlists.map((pl) => {
            const isAlreadyAdded = pl.tracks.some((t) => t.id === track.id) || addedIds.includes(pl.id);

            return (
              <button
                key={pl.id}
                onClick={() => handleTogglePlaylist(pl.id)}
                disabled={isAlreadyAdded}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left ${
                  isAlreadyAdded
                    ? isLight
                      ? 'bg-slate-900/5 border-slate-900/10 text-slate-400 cursor-default'
                      : 'bg-white/[0.03] border-white/10 text-zinc-400 cursor-default'
                    : isLight
                    ? 'bg-white/70 hover:bg-white border-slate-900/10 text-slate-900'
                    : 'bg-white/[0.06] hover:bg-white/10 border-white/10 text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${pl.coverGradient} flex items-center justify-center text-white shrink-0 border border-white/15 overflow-hidden`}
                  >
                    {pl.coverImage ? (
                      <img src={pl.coverImage} alt={pl.title} className="w-full h-full object-cover" />
                    ) : (
                      <ListMusic className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{pl.title}</p>
                    <p className={`text-xs ${mutedText}`}>{pl.tracks.length} faixas</p>
                  </div>
                </div>
                {isAlreadyAdded ? (
                  <span className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${currentAccent.bgClass} text-white`}>
                    <Check className="w-3.5 h-3.5" />
                    Adicionado
                  </span>
                ) : (
                  <Plus className={`w-5 h-5 ${mutedText}`} />
                )}
              </button>
            );
          })}
        </div>

        {/* Create New Playlist option */}
        {showCreateNew ? (
          <form onSubmit={handleCreateAndAdd} className="pt-2 space-y-3">
            <input
              type="text"
              placeholder="Nome da nova playlist..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              autoFocus
              className={`w-full px-4 py-3 rounded-2xl border text-base focus:outline-none focus:ring-2 focus:ring-violet-500 ${
                isLight
                  ? 'bg-white border-slate-900/15 text-slate-900 placeholder-slate-400'
                  : 'bg-white/5 border-white/15 text-white placeholder-zinc-500'
              }`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreateNew(false)}
                className={`flex-1 py-2.5 rounded-xl border text-sm font-medium ${
                  isLight ? 'bg-slate-900/5 border-slate-900/10 text-slate-700' : 'bg-white/10 border-white/10 text-zinc-300'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium text-white ${currentAccent.bgClass} disabled:opacity-50`}
              >
                Criar e Adicionar
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowCreateNew(true)}
            className={`w-full py-3 rounded-2xl border border-dashed flex items-center justify-center gap-2 text-sm font-medium transition-colors ${
              isLight
                ? 'border-slate-900/20 text-slate-700 hover:bg-slate-900/5'
                : 'border-white/20 text-zinc-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Plus className="w-4 h-4" />
            Criar Nova Playlist
          </button>
        )}
      </div>
    </div>
  );
};
