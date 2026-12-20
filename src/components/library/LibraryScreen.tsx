import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Playlist } from '../../types/player';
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
    themeSettings,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const cardHover = isLight ? 'hover:border-slate-900/20' : 'hover:border-white/25';
  const secondaryBtn = isLight
    ? 'bg-white/65 border-slate-900/10 text-slate-700 hover:text-slate-900 hover:bg-white'
    : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:text-white hover:bg-white/10';
  const modalSurface = isLight
    ? 'bg-white/90 border-slate-900/10 text-slate-900 backdrop-blur-2xl'
    : 'bg-zinc-950/90 border-white/15 text-white backdrop-blur-2xl';
  const inputSurface = isLight
    ? 'bg-white border-slate-900/15 text-slate-900 placeholder-slate-400'
    : 'bg-white/5 border-white/15 text-white placeholder-zinc-500';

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
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className={`text-2xl font-black tracking-tight ${titleText}`}>Sua Biblioteca</h1>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className={`min-h-[44px] px-3.5 py-2 rounded-2xl font-bold text-xs text-white whitespace-nowrap ${currentAccent.bgClass} flex items-center gap-1.5 shadow-md transition-transform active:scale-95 shrink-0`}
        >
          <Plus className="w-4 h-4" />
          <span>Nova Playlist</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex glass-panel p-1 rounded-2xl overflow-x-auto no-scrollbar">
        <button
          onClick={() => {
            setActiveTab('favorites');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'favorites' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : `${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'playlists' || selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : `${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'channels' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : `${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'history' && !selectedPlaylist
              ? `${currentAccent.bgClass} text-white shadow-md`
              : `${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`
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
                className={`py-3 px-5 rounded-2xl font-bold text-xs border flex items-center justify-center gap-2 transition-colors ${secondaryBtn}`}
              >
                <Shuffle className="w-4 h-4" />
                Aleatório
              </button>
            </div>
          )}

          {favorites.length === 0 ? (
            <div className="text-center py-16 glass-panel rounded-3xl p-6 space-y-3">
              <Heart className={`w-12 h-12 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhuma faixa favorita salva</p>
              <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                Toque no ícone de coração em qualquer faixa para salvá-la aqui para acesso rápido.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {favorites.map((track) => (
                <div
                  key={track.id}
                  className={`group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel transition-all ${cardHover}`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, favorites)}
                  >
                    <div
                      className={`relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                        isLight ? 'border-slate-900/10' : 'border-white/10'
                      }`}
                    >
                      <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${titleText}`}>{track.title}</p>
                      <p className={`text-xs truncate ${mutedText}`}>{track.artist}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleFavorite(track)}
                    className="min-w-[44px] min-h-[44px] rounded-xl text-rose-500 hover:bg-rose-500/10 transition-colors flex items-center justify-center shrink-0"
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
                className={`group p-4 rounded-3xl glass-panel cursor-pointer transition-all flex items-center justify-between gap-4 ${cardHover}`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${pl.coverGradient} flex items-center justify-center text-white shadow-lg shrink-0 border border-white/15`}
                  >
                    <ListMusic className="w-7 h-7" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className={`font-bold text-sm truncate ${titleText}`}>{pl.title}</h3>
                    <p className={`text-xs truncate ${mutedText}`}>{pl.description || `${pl.tracks.length} faixas`}</p>
                    <p className={`text-[10px] mt-1 font-mono ${mutedText}`}>{pl.tracks.length} faixas</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => handlePlayPlaylist(pl)}
                    disabled={pl.tracks.length === 0}
                    className={`min-w-[44px] min-h-[44px] rounded-full ${currentAccent.bgClass} text-white shadow-md disabled:opacity-40 flex items-center justify-center transition-transform active:scale-90`}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>

                  <button
                    onClick={() => setSelectedPlaylist(pl)}
                    className={`p-2 ${mutedText}`}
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
          <button
            onClick={() => setSelectedPlaylist(null)}
            className={`text-xs font-bold flex items-center gap-1 ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
          >
            ← Voltar para Playlists
          </button>

          <div className="p-5 rounded-3xl glass-panel flex items-center gap-4">
            <div
              className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${selectedPlaylist.coverGradient} flex items-center justify-center text-white shadow-xl shrink-0 border border-white/15`}
            >
              <ListMusic className="w-10 h-10" />
            </div>

            <div className="flex-1 min-w-0">
              <h2 className={`text-xl font-bold truncate ${titleText}`}>{selectedPlaylist.title}</h2>
              <p className={`text-xs mt-1 ${mutedText}`}>{selectedPlaylist.description || 'Playlist personalizada'}</p>
              <p className={`text-xs mt-1 font-mono ${mutedText}`}>{selectedPlaylist.tracks.length} faixas no total</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handlePlayPlaylist(selectedPlaylist)}
              disabled={selectedPlaylist.tracks.length === 0}
              className={`flex-1 min-h-[44px] py-3 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} flex items-center justify-center gap-2 shadow-md disabled:opacity-40`}
            >
              <Play className="w-4 h-4 fill-current" /> Tocar Playlist
            </button>

            <button
              onClick={() => handlePlayPlaylist(selectedPlaylist, true)}
              disabled={selectedPlaylist.tracks.length === 0}
              className={`min-h-[44px] py-3 px-4 rounded-2xl font-bold text-xs border flex items-center justify-center gap-2 disabled:opacity-40 ${secondaryBtn}`}
            >
              <Shuffle className="w-4 h-4" /> Aleatório
            </button>

            <button
              onClick={() => {
                setRenameModalPl(selectedPlaylist);
                setRenameTitleInput(selectedPlaylist.title);
              }}
              className={`min-w-[44px] min-h-[44px] p-3 rounded-2xl border flex items-center justify-center ${secondaryBtn}`}
              title="Renomear playlist"
            >
              <Edit2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                deletePlaylist(selectedPlaylist.id);
                setSelectedPlaylist(null);
              }}
              className={`min-w-[44px] min-h-[44px] p-3 rounded-2xl border text-rose-500 hover:bg-rose-500/10 flex items-center justify-center ${secondaryBtn}`}
              title="Excluir playlist"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {selectedPlaylist.tracks.length > 3 && (
            <div className="relative">
              <Search className={`absolute left-3.5 top-3.5 w-4 h-4 ${mutedText}`} />
              <input
                type="text"
                placeholder="Filtrar faixas na playlist..."
                value={playlistSearch}
                onChange={(e) => setPlaylistSearch(e.target.value)}
                className={`w-full pl-10 pr-4 py-2.5 rounded-2xl glass-panel text-xs focus:outline-none ${
                  isLight ? 'text-slate-900 placeholder-slate-400' : 'text-white placeholder-zinc-500'
                }`}
              />
            </div>
          )}

          <div className="space-y-2.5">
            {selectedPlaylist.tracks.length === 0 ? (
              <div className="text-center py-12 glass-panel rounded-3xl p-6">
                <ListMusic className={`w-10 h-10 mx-auto mb-2 ${mutedText}`} />
                <p className={`text-sm font-semibold ${titleText}`}>Playlist vazia</p>
                <p className={`text-xs ${mutedText}`}>Adicione faixas na tela de Início ou Pesquisar usando o botão +.</p>
              </div>
            ) : (
              selectedPlaylist.tracks
                .filter((t) => t.title.toLowerCase().includes(playlistSearch.toLowerCase()))
                .map((track) => (
                  <div
                    key={track.id}
                    className={`group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel transition-all ${cardHover}`}
                  >
                    <div
                      className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                      onClick={() => playTrack(track, selectedPlaylist.tracks)}
                    >
                      <div
                        className={`relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                          isLight ? 'border-slate-900/10' : 'border-white/10'
                        }`}
                      >
                        <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold truncate ${titleText}`}>{track.title}</p>
                        <p className={`text-xs truncate ${mutedText}`}>{track.artist}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => removeTrackFromPlaylist(selectedPlaylist.id, track.id)}
                      className={`min-w-[40px] min-h-[40px] p-2 hover:text-rose-500 flex items-center justify-center ${mutedText}`}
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
            <div className="text-center py-16 glass-panel rounded-3xl p-6 space-y-3">
              <Radio className={`w-12 h-12 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhum canal seguido ainda</p>
              <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                Ao ouvir faixas, toque no nome do criador e selecione "Seguir Canal" para acompanhar seus vídeos.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {followedChannels.map((ch) => (
                <div
                  key={ch.name}
                  className={`flex items-center justify-between gap-2 p-3.5 rounded-2xl glass-panel transition-all ${cardHover}`}
                >
                  <div
                    onClick={() => openChannelModal(ch.name)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <div
                      className={`relative w-12 h-12 rounded-full overflow-hidden shrink-0 border flex items-center justify-center ${
                        isLight ? 'border-slate-900/10 bg-slate-200' : 'border-white/15 bg-white/10'
                      }`}
                    >
                      {ch.avatar ? (
                        <img src={ch.avatar} alt={ch.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className={`text-sm font-bold ${currentAccent.textClass}`}>
                          {ch.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-bold truncate flex items-center gap-1.5 ${titleText}`}>
                        <span className="truncate">{ch.name}</span>
                        <span className={`text-[10px] font-normal shrink-0 ${currentAccent.textClass}`}>● Seguindo</span>
                      </p>
                      <p className={`text-xs truncate mt-0.5 ${mutedText}`}>{ch.subscribers || 'Criador do YouTube'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => openChannelModal(ch.name)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${secondaryBtn}`}
                    >
                      Ver Canal
                    </button>
                    <button
                      onClick={() => toggleFollowChannel(ch)}
                      className={`min-w-[40px] min-h-[40px] p-2 rounded-xl flex items-center justify-center hover:text-rose-500 transition-colors ${mutedText}`}
                      title="Deixar de seguir"
                    >
                      <UserCheck className={`w-4 h-4 ${currentAccent.textClass}`} />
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
                className="text-xs font-semibold text-rose-500 hover:text-rose-400 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Limpar Histórico
              </button>
            </div>
          )}

          {history.length === 0 ? (
            <div className="text-center py-16 glass-panel rounded-3xl p-6 space-y-3">
              <Clock className={`w-12 h-12 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Sem histórico de reprodução</p>
              <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                As faixas reproduzidas serão automaticamente registradas aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((item, idx) => (
                <div
                  key={`${item.track.id}-${item.playedAt}-${idx}`}
                  onClick={() => playTrack(item.track)}
                  className={`group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel cursor-pointer transition-all ${cardHover}`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div
                      className={`relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                        isLight ? 'border-slate-900/10' : 'border-white/10'
                      }`}
                    >
                      <img src={item.track.thumbnail} alt={item.track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${titleText}`}>{item.track.title}</p>
                      <p className={`text-xs truncate ${mutedText}`}>{item.track.artist}</p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-mono shrink-0 ${mutedText}`}>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xl animate-fade-in">
          <div className={`w-full max-w-md border rounded-3xl p-6 shadow-2xl space-y-5 ${modalSurface}`}>
            <div
              className={`flex items-center justify-between border-b pb-3 ${
                isLight ? 'border-slate-900/10' : 'border-white/10'
              }`}
            >
              <h3 className={`font-bold text-lg ${titleText}`}>Criar Nova Playlist</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className={mutedText}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className={`text-xs font-semibold ${mutedText}`}>Título da Playlist</label>
                <input
                  type="text"
                  placeholder="Ex: Sons Noturnos, Foco Total..."
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  autoFocus
                  className={`w-full px-4 py-3 rounded-2xl border text-base focus:outline-none focus:ring-2 focus:ring-violet-500 mt-1 ${inputSurface}`}
                />
              </div>

              <div>
                <label className={`text-xs font-semibold ${mutedText}`}>Descrição (Opcional)</label>
                <input
                  type="text"
                  placeholder="Breve nota..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className={`w-full px-4 py-3 rounded-2xl border text-base focus:outline-none mt-1 ${inputSurface}`}
                />
              </div>

              <div>
                <label className={`text-xs font-semibold ${mutedText}`}>Capa com Gradiente</label>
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
                  className={`flex-1 py-3 rounded-2xl border font-semibold text-sm ${secondaryBtn}`}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xl animate-fade-in">
          <div className={`w-full max-w-sm border rounded-3xl p-6 shadow-2xl space-y-4 ${modalSurface}`}>
            <h3 className={`font-bold text-lg ${titleText}`}>Renomear Playlist</h3>
            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <input
                type="text"
                value={renameTitleInput}
                onChange={(e) => setRenameTitleInput(e.target.value)}
                className={`w-full px-4 py-3 rounded-2xl border text-base focus:outline-none ${inputSurface}`}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRenameModalPl(null)}
                  className={`flex-1 py-2.5 rounded-xl border font-semibold text-xs ${secondaryBtn}`}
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
