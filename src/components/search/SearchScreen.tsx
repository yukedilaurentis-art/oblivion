import React, { useState, useEffect, useRef } from 'react';
import { useAudio } from '../../context/AudioContext';
import { CATEGORIES } from '../../data/curatedTracks';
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
    currentAccent,
    themeSettings,
    openChannelModal,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [isVoiceOpen, setIsVoiceOpen] = useState<boolean>(false);
  const [modalPlaylistTrack, setModalPlaylistTrack] = useState<Track | null>(null);
  const [pasteHint, setPasteHint] = useState<boolean>(false);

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
    } catch {
      // clipboard permission denied -> focus input
    }
    inputRef.current?.focus();
    setPasteHint(true);
    setTimeout(() => setPasteHint(false), 2500);
  };

  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const cardHover = isLight ? 'hover:border-slate-900/20' : 'hover:border-white/25';
  const skeletonBg = isLight ? 'bg-slate-900/10' : 'bg-white/10';
  const skeletonSoft = isLight ? 'bg-slate-900/5' : 'bg-white/5';

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-5 animate-fade-in select-none">
      {/* Title Header */}
      <div>
        <h1 className={`text-2xl font-bold tracking-tight ${titleText}`}>Pesquisar</h1>
      </div>

      {/* Main Unified Search Bar + Quick Paste Link Button */}
      <form onSubmit={handleSearchSubmit} className="relative space-y-1.5">
        <div className="relative flex items-center">
          <input
            ref={inputRef}
            type="text"
            placeholder="Músicas, artistas, canais ou cole um link..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full pl-12 pr-28 py-3.5 rounded-2xl glass-panel text-base focus:outline-none focus:ring-2 focus:ring-violet-500 transition-all ${
              isLight
                ? 'text-slate-900 placeholder-slate-400'
                : 'text-white placeholder-zinc-500'
            }`}
          />
          <Search className={`absolute left-4 z-20 w-5 h-5 pointer-events-none ${mutedText}`} />
          <div className="absolute right-2.5 z-20 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className={`p-1.5 rounded-full ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handlePasteButtonClick}
              className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                isLight
                  ? 'bg-slate-900/5 hover:bg-slate-900/10 text-slate-700'
                  : 'bg-white/10 hover:bg-white/20 text-zinc-200'
              }`}
              title="Colar link"
            >
              <Link className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />
              <span className="hidden sm:inline">Colar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsVoiceOpen(true)}
              className={`p-2 rounded-xl transition-colors ${currentAccent.textClass}`}
              title="Pesquisa por voz"
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>
        {pasteHint && (
          <p className={`text-[11px] px-1 ${currentAccent.textClass}`}>
            Cole o link do YouTube na barra de pesquisa acima.
          </p>
        )}
      </form>

      {/* Filter Categories Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={`filter-${cat}`}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all ${
              selectedCategory === cat
                ? `${currentAccent.bgClass} text-white border-transparent shadow-md`
                : isLight
                ? 'bg-white/60 border-slate-900/10 text-slate-600 hover:text-slate-900'
                : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Recent Searches */}
      {!searchQuery && recentSearches.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
              <Clock className="w-3.5 h-3.5" />
              Pesquisas Recentes
            </span>
            <button
              onClick={clearRecentSearches}
              className={`text-xs font-semibold hover:text-rose-500 ${mutedText}`}
            >
              Limpar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {recentSearches.map((q) => (
              <div
                key={q}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-panel text-xs font-medium transition-colors ${
                  isLight ? 'text-slate-700' : 'text-zinc-200'
                } ${cardHover}`}
              >
                <span onClick={() => handleRecentClick(q)} className="cursor-pointer">
                  {q}
                </span>
                <button
                  onClick={() => removeRecentSearch(q)}
                  className={`p-0.5 rounded ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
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
            <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
              Resultados da Busca
            </span>
            {isSearching && (
              <span className={`text-xs font-mono animate-pulse ${currentAccent.textClass}`}>
                Pesquisando...
              </span>
            )}
          </div>

          {isSearching ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="flex items-center gap-3 p-3 rounded-2xl glass-panel animate-pulse">
                  <div className={`w-24 aspect-video rounded-xl shrink-0 ${skeletonBg}`} />
                  <div className="flex-1 space-y-2">
                    <div className={`h-3 rounded w-3/4 ${skeletonBg}`} />
                    <div className={`h-2.5 rounded w-1/2 ${skeletonSoft}`} />
                  </div>
                </div>
              ))}
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-2.5">
              {searchResults.map((track) => (
                <div
                  key={track.id}
                  className={`group flex items-center justify-between gap-2 p-3 rounded-2xl glass-panel transition-all ${cardHover}`}
                >
                  <div
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={() => playTrack(track, searchResults)}
                  >
                    <div
                      className={`relative w-24 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                        isLight ? 'border-slate-900/10' : 'border-white/10'
                      }`}
                    >
                      <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${titleText}`}>{track.title}</p>
                      <div className={`flex items-center gap-1.5 text-xs truncate mt-0.5 ${mutedText}`}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openChannelModal(track.artist);
                          }}
                          className="hover:underline truncate transition-colors"
                        >
                          {track.artist}
                        </button>
                        <span className="shrink-0">·</span>
                        <span className="font-mono text-[10px] shrink-0">{track.durationFormatted}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => addToQueue(track)}
                      title="Adicionar à fila"
                      className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${mutedText} ${
                        isLight ? 'hover:text-slate-900 hover:bg-slate-900/5' : 'hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setModalPlaylistTrack(track)}
                      title="Adicionar à playlist"
                      className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${mutedText} ${
                        isLight ? 'hover:text-slate-900 hover:bg-slate-900/5' : 'hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <ListMusic className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 space-y-3 glass-panel rounded-3xl p-6">
              <Search className={`w-10 h-10 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhum resultado encontrado</p>
              <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                Tente digitar outro termo de pesquisa ou cole o link direto do YouTube.
              </p>
            </div>
          )}
        </div>
      ) : recentSearches.length === 0 ? (
        <div className="text-center py-12 space-y-3 glass-panel rounded-3xl p-6">
          <Search className={`w-10 h-10 mx-auto ${mutedText}`} />
          <p className={`text-sm font-semibold ${titleText}`}>Sua pesquisa de áudio e vídeo</p>
          <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
            Digite o nome de uma música, vídeo, artista, canal ou cole qualquer link do YouTube.
          </p>
        </div>
      ) : null}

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
