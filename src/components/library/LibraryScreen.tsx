import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track, Playlist } from '../../types/player';
import {
  Heart,
  ListMusic,
  Clock,
  Plus,
  Play,
  Shuffle,
  Trash2,
  Edit2,
  X,
  Search,
  ChevronRight,
  Radio,
  UserCheck,
} from 'lucide-react';

export const LibraryScreen: React.FC = () => {
  const {
    favorites,
    playlists,
    history,
    playTrack,
    toggleFavorite,
    createPlaylist,
    deletePlaylist,
    renamePlaylist,
    removeTrackFromPlaylist,
    clearHistory,
    currentAccent,
    followedChannels,
    toggleFollowChannel,
    openChannelModal,
  } = useAudio();

  const [activeTab, setActiveTab] = useState<'favorites' | 'playlists' | 'channels' | 'history'>('favorites');
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistSearch, setPlaylistSearch] = useState<string>('');

  // New Playlist Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newGradient, setNewGradient] = useState('from-violet-600 to-indigo-950');

  // Rename modal state
  const [renameModalPl, setRenameModalPl] = useState<Playlist | null>(null);
  const [renameTitleInput, setRenameTitleInput] = useState('');

  const gradients = [
    { label: 'Oblivion Violet', value: 'from-violet-600 to-indigo-950' },
    { label: 'Emerald Glass', value: 'from-emerald-600 to-teal-950' },
    { label: 'Crimson Night', value: 'from-rose-600 to-pink-950' },
    { label: 'Amber Solar', value: 'from-amber-600 to-orange-950' },
    { label: 'Liquid Cyan', value: 'from-cyan-600 to-blue-950' },
  ];

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createPlaylist(newTitle.trim(), newDesc.trim(), newGradient);
    setNewTitle('');
    setNewDesc('');
    setIsCreateModalOpen(false);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (renameModalPl && renameTitleInput.trim()) {
      renamePlaylist(renameModalPl.id, renameTitleInput.trim());
      if (selectedPlaylist?.id === renameModalPl.id) {
        setSelectedPlaylist({ ...selectedPlaylist, title: renameTitleInput.trim() });
      }
      setRenameModalPl(null);
      setRenameTitleInput('');
    }
  };

  const handlePlayAllFavorites = () => {
    if (favorites.length > 0) {
      playTrack(favorites[0], favorites);
    }
  };

  const handleShuffleFavorites = () => {
    if (favorites.length > 0) {
      const shuffled = [...favorites].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0], shuffled);
    }
  };

  const handlePlayPlaylist = (pl: Playlist, shuffle = false) => {
    if (pl.tracks.length === 0) return;
    const tracksToPlay = shuffle ? [...pl.tracks].sort(() => Math.random() - 0.5) : pl.tracks;
    playTrack(tracksToPlay[0], tracksToPlay);
  };

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-6 animate-fade-in select-none">
      {/* Title Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight">Sua Biblioteca</h1>
          <p className="text-xs text-zinc-400 mt-1">Músicas favoritas, playlists e histórico de reprodução.</p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className={`px-3.5 py-2 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} flex items-center gap-1.5 shadow-md transition-transform active:scale-95`}
        >
          <Plus className="w-4 h-4" />
          <span>Nova Playlist</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 backdrop-blur-xl overflow-x-auto no-scrollbar">
        <button
          onClick={() => {
            setActiveTab('favorites');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'favorites' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          Favoritas ({favorites.length})
        </button>

        <button
          onClick={() => {
            setActiveTab('playlists');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'playlists' || selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <ListMusic className="w-3.5 h-3.5" />
          Playlists ({playlists.length})
        </button>

        <button
          onClick={() => {
            setActiveTab('channels');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'channels' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          Canais ({followedChannels.length})
        </button>

        <button
          onClick={() => {
            setActiveTab('history');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'history' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Histórico
        </button>
      </div>

      {/* TAB 1: FAVORITAS */}
      {activeTab === 'favorites' && !selectedPlaylist && (
        <div className="space-y-4">
          {favorites.length > 0 && (
            <div className="flex gap-2">
              <button
                onClick={handlePlayAllFavorites}
                className={`flex-1 py-3 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} flex items-center justify-center gap-2 shadow-md`}
              >
                <Play className="w-4 h-4 fill-current" />
                Ouvir Todas ({favorites.length})
              </button>
              <button
                onClick={handleShuffleFavorites}
                className="py-3 px-5 rounded-2xl font-bold text-xs bg-white/5 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center gap-2"
              >
                <Shuffle className="w-4 h-4" />
                Aleatório
              </button>
            </div>
          )}

          {favorites.length === 0 ? (
            <div className="text-center py-16 bg-white/5 rounded-3xl border border-white/10 p-6 space-y-3">
              <Heart className="w-12 h-12 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">Nenhuma faixa favorita salva</p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Toque no ícone de coração em qualquer faixa para salvá-la aqui para acesso rápido.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {favorites.map((track) => (
                <div
                  key={track.id}
                  className="group flex items-center justify-between p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
                >
                  <div
                    className="flex items-center gap-3.5 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, favorites)}
                  >
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 shadow-sm border border-white/10">
                      <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{track.title}</p>
                      <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleFavorite(track)}
                    className="p-2.5 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Heart className="w-5 h-5 fill-rose-500" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PLAYLISTS OVERVIEW */}
      {activeTab === 'playlists' && !selectedPlaylist && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => setSelectedPlaylist(pl)}
                className="group p-4 rounded-3xl bg-black/50 border border-white/10 hover:border-white/20 cursor-pointer transition-all flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${pl.coverGradient} flex items-center justify-center text-white shadow-lg shrink-0 border border-white/10`}
                  >
                    <ListMusic className="w-7 h-7" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-sm text-white truncate group-hover:text-zinc-200">{pl.title}</h3>
                    <p className="text-xs text-zinc-400 truncate">{pl.description || `${pl.tracks.length} faixas`}</p>
                    <p className="text-[10px] text-zinc-500 mt-1 font-mono">{pl.tracks.length} faixas</p>
                  </div>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => handlePlayPlaylist(pl)}
                    disabled={pl.tracks.length === 0}
                    className={`p-3 rounded-full ${currentAccent.bgClass} text-white shadow-md disabled:opacity-40 transition-transform active:scale-90`}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>

                  <button
                    onClick={() => setSelectedPlaylist(pl)}
                    className="p-2 text-zinc-500 hover:text-zinc-300"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SELECTED PLAYLIST DETAIL VIEW */}
      {selectedPlaylist && (
        <div className="space-y-5 animate-fade-in">
          {/* Back button */}
          <button
            onClick={() => setSelectedPlaylist(null)}
            className="text-xs font-bold text-zinc-400 hover:text-white flex items-center gap-1"
          >
            ← Voltar para Playlists
          </button>

          {/* Playlist Header Banner */}
          <div className="p-5 rounded-3xl bg-black/60 border border-white/10 flex items-center gap-4 backdrop-blur-2xl">
            <div
              className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${selectedPlaylist.coverGradient} flex items-center justify-center text-white shadow-xl shrink-0 border border-white/10`}
            >
              <ListMusic className="w-10 h-10" />
            </div>

            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-bold text-white truncate">{selectedPlaylist.title}</h2>
              <p className="text-xs text-zinc-400 mt-1">{selectedPlaylist.description || 'Playlist personalizada'}</p>
              <p className="text-xs text-zinc-500 mt-1 font-mono">{selectedPlaylist.tracks.length} faixas no total</p>
            </div>
          </div>

          {/* Actions & Search inside Playlist */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={() => handlePlayPlaylist(selectedPlaylist)}
              disabled={selectedPlaylist.tracks.length === 0}
              className={`flex-1 py-3 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} flex items-center justify-center gap-2 shadow-md disabled:opacity-40`}
            >
              <Play className="w-4 h-4 fill-current" /> Tocar Playlist
            </button>

            <button
              onClick={() => handlePlayPlaylist(selectedPlaylist, true)}
              disabled={selectedPlaylist.tracks.length === 0}
              className="py-3 px-4 rounded-2xl font-bold text-xs bg-white/5 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Shuffle className="w-4 h-4" /> Aleatório
            </button>

            <button
              onClick={() => {
                setRenameModalPl(selectedPlaylist);
                setRenameTitleInput(selectedPlaylist.title);
              }}
              className="p-3 rounded-2xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white"
              title="Renomear playlist"
            >
              <Edit2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                deletePlaylist(selectedPlaylist.id);
                setSelectedPlaylist(null);
              }}
              className="p-3 rounded-2xl bg-white/5 border border-white/10 text-rose-400 hover:bg-rose-500/10"
              title="Excluir playlist"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* Search bar inside playlist */}
          {selectedPlaylist.tracks.length > 3 && (
            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Filtrar faixas na playlist..."
                value={playlistSearch}
                onChange={(e) => setPlaylistSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black border border-white/10 text-white placeholder-zinc-500 text-xs focus:outline-none"
              />
            </div>
          )}

          {/* Track Items */}
          <div className="space-y-2">
            {selectedPlaylist.tracks.length === 0 ? (
              <div className="text-center py-12 bg-white/5 rounded-3xl border border-white/10 p-6">
                <ListMusic className="w-10 h-10 text-zinc-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-zinc-300">Playlist vazia</p>
                <p className="text-xs text-zinc-500">Adicione faixas na tela de Início ou Pesquisar usando o botão +.</p>
              </div>
            ) : (
              selectedPlaylist.tracks
                .filter((t) => t.title.toLowerCase().includes(playlistSearch.toLowerCase()))
                .map((track) => (
                  <div
                    key={track.id}
                    className="group flex items-center justify-between p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
                  >
                    <div
                      className="flex items-center gap-3.5 flex-1 min-w-0 cursor-pointer"
                      onClick={() => playTrack(track, selectedPlaylist.tracks)}
                    >
                      <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 shadow-sm border border-white/10">
                        <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">{track.title}</p>
                        <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => removeTrackFromPlaylist(selectedPlaylist.id, track.id)}
                      className="p-2 text-zinc-500 hover:text-rose-400"
                      title="Remover da playlist"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CANAIS SEGUIDOS */}
      {activeTab === 'channels' && !selectedPlaylist && (
        <div className="space-y-4">
          {followedChannels.length === 0 ? (
            <div className="text-center py-16 bg-white/5 rounded-3xl border border-white/10 p-6 space-y-3">
              <Radio className="w-12 h-12 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">Nenhum canal seguido ainda</p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Ao ouvir faixas, toque no nome do criador e selecione "Seguir Canal" para ver as novidades e receber recomendações personalizadas na tela inicial!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {followedChannels.map((ch) => (
                <div
                  key={ch.name}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
                >
                  <div
                    onClick={() => openChannelModal(ch.name)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0 border border-white/10 bg-zinc-800">
                      <img
                        src={ch.avatar || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop'}
                        alt={ch.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span>{ch.name}</span>
                        <span className="text-[10px] text-violet-400 font-normal">● Seguindo</span>
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">{ch.subscribers || 'Criador do YouTube'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openChannelModal(ch.name)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
                    >
                      Ver Canal
                    </button>
                    <button
                      onClick={() => toggleFollowChannel(ch)}
                      className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
                      title="Deixar de seguir"
                    >
                      <UserCheck className="w-4 h-4 text-violet-400" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HISTÓRICO */}
      {activeTab === 'history' && !selectedPlaylist && (
        <div className="space-y-4">
          {history.length > 0 && (
            <div className="flex justify-end">
              <button
                onClick={clearHistory}
                className="text-xs font-semibold text-rose-400 hover:text-rose-300 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Limpar Histórico
              </button>
            </div>
          )}

          {history.length === 0 ? (
            <div className="text-center py-16 bg-white/5 rounded-3xl border border-white/10 p-6 space-y-3">
              <Clock className="w-12 h-12 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">Sem histórico de reprodução</p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                As faixas reproduzidas serão automaticamente registradas aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((item, idx) => (
                <div
                  key={`${item.track.id}-${item.playedAt}-${idx}`}
                  onClick={() => playTrack(item.track)}
                  className="group flex items-center justify-between p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 shadow-sm border border-white/10">
                      <img src={item.track.thumbnail} alt={item.track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{item.track.title}</p>
                      <p className="text-xs text-zinc-400 truncate">{item.track.artist}</p>
                    </div>
                  </div>

                  <span className="text-[10px] text-zinc-500 font-mono">
                    {new Date(item.playedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE NEW PLAYLIST MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in">
          <div className="w-full max-w-md bg-zinc-950 border border-white/10 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-bold text-lg text-white">Criar Nova Playlist</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-zinc-400">Título da Playlist</label>
                <input
                  type="text"
                  placeholder="Ex: Sons Noturnos, Foco Total..."
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  autoFocus
                  className="w-full px-4 py-3 rounded-2xl bg-black border border-white/10 text-white text-base focus:outline-none focus:ring-2 focus:ring-violet-500 mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-400">Descrição (Opcional)</label>
                <input
                  type="text"
                  placeholder="Breve nota..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-black border border-white/10 text-white text-base focus:outline-none mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-400">Capa com Gradiente Liquid Glass</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  {gradients.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setNewGradient(g.value)}
                      className={`p-3 rounded-2xl bg-gradient-to-r ${g.value} text-white text-xs font-bold border ${
                        newGradient === g.value ? 'border-white ring-2 ring-white/50' : 'border-transparent'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="flex-1 py-3 rounded-2xl bg-white/5 text-zinc-300 font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className={`flex-1 py-3 rounded-2xl font-bold text-sm text-white ${currentAccent.bgClass} disabled:opacity-50`}
                >
                  Criar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RENAME PLAYLIST MODAL */}
      {renameModalPl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in">
          <div className="w-full max-w-sm bg-zinc-950 border border-white/10 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-white">Renomear Playlist</h3>
            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <input
                type="text"
                value={renameTitleInput}
                onChange={(e) => setRenameTitleInput(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-black border border-white/10 text-white text-base focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRenameModalPl(null)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 text-zinc-300 font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2.5 rounded-xl font-bold text-xs text-white ${currentAccent.bgClass}`}
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
