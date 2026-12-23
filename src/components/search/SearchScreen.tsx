import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAudio } from '../../context/AudioContext';
import { SearchFilters, SearchFilterType, SearchSortOption, Track } from '../../types/player';
import { searchYouTubePaginated, fetchYouTubePlaylistTracks } from '../../utils/youtube';
import { VoiceSearchModal } from '../modals/VoiceSearchModal';
import { FixedScreenHeader } from '../navigation/FixedScreenHeader';
import {
  Search,
  X,
  Mic,
  Send,
  Play,
  Clock,
  ArrowUp,
  SlidersHorizontal,
  ListMusic,
  User,
} from 'lucide-react';

interface SearchScreenProps {
  isActive?: boolean;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: any) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const DEFAULT_FILTERS: SearchFilters = {
  year: '',
  type: 'video',
  sort: 'relevance',
};

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: CURRENT_YEAR - 2014 }, (_, i) => String(CURRENT_YEAR - i));

const STOP_WORDS = new Set([
  'para', 'como', 'mais', 'sobre', 'entre', 'depois', 'antes', 'muito', 'muita',
  'esse', 'essa', 'isso', 'este', 'esta', 'isto', 'aqui', 'onde', 'quando',
  'porque', 'porquê', 'quem', 'qual', 'quais', 'todo', 'toda', 'todos', 'todas',
  'pode', 'fazer', 'feito', 'video', 'vídeo', 'canal', 'oficial', 'official',
  'audio', 'áudio', 'full', 'part', 'parte', 'episodio', 'episódio', 'cortes',
  'corte', 'live', 'lives', 'shorts', 'short', 'feat', 'with', 'from', 'that',
  'this', 'your', 'just', 'like', 'into', 'than', 'them', 'they', 'have', 'will',
  'music', 'musica', 'música', 'musicas', 'músicas', 'playlist', 'playlists',
  'youtube', 'novo', 'nova', 'novos', 'novas', 'hoje', 'melhor', 'melhores',
  'guia', 'completo', 'completa', 'clip', 'clipe', 'lyric', 'lyrics', 'hd', '4k',
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function capitalizeWord(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function dedupeById(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const item of list) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({ isActive = true }) => {
  const {
    searchQuery,
    setSearchQuery,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    playTrack,
    currentAccent,
    themeSettings,
    openChannelModal,
    playlists,
    history,
    favorites,
    followedChannels,
    currentTrack,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const contentTopic = (themeSettings.contentTopic || '').trim();

  const [isVoiceListening, setIsVoiceListening] = useState<boolean>(false);
  const [voiceLiveText, setVoiceLiveText] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string>('');
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceCancelledRef = useRef<boolean>(false);
  const voiceFinalRef = useRef<string>('');
  const voiceLatestRef = useRef<string>('');

  const [submittedQuery, setSubmittedQuery] = useState<string>('');
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadMoreError, setLoadMoreError] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const [loadingPlaylistId, setLoadingPlaylistId] = useState<string | null>(null);

  // Filters state (appliedFilters drives active results; draftFilters lives inside modal)
  const [appliedFilters, setAppliedFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState<boolean>(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef<boolean>(false);
  const nextTokenRef = useRef<string | null>(null);
  const requestIdRef = useRef<number>(0);
  const scrollTopTickingRef = useRef<boolean>(false);
  const showScrollTopRef = useRef<boolean>(false);

  const hasActiveFilters =
    appliedFilters.year !== '' ||
    appliedFilters.type !== 'video' ||
    appliedFilters.sort !== 'relevance';

  useEffect(() => {
    return () => {
      voiceCancelledRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup error
      }
      recognitionRef.current = null;
    };
  }, []);

  // Stop voice listening if user switches away from Search tab
  useEffect(() => {
    if (!isActive && isVoiceListening) {
      voiceCancelledRef.current = true;
      setIsVoiceListening(false);
      setVoiceLiveText('');
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, [isActive, isVoiceListening]);

  // Dynamic suggestions derived from playlists, watched history, favorites, followed channels & preferences
  const quickSuggestions = useMemo(() => {
    const scores = new Map<string, { label: string; score: number }>();

    const boost = (rawLabel: string, weight: number) => {
      const label = rawLabel.trim();
      if (!label || label.length < 3 || label.length > 34) return;
      const key = label.toLowerCase();
      if (STOP_WORDS.has(key)) return;
      const existing = scores.get(key);
      if (existing) {
        existing.score += weight;
      } else {
        scores.set(key, { label, score: weight });
      }
    };

    const ignoreCategory = (cat?: string) => {
      if (!cat) return true;
      const c = cat.toLowerCase().trim();
      return !c || c === 'youtube' || c === 'youtube video' || c === 'música' || c === 'musica' || c === 'geral';
    };

    history.slice(0, 30).forEach((item, idx) => {
      const recencyWeight = Math.max(1, 5 - Math.floor(idx / 6));
      if (item.track.artist && item.track.artist !== 'Canal' && item.track.artist !== 'Canal do YouTube') {
        boost(item.track.artist, recencyWeight * 1.6);
      }
      if (!ignoreCategory(item.track.category)) {
        boost(item.track.category, recencyWeight * 1.2);
      }
      extractKeywords(item.track.title).slice(0, 3).forEach((kw) => {
        boost(capitalizeWord(kw), recencyWeight * 0.9);
      });
    });

    playlists.forEach((pl) => {
      if (pl.title && pl.title.length >= 3 && pl.title.length <= 28) {
        boost(pl.title, 3.2);
      }
      pl.tracks.slice(0, 20).forEach((track) => {
        if (track.artist && track.artist !== 'Canal' && track.artist !== 'Canal do YouTube') {
          boost(track.artist, 2.2);
        }
        if (!ignoreCategory(track.category)) {
          boost(track.category, 1.5);
        }
        extractKeywords(track.title).slice(0, 2).forEach((kw) => {
          boost(capitalizeWord(kw), 1.1);
        });
      });
    });

    favorites.slice(0, 15).forEach((track) => {
      if (track.artist && track.artist !== 'Canal' && track.artist !== 'Canal do YouTube') {
        boost(track.artist, 1.8);
      }
      extractKeywords(track.title).slice(0, 2).forEach((kw) => {
        boost(capitalizeWord(kw), 0.8);
      });
    });

    followedChannels.slice(0, 10).forEach((ch) => {
      if (ch.name) boost(ch.name, 2.0);
    });

    if (contentTopic) {
      boost(contentTopic, 4.5);
      boost(`${contentTopic} novidades`, 2.4);
    }

    const ranked = Array.from(scores.values())
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.label);

    const unique: string[] = [];
    const seen = new Set<string>();
    for (const label of ranked) {
      const k = label.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      unique.push(label);
      if (unique.length >= 8) break;
    }

    if (unique.length >= 4) return unique;

    const fallbacks = contentTopic
      ? [`${contentTopic} novidades`, `${contentTopic} destaques`, `${contentTopic} dicas`, `${contentTopic} guia`]
      : ['Novidades', 'Podcasts', 'Lo-fi', 'Curiosidades', 'Humor'];

    for (const f of fallbacks) {
      const k = f.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(f);
      }
      if (unique.length >= 6) break;
    }

    return unique;
  }, [playlists, history, favorites, followedChannels, contentTopic]);

  const resetResults = useCallback(() => {
    requestIdRef.current += 1;
    nextTokenRef.current = null;
    loadingMoreRef.current = false;
    setSubmittedQuery('');
    setHasSearched(false);
    setSearchResults([]);
    setIsSearching(false);
    setIsLoadingMore(false);
    setHasMore(false);
    setLoadMoreError(false);
    setSearchError(false);
    showScrollTopRef.current = false;
    setShowScrollTop(false);
  }, []);

  const executeSearch = useCallback(
    async (rawQuery: string, filtersOverride?: SearchFilters) => {
      const cleaned = rawQuery.trim();
      if (!cleaned) {
        resetResults();
        return;
      }

      const activeFilters = filtersOverride || appliedFilters;
      const reqId = ++requestIdRef.current;

      nextTokenRef.current = null;
      loadingMoreRef.current = false;

      setSearchQuery(cleaned);
      setSubmittedQuery(cleaned);
      setHasSearched(true);
      setSearchResults([]);
      setIsSearching(true);
      setIsLoadingMore(false);
      setHasMore(false);
      setLoadMoreError(false);
      setSearchError(false);
      showScrollTopRef.current = false;
      setShowScrollTop(false);
      addRecentSearch(cleaned);
      inputRef.current?.blur();
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

      try {
        const res = await searchYouTubePaginated(cleaned, {
          type: activeFilters.type,
          year: activeFilters.year,
          sort: activeFilters.sort,
        });
        if (requestIdRef.current !== reqId) return;

        if (res.error && res.items.length === 0) {
          setSearchError(true);
          setSearchResults([]);
          setHasMore(false);
          nextTokenRef.current = null;
        } else {
          setSearchResults(dedupeById(res.items));
          nextTokenRef.current = res.nextToken;
          setHasMore(Boolean(res.hasMore && res.nextToken));
        }
      } catch {
        if (requestIdRef.current !== reqId) return;
        setSearchError(true);
        setSearchResults([]);
        setHasMore(false);
        nextTokenRef.current = null;
      } finally {
        if (requestIdRef.current === reqId) {
          setIsSearching(false);
        }
      }
    },
    [appliedFilters, addRecentSearch, resetResults, setSearchQuery]
  );

  const loadMoreResults = useCallback(async () => {
    if (
      loadingMoreRef.current ||
      !hasMore ||
      !nextTokenRef.current ||
      !submittedQuery ||
      isSearching
    ) {
      return;
    }

    const reqId = requestIdRef.current;
    const token = nextTokenRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError(false);

    try {
      const existingIds = searchResults.map((t) => t.id);
      const res = await searchYouTubePaginated(submittedQuery, {
        type: appliedFilters.type,
        year: appliedFilters.year,
        sort: appliedFilters.sort,
        continuation: token,
        excludeIds: existingIds,
      });

      if (requestIdRef.current !== reqId) return;

      if (res.error && res.items.length === 0) {
        setLoadMoreError(true);
        return;
      }

      if (res.items.length > 0) {
        setSearchResults((prev) => {
          const seen = new Set(prev.map((t) => t.id));
          const additions = res.items.filter((it) => it?.id && !seen.has(it.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }

      const nextTok = res.nextToken && res.nextToken !== token ? res.nextToken : null;
      nextTokenRef.current = nextTok;
      setHasMore(Boolean(res.hasMore && nextTok));
    } catch {
      if (requestIdRef.current !== reqId) return;
      setLoadMoreError(true);
    } finally {
      if (requestIdRef.current === reqId) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [appliedFilters, hasMore, isSearching, searchResults, submittedQuery]);

  const handleInputChange = (value: string) => {
    setSearchQuery(value);
    if (!value.trim()) {
      resetResults();
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    resetResults();
    inputRef.current?.focus();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch(searchQuery);
  };

  const handleSuggestionClick = (q: string) => {
    void executeSearch(q);
  };

  const stopVoiceSearch = () => {
    voiceCancelledRef.current = true;
    setIsVoiceListening(false);
    setVoiceLiveText('');
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore abort error
    }
    recognitionRef.current = null;
  };

  const handleVoiceToggle = () => {
    setVoiceError('');

    if (isVoiceListening && recognitionRef.current) {
      stopVoiceSearch();
      return;
    }

    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) {
      setVoiceError('Seu navegador não suporta busca por voz.');
      return;
    }

    voiceCancelledRef.current = false;
    voiceFinalRef.current = '';
    voiceLatestRef.current = '';
    setVoiceLiveText('');

    const rec = new SpeechRecognitionCtor();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setIsVoiceListening(true);
      setVoiceError('');
    };

    rec.onresult = (event: any) => {
      let finalChunk = '';
      let interimChunk = '';
      const results = event?.results;
      if (results) {
        for (let i = 0; i < results.length; i++) {
          const trecho = results[i]?.[0]?.transcript || '';
          if (results[i]?.isFinal) {
            finalChunk += trecho;
          } else {
            interimChunk += trecho;
          }
        }
      }
      const combined = `${finalChunk}${interimChunk}`.trim();
      voiceFinalRef.current = finalChunk.trim();
      voiceLatestRef.current = combined;
      if (combined) {
        setVoiceLiveText(combined);
        setSearchQuery(combined);
      }
    };

    rec.onerror = (event: { error?: string }) => {
      const errCode = event?.error || '';
      if (errCode === 'aborted' && voiceCancelledRef.current) return;
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        setVoiceError('Permita o microfone nas configurações do navegador pra usar a busca por voz.');
      } else if (errCode === 'no-speech') {
        setVoiceError('Não ouvi nada, tenta de novo.');
      } else if (errCode === 'audio-capture') {
        setVoiceError('Microfone não encontrado.');
      } else if (errCode && errCode !== 'aborted') {
        setVoiceError('Não foi possível usar a busca por voz agora.');
      }
      voiceCancelledRef.current = true;
      setIsVoiceListening(false);
      setVoiceLiveText('');
    };

    rec.onend = () => {
      recognitionRef.current = null;
      setIsVoiceListening(false);
      setVoiceLiveText('');
      if (voiceCancelledRef.current) return;
      const texto = (voiceFinalRef.current || voiceLatestRef.current).trim();
      if (texto) {
        void executeSearch(texto);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      recognitionRef.current = null;
      setIsVoiceListening(false);
      setVoiceError('Não foi possível iniciar o microfone.');
    }
  };

  const handleOpenFilterModal = () => {
    setDraftFilters(appliedFilters);
    setIsFilterModalOpen(true);
  };

  const handleApplyFilters = () => {
    const next = { ...draftFilters };
    setAppliedFilters(next);
    setIsFilterModalOpen(false);
    if (submittedQuery) {
      void executeSearch(submittedQuery, next);
    }
  };

  const handleClearFilters = () => {
    setDraftFilters(DEFAULT_FILTERS);
    setAppliedFilters(DEFAULT_FILTERS);
    setIsFilterModalOpen(false);
    if (submittedQuery) {
      void executeSearch(submittedQuery, DEFAULT_FILTERS);
    }
  };

  const handleResultCardClick = async (item: Track) => {
    if (item.itemType === 'channel') {
      openChannelModal(item.title || item.artist);
      return;
    }
    if (item.itemType === 'playlist' && item.playlistId) {
      if (loadingPlaylistId) return;
      setLoadingPlaylistId(item.playlistId);
      try {
        const tracks = await fetchYouTubePlaylistTracks(item.playlistId);
        if (tracks.length > 0) {
          playTrack(tracks[0], tracks);
        } else if (item.id && !item.id.startsWith('pl:')) {
          playTrack(item, [item]);
        }
      } finally {
        setLoadingPlaylistId(null);
      }
      return;
    }
    const playableVideos = searchResults.filter(
      (t) => !t.itemType || t.itemType === 'video'
    );
    playTrack(item, playableVideos.length > 0 ? playableVideos : searchResults);
  };

  const showResults = hasSearched && Boolean(submittedQuery);

  // Real infinite scroll sentinel (same pattern as HomeScreen: rootMargin 420px)
  useEffect(() => {
    if (!isActive || !showResults || isSearching || !hasMore || loadMoreError) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void loadMoreResults();
        }
      },
      { rootMargin: '420px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isActive, showResults, isSearching, hasMore, loadMoreError, loadMoreResults, searchResults.length]);

  // Sticky Scroll-to-Top button: appears after scrolling past a few videos (>320px),
  // STAYS visible continuously while scrolled down (loading/stopped), hides only near top (<=120px)
  useEffect(() => {
    if (!isActive || !showResults || isSearching || searchResults.length === 0) {
      showScrollTopRef.current = false;
      setShowScrollTop(false);
      return;
    }

    const updateVisibility = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (!showScrollTopRef.current && y > 320) {
        showScrollTopRef.current = true;
        setShowScrollTop(true);
      } else if (showScrollTopRef.current && y <= 120) {
        showScrollTopRef.current = false;
        setShowScrollTop(false);
      }
    };

    const onScroll = () => {
      if (scrollTopTickingRef.current) return;
      scrollTopTickingRef.current = true;
      window.requestAnimationFrame(() => {
        updateVisibility();
        scrollTopTickingRef.current = false;
      });
    };

    updateVisibility();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateVisibility, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateVisibility);
    };
  }, [isActive, showResults, isSearching, searchResults.length]);

  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const cardHover = isLight ? 'hover:border-slate-900/20' : 'hover:border-white/25';
  const skeletonBg = isLight ? 'bg-slate-900/10' : 'bg-white/10';
  const skeletonSoft = isLight ? 'bg-slate-900/5' : 'bg-white/5';
  const modalSurface = isLight
    ? 'bg-white/95 border-slate-900/10 text-slate-900'
    : 'bg-zinc-950/92 border-white/15 text-white';
  const chipInactive = isLight
    ? 'bg-slate-900/[0.04] border-slate-900/10 text-slate-700 hover:bg-slate-900/[0.08]'
    : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:bg-white/[0.12]';

  const renderSkeletonCard = (key: string) => (
    <div key={key} className="flex items-start gap-3 p-3 rounded-2xl glass-panel animate-pulse">
      <div className={`w-28 aspect-video rounded-xl shrink-0 ${skeletonBg}`} />
      <div className="flex-1 space-y-2 py-0.5">
        <div className={`h-3 rounded w-11/12 ${skeletonBg}`} />
        <div className={`h-3 rounded w-2/3 ${skeletonBg}`} />
        <div className={`h-2.5 rounded w-1/2 ${skeletonSoft}`} />
      </div>
    </div>
  );

  return (
    <div className="pb-36 pt-[calc(5.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-5 select-none">
      <FixedScreenHeader title="Pesquisar" isLight={isLight} isActive={isActive} />

      {/* Unified Search Bar */}
      <form onSubmit={handleSearchSubmit} className="space-y-1.5">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl glass-panel focus-within:ring-2 focus-within:ring-violet-500 transition-all">
          <Search className={`w-5 h-5 shrink-0 pointer-events-none ${mutedText}`} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Buscar vídeos, músicas ou link..."
            value={searchQuery}
            onChange={(e) => handleInputChange(e.target.value)}
            className={`flex-1 min-w-0 bg-transparent py-1 text-base focus:outline-none ${
              isLight ? 'text-slate-900 placeholder-slate-400' : 'text-white placeholder-zinc-500'
            }`}
          />
          <div className="flex items-center gap-1 shrink-0">
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className={`p-1.5 rounded-full ${mutedText} ${isLight ? 'hover:text-slate-900' : 'hover:text-white'}`}
                aria-label="Limpar busca"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            {speechSupported && (
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`p-2 rounded-xl transition-all ${
                  isVoiceListening
                    ? 'bg-rose-500 text-white animate-pulse shadow-md'
                    : isLight
                    ? 'bg-slate-900/5 hover:bg-slate-900/10 text-slate-700'
                    : 'bg-white/10 hover:bg-white/20 text-zinc-200'
                }`}
                title={isVoiceListening ? 'Parar escuta' : 'Pesquisa por voz'}
                aria-label={isVoiceListening ? 'Parar escuta' : 'Pesquisa por voz'}
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={!searchQuery.trim()}
              className={`p-2 rounded-xl transition-all active:scale-95 disabled:opacity-40 ${currentAccent.bgClass} text-white shadow-sm`}
              title="Buscar"
              aria-label="Buscar"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
        {isVoiceListening && (
          <p className="text-[11px] font-semibold px-1 text-rose-500 animate-pulse">
            Ouvindo... pode falar
          </p>
        )}
        {!isVoiceListening && voiceError && (
          <p className="text-[11px] px-1 text-rose-500">{voiceError}</p>
        )}
      </form>

      {/* Personalized Suggestions */}
      {!showResults && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {quickSuggestions.map((item) => (
            <button
              key={`sug-${item}`}
              type="button"
              onClick={() => handleSuggestionClick(item)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all ${
                isLight
                  ? 'bg-white/60 border-slate-900/10 text-slate-600 hover:text-slate-900'
                  : 'bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      )}

      {/* Recent Searches */}
      {!showResults && recentSearches.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${mutedText}`}>
              <Clock className="w-3.5 h-3.5" />
              Recentes
            </span>
            <button
              type="button"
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
                <span onClick={() => handleSuggestionClick(q)} className="cursor-pointer">
                  {q}
                </span>
                <button
                  type="button"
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
      {showResults ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                Resultados
              </span>
              {isSearching && (
                <span className={`text-[11px] font-mono animate-pulse ${currentAccent.textClass}`}>
                  Pesquisando...
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleOpenFilterModal}
              aria-label="Filtros da pesquisa"
              title="Filtros"
              className={`relative p-2 rounded-xl border transition-all active:scale-95 ${
                hasActiveFilters
                  ? `${currentAccent.bgClass} text-white border-transparent shadow-sm`
                  : isLight
                  ? 'bg-white/70 border-slate-900/10 text-slate-700 hover:bg-white'
                  : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:bg-white/[0.12]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>

          {isSearching ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => renderSkeletonCard(`init-sk-${n}`))}
            </div>
          ) : searchError ? (
            <div className="text-center py-12 space-y-3 glass-panel rounded-3xl p-6">
              <Search className={`w-9 h-9 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Não foi possível carregar os resultados</p>
              <button
                type="button"
                onClick={() => void executeSearch(submittedQuery)}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white ${currentAccent.bgClass} transition-transform active:scale-95`}
              >
                Tentar de novo
              </button>
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-2.5">
              {searchResults.map((track) => {
                const isChannel = track.itemType === 'channel';
                const isPlaylist = track.itemType === 'playlist';
                const timeAgo = (track.publishedAgo || track.ago || '').trim();
                const showDuration =
                  !isChannel &&
                  !isPlaylist &&
                  Boolean(track.durationFormatted) &&
                  track.durationFormatted !== '00:00';
                const metaLabel = isChannel
                  ? track.subscriberCount || 'Canal'
                  : isPlaylist
                  ? track.videoCount || 'Playlist'
                  : '';

                return (
                  <div
                    key={track.id}
                    onClick={() => void handleResultCardClick(track)}
                    className={`group flex items-start gap-3 p-3 rounded-2xl glass-panel cursor-pointer transition-colors ${cardHover} ${
                      loadingPlaylistId && loadingPlaylistId === track.playlistId ? 'opacity-70' : ''
                    }`}
                  >
                    {isChannel ? (
                      <div
                        className={`relative w-14 h-14 rounded-full overflow-hidden shrink-0 border flex items-center justify-center ${
                          isLight ? 'bg-slate-200 border-slate-900/10' : 'bg-white/10 border-white/15'
                        }`}
                      >
                        {track.thumbnail ? (
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className={`w-6 h-6 ${mutedText}`} />
                        )}
                      </div>
                    ) : (
                      <div
                        className={`relative w-28 aspect-video rounded-xl overflow-hidden shrink-0 shadow-sm border ${
                          isLight ? 'bg-slate-900/5 border-slate-900/10' : 'bg-white/5 border-white/10'
                        }`}
                      >
                        {track.thumbnail ? (
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                        <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          {isPlaylist ? (
                            <ListMusic className="w-5 h-5 text-white" />
                          ) : (
                            <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                          )}
                        </div>
                        {isPlaylist && (
                          <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-white flex items-center gap-0.5">
                            <ListMusic className="w-2.5 h-2.5" />
                            Playlist
                          </div>
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className={`text-sm font-semibold leading-snug break-words ${titleText}`}>
                        {track.title}
                      </p>

                      {isChannel ? (
                        <p className={`text-xs leading-snug ${mutedText}`}>{metaLabel}</p>
                      ) : isPlaylist ? (
                        <p className={`text-xs leading-snug break-words ${mutedText}`}>
                          <span>{track.artist}</span>
                          {metaLabel && (
                            <>
                              <span className="mx-1">·</span>
                              <span>{metaLabel}</span>
                            </>
                          )}
                        </p>
                      ) : (
                        <p className={`text-xs leading-snug break-words ${mutedText}`}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openChannelModal(track.artist);
                            }}
                            className="hover:underline text-left transition-colors"
                          >
                            {track.artist}
                          </button>
                          {showDuration && (
                            <>
                              <span className="mx-1">·</span>
                              <span className={track.isLive ? 'font-bold text-rose-500' : 'font-mono text-[11px]'}>
                                {track.durationFormatted}
                              </span>
                            </>
                          )}
                          {timeAgo && (
                            <>
                              <span className="mx-1">·</span>
                              <span>{timeAgo}</span>
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Loading skeletons for next page */}
              {isLoadingMore && (
                <div className="space-y-2.5 pt-0.5">
                  {[1, 2, 3].map((n) => renderSkeletonCard(`more-sk-${n}`))}
                </div>
              )}

              {/* Discreet retry button if fetching the next page failed */}
              {loadMoreError && !isLoadingMore && (
                <div className="py-4 text-center">
                  <button
                    type="button"
                    onClick={() => void loadMoreResults()}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95 ${
                      isLight
                        ? 'bg-white/70 border-slate-900/15 text-slate-700 hover:bg-white'
                        : 'bg-white/[0.06] border-white/15 text-zinc-200 hover:bg-white/[0.12]'
                    }`}
                  >
                    Tentar de novo
                  </button>
                </div>
              )}

              {/* Infinite scroll sentinel */}
              {hasMore && !loadMoreError && <div ref={loadMoreRef} className="h-6" />}
            </div>
          ) : (
            <div className="text-center py-12 space-y-2 glass-panel rounded-3xl p-6">
              <Search className={`w-9 h-9 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhum resultado</p>
            </div>
          )}
        </div>
      ) : recentSearches.length === 0 ? (
        <div className="text-center py-12 space-y-2 glass-panel rounded-3xl p-6">
          <Search className={`w-9 h-9 mx-auto ${mutedText}`} />
          <p className={`text-sm font-semibold ${titleText}`}>Pesquisar</p>
        </div>
      ) : null}

      {/* Voice Search Modal */}
      <VoiceSearchModal
        isOpen={isVoiceListening}
        liveText={voiceLiveText}
        onStop={stopVoiceSearch}
      />

      {/* Centered Search Filters Modal with Blurred Backdrop */}
      {isFilterModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xl animate-fade-in"
            onClick={() => setIsFilterModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm rounded-3xl border shadow-2xl p-5 space-y-5 animate-scale-up ${modalSurface}`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold tracking-tight">Filtros</h2>
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  aria-label="Fechar filtros"
                  className={`p-1.5 rounded-xl transition-colors ${mutedText} ${
                    isLight ? 'hover:bg-slate-900/5 hover:text-slate-900' : 'hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tipo */}
              <div className="space-y-2">
                <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>Tipo</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'video', label: 'Vídeo' },
                      { id: 'playlist', label: 'Playlist' },
                      { id: 'channel', label: 'Canal' },
                    ] as { id: SearchFilterType; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftFilters((prev) => ({ ...prev, type: opt.id }))}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                        draftFilters.type === opt.id
                          ? `${currentAccent.bgClass} text-white border-transparent shadow-sm`
                          : chipInactive
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ordenar */}
              <div className="space-y-2">
                <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>Ordenar</p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'relevance', label: 'Padrão' },
                      { id: 'newest', label: 'Recentes' },
                      { id: 'oldest', label: 'Antigos' },
                    ] as { id: SearchSortOption; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftFilters((prev) => ({ ...prev, sort: opt.id }))}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                        draftFilters.sort === opt.id
                          ? `${currentAccent.bgClass} text-white border-transparent shadow-sm`
                          : chipInactive
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ano */}
              <div className="space-y-2">
                <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>Ano</p>
                <select
                  value={draftFilters.year}
                  onChange={(e) => setDraftFilters((prev) => ({ ...prev, year: e.target.value }))}
                  className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-violet-500 ${
                    isLight
                      ? 'bg-slate-900/[0.03] border-slate-900/15 text-slate-900'
                      : 'bg-zinc-900 border-white/15 text-white'
                  }`}
                >
                  <option value="">Todos os anos</option>
                  {YEAR_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${chipInactive}`}
                >
                  Limpar filtros
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFilterModalOpen(false)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${chipInactive}`}
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyFilters}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm transition-transform active:scale-95 ${currentAccent.bgClass}`}
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Sticky Scroll-to-Top Button (appears after scrolling past a few videos, stays visible until back at top) */}
      {isActive &&
        showResults &&
        !isSearching &&
        searchResults.length > 0 &&
        createPortal(
          <button
            type="button"
            aria-label="Voltar ao topo"
            onClick={(e) => {
              e.stopPropagation();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            style={{
              opacity: showScrollTop ? 1 : 0,
              transform: showScrollTop ? 'scale(1)' : 'scale(0.88)',
              pointerEvents: showScrollTop ? 'auto' : 'none',
            }}
            className={`fixed right-5 z-[44] w-12 h-12 rounded-full bg-white text-slate-900 border border-slate-900/10 shadow-[0_10px_28px_rgba(0,0,0,0.32)] flex items-center justify-center transition-[opacity,transform] duration-200 active:scale-90 ${
              currentTrack
                ? 'bottom-[calc(10rem+env(safe-area-inset-bottom,0px))]'
                : 'bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))]'
            }`}
          >
            <ArrowUp className="w-5 h-5" />
          </button>,
          document.body
        )}
    </div>
  );
};
