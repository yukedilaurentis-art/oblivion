import React, { useState, useEffect } from 'react';
import { useAudio } from '../../context/AudioContext';
import { CURATED_TRACKS, CATEGORIES } from '../../data/curatedTracks';
import { Track } from '../../types/player';
import { searchYouTubeOnline } from '../../utils/youtube';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { VoiceSearchModal } from '../modals/VoiceSearchModal';
import {
  Search,
  X,
  Mic,
  Link,
  Play,
  Plus,
  ListMusic,
  Clock,
  Sparkles,
  ArrowRight,
  Check,
  AlertCircle,
  Film,
  Compass,
  Music,
} from 'lucide-react';

export const SearchScreen: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    playTrack,
    addToQueue,
    pasteAndPlayUrl,
    currentAccent,
  } = useAudio();

  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [isVoiceOpen, setIsVoiceOpen] = useState<boolean>(false);
  const [modalPlaylistTrack, setModalPlaylistTrack] = useState<Track | null>(null);
  const [channelModalArtist, setChannelModalArtist] = useState<string | null>(null);
  const [channelTracks, setChannelTracks] = useState<Track[]>([]);
  const [isChannelLoading, setIsChannelLoading] = useState<boolean>(false);

  // Online & Filtered Search State
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // Debounced search trigger (handles keywords or pasted URLs)
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchYouTubeOnline(searchQuery);
        // Apply category filter if active
        if (selectedCategory !== 'Todos') {
          const catLower = selectedCategory.toLowerCase();
          setSearchResults(
            results.filter(
              (r) =>
                r.category.toLowerCase().includes(catLower) ||
                r.tags?.some((t) => t.toLowerCase().includes(catLower))
            )
          );
        } else {
          setSearchResults(results);
        }
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      addRecentSearch(searchQuery.trim());
    }
  };

  const handleRecentClick = (q: string) => {
    setSearchQuery(q);
    addRecentSearch(q);
  };

  const handlePasteButtonClick = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          setSearchQuery(text.trim());
          addRecentSearch(text.trim());
          return;
        }
      }
    } catch (e) {
      // fallback
    }
    const input = prompt('Cole o link do vídeo ou canal do YouTube:');
    if (input && input.trim()) {
      setSearchQuery(input.trim());
      addRecentSearch(input.trim());
    }
  };

  const handleOpenChannel = async (artist: string) => {
    setChannelModalArtist(artist);
    setIsChannelLoading(true);
    try {
      const tracks = await searchYouTubeOnline(`${artist} músicas`, 20);
      setChannelTracks(tracks);
    } catch (e) {
      setChannelTracks([]);
    } finally {
      setIsChannelLoading(false);
    }
  };

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-5 animate-fade-in select-none">
      {/* Title Header - Clean Without Subtitle */}
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Pesquisar</h1>
      </div>

      {/* Main Unified Search Bar + Quick Paste Link Button */}
      <form onSubmit={handleSearchSubmit} className="relative">
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-zinc-400" />
          <input
            type="text"
            placeholder="Músicas, artistas, canais ou cole um link..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-28 py-3.5 rounded-2xl bg-black/80 border border-white/10 text-white placeholder-zinc-500 text-base focus:outline-none focus:ring-2 focus:ring-violet-500 transition-all"
          />
          <div className="absolute right-3 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 rounded-full text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handlePasteButtonClick}
              className="p-1.5 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-200 text-xs font-semibold flex items-center gap-1 transition-colors"
              title="Colar link"
            >
              <Link className="w-3.5 h-3.5 text-violet-400" />
              <span className="hidden sm:inline">Colar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsVoiceOpen(true)}
              className={`p-1.5 rounded-xl text-zinc-300 hover:text-white transition-colors ${currentAccent.textClass}`}
              title="Pesquisa por voz"
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>

      {/* Filter Categories Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={`filter-${cat}`}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all ${
              selectedCategory === cat
                ? `${currentAccent.bgClass} text-white border-transparent`
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Recent Searches (Only real user searches) */}
      {!searchQuery && recentSearches.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Pesquisas Recentes
            </span>
            <button
              onClick={clearRecentSearches}
              className="text-xs font-semibold text-zinc-500 hover:text-rose-400"
            >
              Limpar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {recentSearches.map((q) => (
              <div
                key={q}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs font-medium text-zinc-300 hover:border-white/20 hover:text-white transition-colors"
              >
                <span onClick={() => handleRecentClick(q)} className="cursor-pointer">
                  {q}
                </span>
                <button
                  onClick={() => removeRecentSearch(q)}
                  className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Results */}
      {searchQuery ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Resultados da Busca
            </span>
            {isSearching && (
              <span className="text-xs text-violet-400 font-mono animate-pulse">Pesquisando...</span>
            )}
          </div>

          {isSearching ? (
            /* Skeleton Loader */
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/5 animate-pulse">
                  <div className="w-12 h-12 bg-white/10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-white/10 rounded w-3/4" />
                    <div className="h-2 bg-white/5 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-2">
              {searchResults.map((track) => (
                <div
                  key={track.id}
                  className="group flex items-center justify-between p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
                >
                  <div
                    className="flex items-center gap-3.5 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, searchResults)}
                  >
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 shadow-sm border border-white/10">
                      <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{track.title}</p>
                      <div className="flex items-center gap-2 text-xs text-zinc-400 truncate mt-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenChannel(track.artist);
                          }}
                          className="hover:underline hover:text-violet-300 transition-colors"
                        >
                          {track.artist}
                        </button>
                        <span className="w-1 h-1 rounded-full bg-zinc-600 shrink-0" />
                        <span className="font-mono text-[10px] text-zinc-500">{track.durationFormatted}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => addToQueue(track)}
                      title="Adicionar à fila"
                      className="p-2 rounded-xl text-zinc-500 hover:text-white hover:bg-white/10"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setModalPlaylistTrack(track)}
                      title="Adicionar à playlist"
                      className="p-2 rounded-xl text-zinc-500 hover:text-white hover:bg-white/10"
                    >
                      <ListMusic className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 space-y-3 bg-white/5 rounded-3xl border border-white/10 p-6">
              <Search className="w-10 h-10 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">Nenhum resultado encontrado</p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Tente digitar outro termo de pesquisa ou cole o link direto do YouTube.
              </p>
            </div>
          )}
        </div>
      ) : recentSearches.length === 0 ? (
        /* Clean Empty State when no search query and no history */
        <div className="text-center py-12 space-y-3 bg-black/40 rounded-3xl border border-white/5 p-6">
          <Search className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-sm font-semibold text-zinc-300">Sua pesquisa de áudio</p>
          <p className="text-xs text-zinc-500 max-w-xs mx-auto">
            Digite o nome de uma música, artista, canal ou cole qualquer link do YouTube.
          </p>
        </div>
      ) : null}

      {/* Channel View Modal */}
      {channelModalArtist && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-950 border border-white/10 rounded-3xl p-5 space-y-4 max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase tracking-widest font-bold text-violet-400">Canal do YouTube</span>
                <h3 className="text-lg font-bold text-white truncate">{channelModalArtist}</h3>
              </div>
              <button
                onClick={() => setChannelModalArtist(null)}
                className="p-2 rounded-xl bg-white/10 text-zinc-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 flex-1 pr-1 no-scrollbar">
              {isChannelLoading ? (
                <div className="text-center py-8 text-xs text-violet-400 animate-pulse">
                  Carregando vídeos do canal...
                </div>
              ) : channelTracks.length > 0 ? (
                channelTracks.map((t) => (
                  <div
                    key={`channel-${t.id}`}
                    onClick={() => {
                      playTrack(t, channelTracks);
                      setChannelModalArtist(null);
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    <img src={t.thumbnail} alt={t.title} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{t.title}</p>
                      <p className="text-[10px] text-zinc-400">{t.durationFormatted}</p>
                    </div>
                    <Play className="w-4 h-4 text-violet-400 fill-current shrink-0" />
                  </div>
                ))
              ) : (
                <p className="text-center py-6 text-xs text-zinc-500">
                  Nenhum vídeo retornado para este canal.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <VoiceSearchModal isOpen={isVoiceOpen} onClose={() => setIsVoiceOpen(false)} />
      <AddToPlaylistModal
        track={modalPlaylistTrack}
        isOpen={!!modalPlaylistTrack}
        onClose={() => setModalPlaylistTrack(null)}
      />
    </div>
  );
};
