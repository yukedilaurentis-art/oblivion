import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track } from '../../types/player';
import { Plus, Check, X, ListMusic } from 'lucide-react';

interface AddToPlaylistModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({ track, isOpen, onClose }) => {
  const { playlists, addTrackToPlaylist, createPlaylist, currentAccent } = useAudio();
  const [showCreateNew, setShowCreateNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [addedIds, setAddedIds] = useState<string[]>([]);

  if (!isOpen || !track) return null;

  const handleTogglePlaylist = (playlistId: string) => {
    addTrackToPlaylist(playlistId, track);
    setAddedIds((prev) => [...prev, playlistId]);

    // Auto close after brief feedback
    setTimeout(() => {
      onClose();
    }, 600);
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
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-md bg-zinc-950/90 border border-zinc-800/80 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
          <div className="flex items-center gap-2.5">
            <ListMusic className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className="font-semibold text-lg text-white">Add to Playlist</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected Track Preview */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-900/60 border border-zinc-800/50">
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-12 h-12 rounded-xl object-cover shadow-sm"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{track.title}</p>
            <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
          </div>
        </div>

        {/* Playlists List */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {playlists.map((pl) => {
            const isAlreadyAdded = pl.tracks.some((t) => t.id === track.id) || addedIds.includes(pl.id);

            return (
              <button
                key={pl.id}
                onClick={() => handleTogglePlaylist(pl.id)}
                disabled={isAlreadyAdded}
                className={`w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left ${
                  isAlreadyAdded
                    ? 'bg-zinc-900/40 border-zinc-800/40 text-zinc-400 cursor-default'
                    : 'bg-zinc-900/80 hover:bg-zinc-800/80 border-zinc-800/60 text-white hover:border-zinc-700'
                }`}
              >
                <div>
                  <p className="font-medium text-sm">{pl.title}</p>
                  <p className="text-xs text-zinc-400">{pl.tracks.length} tracks</p>
                </div>
                {isAlreadyAdded ? (
                  <span className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${currentAccent.bgClass} text-white`}>
                    <Check className="w-3.5 h-3.5" />
                    Added
                  </span>
                ) : (
                  <Plus className="w-5 h-5 text-zinc-400 group-hover:text-white" />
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
              placeholder="New playlist title..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              autoFocus
              className="w-full px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreateNew(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-sm font-medium hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium text-white ${currentAccent.bgClass} disabled:opacity-50`}
              >
                Create & Add
              </button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setShowCreateNew(true)}
            className="w-full py-3 rounded-2xl border border-dashed border-zinc-700 hover:border-zinc-500 text-zinc-300 hover:text-white flex items-center justify-center gap-2 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create New Playlist
          </button>
        )}
      </div>
    </div>
  );
};
