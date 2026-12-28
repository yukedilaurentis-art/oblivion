import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAudio } from '../../context/AudioContext';
import { Playlist } from '../../types/player';
import { processProfileImage } from '../../utils/imageUpload';
import { FixedScreenHeader } from '../navigation/FixedScreenHeader';
import { SmartThumbnail } from '../common/SmartThumbnail';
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
  ImagePlus,
} from 'lucide-react';

interface LibraryScreenProps {
  isActive?: boolean;
}

const LibraryScreenInner: React.FC<LibraryScreenProps> = ({ isActive = true }) => {
  const {
    favorites,
    playlists,
    history,
    playTrack,
    toggleFavorite,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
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
  const liveSelectedPlaylist = selectedPlaylist
    ? playlists.find((p) => p.id === selectedPlaylist.id) || selectedPlaylist
    : null;

  // New Playlist Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newGradient, setNewGradient] = useState('from-violet-600 to-indigo-950');
  const [newCoverImage, setNewCoverImage] = useState('');
  const [coverError, setCoverError] = useState('');
  const [processingCover, setProcessingCover] = useState(false);
  const createCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Edit/Rename modal state
  const [renameModalPl, setRenameModalPl] = useState<Playlist | null>(null);
  const [renameTitleInput, setRenameTitleInput] = useState('');
  const [editDescInput, setEditDescInput] = useState('');
  const [editGradientInput, setEditGradientInput] = useState('from-violet-600 to-indigo-950');
  const [editCoverImage, setEditCoverImage] = useState('');
  const [editCoverError, setEditCoverError] = useState('');
  const editCoverInputRef = useRef<HTMLInputElement | null>(null);

  const gradients = [
    { label: 'Violet', value: 'from-violet-600 to-indigo-950' },
    { label: 'Emerald', value: 'from-emerald-600 to-teal-950' },
    { label: 'Crimson', value: 'from-rose-600 to-pink-950' },
    { label: 'Amber', value: 'from-amber-600 to-orange-950' },
    { label: 'Cyan', value: 'from-cyan-600 to-blue-950' },
  ];

  const handlePickCover = async (
    file: File | undefined,
    target: 'create' | 'edit'
  ) => {
    if (!file) return;
    if (target === 'create') setCoverError('');
    else setEditCoverError('');
    setProcessingCover(true);
    try {
      const processed = await processProfileImage(file, 'avatar');
      if (target === 'create') {
        setNewCoverImage(processed.dataUrl);
      } else {
        setEditCoverImage(processed.dataUrl);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar imagem.';
      if (target === 'create') setCoverError(msg);
      else setEditCoverError(msg);
    } finally {
      setProcessingCover(false);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createPlaylist(newTitle.trim(), newDesc.trim(), newGradient, newCoverImage);
    setNewTitle('');
    setNewDesc('');
    setNewCoverImage('');
    setCoverError('');
    setIsCreateModalOpen(false);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (renameModalPl && renameTitleInput.trim()) {
      const updates = {
        title: renameTitleInput.trim(),
        description: editDescInput.trim(),
        coverGradient: editGradientInput,
        coverImage: editCoverImage,
      };
      updatePlaylist(renameModalPl.id, updates);
      if (selectedPlaylist?.id === renameModalPl.id) {
        setSelectedPlaylist({ ...selectedPlaylist, ...updates });
      }
      setRenameModalPl(null);
      setRenameTitleInput('');
      setEditDescInput('');
      setEditCoverImage('');
      setEditCoverError('');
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
    <div className="w-full pb-36 pt-[calc(5.25rem+env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 space-y-6 select-none">
      <FixedScreenHeader
        title="Sua Biblioteca"
        isLight={isLight}
        isActive={isActive}
        right={
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="liquid-glass-btn-active min-h-[44px] px-3.5 py-2 rounded-full font-bold text-xs whitespace-nowrap flex items-center gap-1.5 transition-transform active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Playlist</span>
          </button>
        }
      />

      {/* Tabs */}
      <div className="liquid-glass flex p-1 rounded-full overflow-x-auto no-scrollbar gap-1">
        <button
          onClick={() => {
            setActiveTab('favorites');
            setSelectedPlaylist(null);
          }}
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'favorites' && !selectedPlaylist
              ? 'liquid-glass-btn-active'
              : `${mutedText} ${isLight ? 'hover:text-neutral-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'playlists' || selectedPlaylist
              ? 'liquid-glass-btn-active'
              : `${mutedText} ${isLight ? 'hover:text-neutral-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'channels' && !selectedPlaylist
              ? 'liquid-glass-btn-active'
              : `${mutedText} ${isLight ? 'hover:text-neutral-900' : 'hover:text-white'}`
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
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 ${
            activeTab === 'history' && !selectedPlaylist
              ? 'liquid-glass-btn-active'
              : `${mutedText} ${isLight ? 'hover:text-neutral-900' : 'hover:text-white'}`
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
                className="liquid-glass-btn-active flex-1 py-3 rounded-full font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Play className="w-4 h-4 fill-current" />
                Ouvir Todas ({favorites.length})
              </button>
              <button
                onClick={handleShuffleFavorites}
                className="liquid-glass-btn py-3 px-5 rounded-full font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Shuffle className="w-4 h-4" />
                Aleatório
              </button>
            </div>
          )}

          {favorites.length === 0 ? (
            <div className="text-center py-16 glass-panel rounded-3xl p-6 space-y-3">
              <Heart className={`w-10 h-10 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhuma faixa favorita</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {favorites.map((track) => (
                <div
                  key={track.id}
                  className={`cv-auto group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel transition-all ${cardHover}`}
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
                      <SmartThumbnail
                        src={track.thumbnail}
                        highResSrc={track.highResThumbnail}
                        videoId={track.id}
                        alt={track.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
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
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(track);
                    }}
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
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => setSelectedPlaylist(pl)}
                className={`group p-4 rounded-3xl glass-panel cursor-pointer transition-all flex items-center justify-between gap-4 ${cardHover}`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${pl.coverGradient} flex items-center justify-center text-white shadow-lg shrink-0 border border-white/15 overflow-hidden`}
                  >
                    {pl.coverImage ? (
                      <img src={pl.coverImage} alt={pl.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <ListMusic className="w-7 h-7" />
                    )}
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
                    className="liquid-glass-btn-active min-w-[44px] min-h-[44px] rounded-full disabled:opacity-40 flex items-center justify-center transition-transform active:scale-90"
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
      {liveSelectedPlaylist && (
        <div className="space-y-5 animate-fade-in">
          <button
            onClick={() => setSelectedPlaylist(null)}
            className={`text-xs font-bold flex items-center gap-1 ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
          >
            ← Voltar para Playlists
          </button>

          <div className="p-5 rounded-3xl glass-panel flex items-center gap-4">
            <div
              className={`w-20 h-20 rounded-2xl bg-gradient-to-br ${liveSelectedPlaylist.coverGradient} flex items-center justify-center text-white shadow-xl shrink-0 border border-white/15 overflow-hidden`}
            >
              {liveSelectedPlaylist.coverImage ? (
                <img src={liveSelectedPlaylist.coverImage} alt={liveSelectedPlaylist.title} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <ListMusic className="w-10 h-10" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <h2 className={`text-xl font-bold truncate ${titleText}`}>{liveSelectedPlaylist.title}</h2>
              <p className={`text-xs mt-1 ${mutedText}`}>{liveSelectedPlaylist.description || 'Playlist personalizada'}</p>
              <p className={`text-xs mt-1 font-mono ${mutedText}`}>{liveSelectedPlaylist.tracks.length} faixas no total</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handlePlayPlaylist(liveSelectedPlaylist)}
              disabled={liveSelectedPlaylist.tracks.length === 0}
              className="liquid-glass-btn-active flex-1 min-h-[44px] py-3 rounded-full font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              <Play className="w-4 h-4 fill-current" /> Tocar Playlist
            </button>

            <button
              onClick={() => handlePlayPlaylist(liveSelectedPlaylist, true)}
              disabled={liveSelectedPlaylist.tracks.length === 0}
              className="liquid-glass-btn min-h-[44px] py-3 px-4 rounded-full font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              <Shuffle className="w-4 h-4" /> Aleatório
            </button>

            <button
              onClick={() => {
                setRenameModalPl(liveSelectedPlaylist);
                setRenameTitleInput(liveSelectedPlaylist.title);
                setEditDescInput(liveSelectedPlaylist.description || '');
                setEditGradientInput(liveSelectedPlaylist.coverGradient || 'from-violet-600 to-indigo-950');
                setEditCoverImage(liveSelectedPlaylist.coverImage || '');
                setEditCoverError('');
              }}
              className="liquid-glass-btn min-w-[44px] min-h-[44px] p-3 rounded-full flex items-center justify-center active:scale-90 transition-transform"
              title="Editar playlist"
            >
              <Edit2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                deletePlaylist(liveSelectedPlaylist.id);
                setSelectedPlaylist(null);
              }}
              className="liquid-glass-btn min-w-[44px] min-h-[44px] p-3 rounded-full text-rose-500 flex items-center justify-center active:scale-90 transition-transform"
              title="Excluir playlist"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {liveSelectedPlaylist.tracks.length > 3 && (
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

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {liveSelectedPlaylist.tracks.length === 0 ? (
              <div className="md:col-span-2 xl:col-span-3 text-center py-12 glass-panel rounded-3xl p-6">
                <ListMusic className={`w-10 h-10 mx-auto mb-2 ${mutedText}`} />
                <p className={`text-sm font-semibold ${titleText}`}>Playlist vazia</p>
              </div>
            ) : (
              liveSelectedPlaylist.tracks
                .filter((t) => t.title.toLowerCase().includes(playlistSearch.toLowerCase()))
                .map((track) => (
                  <div
                    key={track.id}
                    className={`cv-auto group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel transition-all ${cardHover}`}
                  >
                    <div
                      className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                      onClick={() => playTrack(track, liveSelectedPlaylist.tracks)}
                    >
                      <div
                        className={`relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                          isLight ? 'border-slate-900/10' : 'border-white/10'
                        }`}
                      >
                        <SmartThumbnail
                          src={track.thumbnail}
                          highResSrc={track.highResThumbnail}
                          videoId={track.id}
                          alt={track.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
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
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeTrackFromPlaylist(liveSelectedPlaylist.id, track.id);
                      }}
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
              <Radio className={`w-10 h-10 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhum canal seguido</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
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
                      <SmartThumbnail
                        src={ch.avatar}
                        alt={ch.name}
                        variant="avatar"
                        fallbackLabel={ch.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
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
              <Clock className={`w-10 h-10 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Sem histórico</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {history.map((item, idx) => (
                <div
                  key={`${item.track.id}-${item.playedAt}-${idx}`}
                  onClick={() => playTrack(item.track)}
                  className={`cv-auto group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel cursor-pointer transition-all ${cardHover}`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div
                      className={`relative w-20 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                        isLight ? 'border-slate-900/10' : 'border-white/10'
                      }`}
                    >
                      <SmartThumbnail
                        src={item.track.thumbnail}
                        highResSrc={item.track.highResThumbnail}
                        videoId={item.track.id}
                        alt={item.track.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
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

      {/* CREATE NEW PLAYLIST MODAL (centered over blurred backdrop) */}
      {isCreateModalOpen &&
        createPortal(
          <div
            onClick={() => setIsCreateModalOpen(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-black/55 backdrop-blur-xl animate-fade-in overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm border rounded-3xl p-4 shadow-2xl space-y-3 my-auto ${modalSurface}`}
            >
              <div
                className={`flex items-center justify-between border-b pb-2.5 ${
                  isLight ? 'border-slate-900/10' : 'border-white/10'
                }`}
              >
                <h3 className={`font-bold text-base ${titleText}`}>Nova Playlist</h3>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className={`p-1 rounded-full ${mutedText}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-3">
                {/* Cover photo picker */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => createCoverInputRef.current?.click()}
                    disabled={processingCover}
                    className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${newGradient} flex items-center justify-center text-white border border-white/20 shadow-md overflow-hidden shrink-0 transition-transform active:scale-95`}
                    title="Escolher foto da capa"
                  >
                    {newCoverImage ? (
                      <img src={newCoverImage} alt="Capa" className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus className="w-6 h-6 opacity-90" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => createCoverInputRef.current?.click()}
                      disabled={processingCover}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${secondaryBtn}`}
                    >
                      {processingCover
                        ? 'Processando...'
                        : newCoverImage
                        ? 'Trocar foto'
                        : 'Adicionar foto'}
                    </button>
                    {newCoverImage && (
                      <button
                        type="button"
                        onClick={() => setNewCoverImage('')}
                        className="block text-[11px] font-semibold text-rose-500 hover:underline"
                      >
                        Remover foto
                      </button>
                    )}
                    {coverError && (
                      <p className="text-[11px] text-rose-500">{coverError}</p>
                    )}
                  </div>
                  <input
                    ref={createCoverInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void handlePickCover(e.target.files?.[0], 'create');
                      e.target.value = '';
                    }}
                  />
                </div>

                <div>
                  <label className={`text-[11px] font-semibold ${mutedText}`}>Título</label>
                  <input
                    type="text"
                    placeholder="Ex: Sons Noturnos, Foco Total..."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    autoFocus
                    className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 mt-1 ${inputSurface}`}
                  />
                </div>

                <div>
                  <label className={`text-[11px] font-semibold ${mutedText}`}>Descrição (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Breve nota..."
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className={`w-full px-3.5 py-2 rounded-2xl border text-sm focus:outline-none mt-1 ${inputSurface}`}
                  />
                </div>

                <div>
                  <label className={`text-[11px] font-semibold ${mutedText}`}>Cor de Fundo</label>
                  <div className="grid grid-cols-5 gap-1.5 mt-1">
                    {gradients.map((g) => (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => setNewGradient(g.value)}
                        title={g.label}
                        aria-label={g.label}
                        className={`h-8 rounded-xl bg-gradient-to-br ${g.value} border transition-transform active:scale-95 ${
                          newGradient === g.value && !newCoverImage
                            ? 'border-white ring-2 ring-white/50 scale-105'
                            : 'border-white/10 opacity-85'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className={`flex-1 py-2.5 rounded-2xl border font-semibold text-xs ${secondaryBtn}`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!newTitle.trim() || processingCover}
                    className={`flex-1 py-2.5 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} disabled:opacity-50`}
                  >
                    Criar
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* EDIT / RENAME PLAYLIST MODAL (centered over blurred backdrop) */}
      {renameModalPl &&
        createPortal(
          <div
            onClick={() => setRenameModalPl(null)}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-black/55 backdrop-blur-xl animate-fade-in overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm border rounded-3xl p-4 shadow-2xl space-y-3 my-auto ${modalSurface}`}
            >
              <div
                className={`flex items-center justify-between border-b pb-2.5 ${
                  isLight ? 'border-slate-900/10' : 'border-white/10'
                }`}
              >
                <h3 className={`font-bold text-base ${titleText}`}>Editar Playlist</h3>
                <button
                  type="button"
                  onClick={() => setRenameModalPl(null)}
                  className={`p-1 rounded-full ${mutedText}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleRenameSubmit} className="space-y-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => editCoverInputRef.current?.click()}
                    disabled={processingCover}
                    className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${editGradientInput} flex items-center justify-center text-white border border-white/20 shadow-md overflow-hidden shrink-0 transition-transform active:scale-95`}
                  >
                    {editCoverImage ? (
                      <img src={editCoverImage} alt="Capa" className="w-full h-full object-cover" />
                    ) : (
                      <ImagePlus className="w-6 h-6 opacity-90" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => editCoverInputRef.current?.click()}
                      disabled={processingCover}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${secondaryBtn}`}
                    >
                      {processingCover
                        ? 'Processando...'
                        : editCoverImage
                        ? 'Trocar foto'
                        : 'Adicionar foto'}
                    </button>
                    {editCoverImage && (
                      <button
                        type="button"
                        onClick={() => setEditCoverImage('')}
                        className="block text-[11px] font-semibold text-rose-500 hover:underline"
                      >
                        Remover foto
                      </button>
                    )}
                    {editCoverError && (
                      <p className="text-[11px] text-rose-500">{editCoverError}</p>
                    )}
                  </div>
                  <input
                    ref={editCoverInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void handlePickCover(e.target.files?.[0], 'edit');
                      e.target.value = '';
                    }}
                  />
                </div>

                <input
                  type="text"
                  placeholder="Título da playlist"
                  value={renameTitleInput}
                  onChange={(e) => setRenameTitleInput(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-sm focus:outline-none ${inputSurface}`}
                />
                <input
                  type="text"
                  placeholder="Descrição (Opcional)"
                  value={editDescInput}
                  onChange={(e) => setEditDescInput(e.target.value)}
                  className={`w-full px-3.5 py-2 rounded-2xl border text-sm focus:outline-none ${inputSurface}`}
                />
                <div className="grid grid-cols-5 gap-1.5">
                  {gradients.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setEditGradientInput(g.value)}
                      title={g.label}
                      className={`h-8 rounded-xl bg-gradient-to-br ${g.value} border transition-transform active:scale-95 ${
                        editGradientInput === g.value && !editCoverImage
                          ? 'border-white ring-2 ring-white/50 scale-105'
                          : 'border-white/10 opacity-85'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRenameModalPl(null)}
                    className={`flex-1 py-2.5 rounded-xl border font-semibold text-xs ${secondaryBtn}`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!renameTitleInput.trim() || processingCover}
                    className={`flex-1 py-2.5 rounded-xl font-bold text-xs text-white ${currentAccent.bgClass} disabled:opacity-50`}
                  >
                    Salvar
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const LibraryScreen = React.memo(LibraryScreenInner);
