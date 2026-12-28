import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAudio } from '../../context/AudioContext';
import { HomeSection, Track } from '../../types/player';
import { searchYouTubeOnline } from '../../utils/youtube';
import { isCapacitorNative } from '../../utils/native';
import { OblivionIcon } from '../common/OblivionIcon';
import { SmartThumbnail, prefetchThumbnails } from '../common/SmartThumbnail';
import {
  Play,
  Pause,
  Heart,
  Sparkles,
  RefreshCw,
  Radio,
} from 'lucide-react';

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dedupeTracks(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function readChannelCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem('oblivion_channel_counts_v1');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number') {
        out[key] = val;
      } else if (val && typeof val === 'object' && typeof (val as any).count === 'number') {
        out[String((val as any).name || key)] = (val as any).count;
      }
    }
    return out;
  } catch {
    return {};
  }
}

const NATIVE_OUTROS_QUERIES = [
  'tecnologia ciencia inovacao brasil',
  'historia misterios documentario brasil',
  'filosofia reflexao desenvolvimento pessoal brasil',
  'musica acustica instrumental relaxante',
  'cultura cinema series analise brasil',
  'biografias casos reais podcast brasil',
  'astronomia universo curiosidades brasil',
  'terror relatos historias brasil',
];

interface HomeScreenProps {
  isActive?: boolean;
}

const HomeScreenInner: React.FC<HomeScreenProps> = ({ isActive = true }) => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    isFavorite,
    toggleFavorite,
    favorites,
    history,
    followedChannels,
    recentSearches,
    currentAccent,
    openChannelModal,
    recommendedLatest,
    fetchRecommendedLatest,
    themeSettings,
    firebaseUser,
  } = useAudio();

  const topic = (themeSettings.contentTopic || '').trim();
  const uidKey = firebaseUser?.uid || 'guest';
  const cacheKey = `oblivion_home_recs_v2_${uidKey}_${topic.toLowerCase() || 'default'}`;

  const [sections, setSections] = useState<HomeSection[]>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.sections)) return parsed.sections;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [outrosVideos, setOutrosVideos] = useState<Track[]>(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.outros)) return parsed.outros;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [isLoading, setIsLoading] = useState<boolean>(sections.length === 0);
  const [isRefreshingManual, setIsRefreshingManual] = useState<boolean>(false);
  const [isLoadingMoreOutros, setIsLoadingMoreOutros] = useState<boolean>(false);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'forYou' | 'fromChannels' | 'live'>('all');
  const [headerVisible, setHeaderVisible] = useState<boolean>(true);

  const outrosPageRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollTickingRef = useRef(false);

  const signalsRef = useRef({
    topic,
    recentSearches,
    followedChannels,
    history,
    favorites,
  });
  signalsRef.current = {
    topic,
    recentSearches,
    followedChannels,
    history,
    favorites,
  };

  const shownIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const ids = new Set<string>();
    sections.forEach((s) => s.videos.forEach((v) => ids.add(v.id)));
    outrosVideos.forEach((v) => ids.add(v.id));
    shownIdsRef.current = ids;
  }, [sections, outrosVideos]);

  const loadRecommendations = useCallback(
    async (forceRefresh = false) => {
      const sig = signalsRef.current;
      const channelCounts = readChannelCounts();
      const followedNames = sig.followedChannels.map((c) => c.name).filter(Boolean);
      const recentQueries = sig.recentSearches.slice(0, 6);
      const historyLight = sig.history.slice(0, 25).map((h) => ({
        id: h.track.id,
        title: h.track.title,
        artist: h.track.artist,
      }));
      const favLight = sig.favorites.slice(0, 25).map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
      }));

      try {
        if (isCapacitorNative()) {
          const topCh =
            followedNames[0] ||
            Object.entries(channelCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
            historyLight[0]?.artist;

          const chQuery = topCh || 'canais recomendados brasil';
          const simQuery = topCh ? `canais parecidos com ${topCh} brasil` : 'podcasts brasil';

          const [chDirect, chSimilar, sono, psico, curios, cortes, humor, outrosInit, liveRaw] = await Promise.all([
            searchYouTubeOnline(chQuery, 8, { fast: true }),
            searchYouTubeOnline(simQuery, 8, { fast: true }),
            searchYouTubeOnline('sono relaxamento chuva lofi dormir brasil', 10, { fast: true }),
            searchYouTubeOnline('psicologia comportamento humano mente brasil', 10, { fast: true }),
            searchYouTubeOnline('curiosidades fatos interessantes ciencia brasil', 10, { fast: true }),
            searchYouTubeOnline('cortes de lives podcast brasil', 10, { fast: true }),
            searchYouTubeOnline('humor comedia stand up brasil', 10, { fast: true }),
            searchYouTubeOnline('podcasts historias brasil', 10, { fast: true }),
            searchYouTubeOnline(sig.topic ? `${sig.topic} ao vivo brasil` : 'ao vivo brasil', 12, { fast: true }),
          ]);

          const mergedChannels = dedupeTracks([...chDirect, ...chSimilar]);
          const used = new Set<string>();
          const takeUnique = (list: Track[], limit: number) => {
            const out: Track[] = [];
            for (const v of shuffleArray(list)) {
              if (!v?.id || used.has(v.id)) continue;
              used.add(v.id);
              out.push(v);
              if (out.length >= limit) break;
            }
            return out;
          };

          const forYou = takeUnique([...mergedChannels, ...curios, ...humor, ...psico], 14);
          const fromChannels = takeUnique(mergedChannels, 14);

          const built: HomeSection[] = [];
          if (forYou.length > 0) built.push({ key: 'forYou', title: 'Para você', videos: forYou });
          if (fromChannels.length > 0) built.push({ key: 'fromChannels', title: 'Dos seus canais', videos: fromChannels });

          const extraDefs = [
            { key: 'sonoRelax', title: 'Sono e relaxamento', list: sono },
            { key: 'psicologia', title: 'Psicologia', list: psico },
            { key: 'curiosidades', title: 'Curiosidades', list: curios },
            { key: 'cortesLives', title: 'Cortes de lives', list: cortes },
            { key: 'humor', title: 'Humor', list: humor },
          ];
          for (const d of shuffleArray(extraDefs)) {
            const videos = takeUnique(d.list, 10);
            if (videos.length > 0) built.push({ key: d.key, title: d.title, videos });
          }

          const liveOnly = dedupeTracks(liveRaw.filter((t) => t.isLive === true)).slice(0, 14);
          if (liveOnly.length > 0) built.push({ key: 'live', title: 'Ao vivo', videos: liveOnly });

          const outros = takeUnique(outrosInit, 10);
          outrosPageRef.current = 0;

          if (built.length > 0) {
            setSections(built);
            setOutrosVideos(outros);
            try {
              localStorage.setItem(cacheKey, JSON.stringify({ sections: built, outros }));
            } catch {
              // ignore
            }
          }
        } else {
          const res = await fetch('/api/recommendations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({
              contentTopic: sig.topic,
              recentSearches: recentQueries,
              followedChannels: followedNames,
              history: historyLight,
              favorites: favLight,
              channelCounts,
              refresh: forceRefresh,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const incomingSections: HomeSection[] = Array.isArray(data?.sections) ? data.sections : [];
            const incomingOutros: Track[] = Array.isArray(data?.outros) ? data.outros : [];
            const validSections = incomingSections.filter((s) => Array.isArray(s.videos) && s.videos.length > 0);
            outrosPageRef.current = 0;

            if (validSections.length > 0) {
              setSections(validSections);
              setOutrosVideos(incomingOutros);
              try {
                localStorage.setItem(
                  cacheKey,
                  JSON.stringify({ sections: validSections, outros: incomingOutros })
                );
              } catch {
                // ignore
              }
            }
          }
        }
      } catch {
        // keep cached recommendations
      } finally {
        setIsLoading(false);
        setIsRefreshingManual(false);
      }
    },
    [cacheKey]
  );

  const loadMoreOutros = useCallback(async () => {
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setIsLoadingMoreOutros(true);

    const page = outrosPageRef.current;
    outrosPageRef.current += 1;
    const sig = signalsRef.current;

    try {
      let incoming: Track[] = [];
      if (isCapacitorNative()) {
        const q = NATIVE_OUTROS_QUERIES[page % NATIVE_OUTROS_QUERIES.length];
        const fetched = await searchYouTubeOnline(q, 12, { fast: true });
        incoming = shuffleArray(fetched).filter((v) => !shownIdsRef.current.has(v.id)).slice(0, 8);
      } else {
        const res = await fetch('/api/recommendations-more', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({
            page,
            contentTopic: sig.topic,
            recentSearches: sig.recentSearches.slice(0, 4),
            excludeIds: Array.from(shownIdsRef.current),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          incoming = Array.isArray(data?.videos) ? data.videos : [];
        }
      }

      if (incoming.length > 0) {
        setOutrosVideos((prev) => dedupeTracks([...prev, ...incoming]));
      }
    } catch {
      // silent continuous-scroll error handling
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMoreOutros(false);
    }
  }, []);

  // Load cache + fetch fresh recommendations when topic or account changes
  useEffect(() => {
    setSelectedFilter('all');
    let hasCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.sections) && parsed.sections.length > 0) {
          setSections(parsed.sections);
          setOutrosVideos(Array.isArray(parsed?.outros) ? parsed.outros : []);
          hasCache = true;
        }
      }
    } catch {
      // ignore
    }
    if (!hasCache) {
      setIsLoading(true);
      loadRecommendations(false);
      fetchRecommendedLatest(false);
    } else {
      setIsLoading(false);
    }
  }, [cacheKey, loadRecommendations, fetchRecommendedLatest]);

  // YouTube-style collapsible header on HomeScreen only
  useEffect(() => {
    if (!isActive) return;
    const LIMIAR_ESCONDER = 8;
    const LIMIAR_MOSTRAR = 4;
    const getScrollY = () => window.scrollY || document.documentElement.scrollTop || 0;
    lastScrollYRef.current = getScrollY();

    const onScroll = () => {
      if (scrollTickingRef.current) return;
      scrollTickingRef.current = true;
      window.requestAnimationFrame(() => {
        const y = getScrollY();
        const alturaCabecalho = headerRef.current?.offsetHeight || 120;
        if (y <= alturaCabecalho) {
          setHeaderVisible(true);
        } else if (y - lastScrollYRef.current > LIMIAR_ESCONDER) {
          setHeaderVisible(false);
        } else if (lastScrollYRef.current - y > LIMIAR_MOSTRAR) {
          setHeaderVisible(true);
        }
        lastScrollYRef.current = y;
        scrollTickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isActive]);

  // Manual refresh ONLY when tapping the Refresh button on Home header
  useEffect(() => {
    const onRefresh = () => {
      setHeaderVisible(true);
      setIsRefreshingManual(true);
      loadRecommendations(true);
      fetchRecommendedLatest(true);
    };
    const onScrollTop = () => {
      setHeaderVisible(true);
    };
    window.addEventListener('oblivion-refresh-home', onRefresh);
    window.addEventListener('oblivion-home-scroll-top', onScrollTop);
    return () => {
      window.removeEventListener('oblivion-refresh-home', onRefresh);
      window.removeEventListener('oblivion-home-scroll-top', onScrollTop);
    };
  }, [loadRecommendations, fetchRecommendedLatest]);

  // Continuous loading observer for "Outros"
  useEffect(() => {
    if (!isActive || selectedFilter !== 'all') return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isLoading) {
          loadMoreOutros();
        }
      },
      { rootMargin: '420px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isActive, selectedFilter, isLoading, loadMoreOutros, outrosVideos.length]);

  const forYouTracks = useMemo(() => {
    return dedupeTracks(sections.find((s) => s.key === 'forYou')?.videos || []);
  }, [sections]);

  const fromChannelsTracks = useMemo(() => {
    return dedupeTracks(sections.find((s) => s.key === 'fromChannels')?.videos || []);
  }, [sections]);

  const liveTracks = useMemo(() => {
    const sectionLive = sections.find((s) => s.key === 'live')?.videos || [];
    const fromAllSections = sections.flatMap((s) => s.videos).filter((v) => v.isLive === true);
    const fromOutros = outrosVideos.filter((v) => v.isLive === true);
    return dedupeTracks([...sectionLive, ...fromAllSections, ...fromOutros]);
  }, [sections, outrosVideos]);

  const categorySections = useMemo(
    () =>
      sections.filter(
        (s) => s.key !== 'forYou' && s.key !== 'fromChannels' && s.key !== 'live' && s.videos.length > 0
      ),
    [sections]
  );

  const heroTrack: Track | null =
    recommendedLatest || forYouTracks[0] || fromChannelsTracks[0] || null;
  const isHeroPlaying = Boolean(heroTrack && currentTrack?.id === heroTrack.id && isPlaying);

  // Intelligently prefetch upcoming covers for Para você, Dos seus canais & Outros during idle time
  useEffect(() => {
    if (!isActive) return;
    const queue = [
      ...forYouTracks.slice(4),
      ...fromChannelsTracks.slice(4),
      ...outrosVideos.slice(0, 8),
      ...categorySections.flatMap((s) => s.videos.slice(0, 4)),
    ];
    if (queue.length === 0) return;

    const run = () => prefetchThumbnails(queue, 'medium');
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(run, { timeout: 1200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 250);
    return () => window.clearTimeout(timer);
  }, [isActive, forYouTracks, fromChannelsTracks, outrosVideos, categorySections]);

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const skeletonBg = isLight ? 'bg-slate-900/10' : 'bg-white/10';
  const skeletonSoft = isLight ? 'bg-slate-900/5' : 'bg-white/5';

  const renderTrackCard = (track: Track, list: Track[], keyPrefix: string, wide = false, priority = false) => (
    <div
      key={`${keyPrefix}-${track.id}`}
      className={`${
        wide ? 'w-full cv-auto' : 'w-56 sm:w-64 shrink-0'
      } p-2.5 rounded-3xl glass-panel space-y-2.5 transition-transform hover:scale-[1.01]`}
    >
      <div
        onClick={() => playTrack(track, list)}
        className={`relative w-full aspect-video rounded-2xl overflow-hidden cursor-pointer border ${
          isLight ? 'border-slate-900/10' : 'border-white/10'
        }`}
      >
        <SmartThumbnail
          src={track.thumbnail}
          highResSrc={track.highResThumbnail}
          videoId={track.id}
          alt={track.title}
          size="medium"
          priority={priority}
          loading={priority ? 'eager' : 'lazy'}
          className="w-full h-full object-cover"
        />
        {wide && track.isLive ? (
          <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-rose-600/95 backdrop-blur-md text-[10px] font-bold uppercase tracking-wide text-white border border-white/20 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            AO VIVO
          </div>
        ) : wide && track.durationFormatted ? (
          <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/75 backdrop-blur-md text-[10px] font-mono font-bold text-white border border-white/15">
            {track.durationFormatted}
          </div>
        ) : null}
      </div>
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div className="min-w-0 flex-1">
          <p
            onClick={() => playTrack(track, list)}
            className={`${wide ? 'text-sm line-clamp-2' : 'text-xs truncate'} font-bold cursor-pointer ${titleText}`}
          >
            {track.title}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openChannelModal(track.artist);
            }}
            className={`${wide ? 'text-xs mt-0.5' : 'text-[11px]'} truncate hover:underline text-left block w-full ${mutedText}`}
          >
            {track.artist}
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(track);
          }}
          className={`p-1.5 rounded-lg shrink-0 ${
            isFavorite(track.id) ? 'text-rose-500' : mutedText
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500' : ''}`} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full pb-36 pt-[calc(8.25rem+env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 space-y-6 select-none">
      {/* Home-only Collapsible Header with the exact same iOS blur gradient layer (no divider line) */}
      {isActive && createPortal(
        <header
          ref={headerRef}
          className="app-fixed-header app-home-collapsible-header select-none"
          style={{
            transform: headerVisible ? 'translateY(0)' : 'translateY(-100%)',
          }}
        >
          <div className="app-fixed-header-inner w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 space-y-3">
            <div className="flex items-center justify-between">
              <div className="app-fixed-header-item flex items-center gap-3">
                <OblivionIcon size={26} />
                <h1 className={`text-xl font-bold tracking-tight font-sans ${titleText}`}>
                  Oblivion
                </h1>
              </div>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('oblivion-refresh-home'))}
                aria-label="Atualizar"
                className="app-fixed-header-item liquid-glass-btn min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshingManual ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Filter Pills: Todos, Para você, Dos seus canais, Ao vivo */}
            <div className="app-fixed-header-item flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setSelectedFilter('all');
                  setHeaderVisible(true);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 ${
                  selectedFilter === 'all' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFilter('forYou');
                  setHeaderVisible(true);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 ${
                  selectedFilter === 'forYou' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                }`}
              >
                Para você
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFilter('fromChannels');
                  setHeaderVisible(true);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 ${
                  selectedFilter === 'fromChannels' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                }`}
              >
                Dos seus canais
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFilter('live');
                  setHeaderVisible(true);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 ${
                  selectedFilter === 'live' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                }`}
              >
                Ao vivo
              </button>
            </div>
          </div>
        </header>,
        document.body
      )}

      {/* Compact Hero "Recentes" Card (only in Todos) */}
      {selectedFilter === 'all' && (isLoading && !heroTrack ? (
        <div className="relative overflow-hidden rounded-3xl glass-panel p-4 animate-pulse">
          <div className="flex items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className={`w-16 h-16 rounded-2xl shrink-0 ${skeletonBg}`} />
              <div className="min-w-0 flex-1 space-y-2">
                <div className={`h-2.5 w-20 rounded ${skeletonSoft}`} />
                <div className={`h-3.5 w-4/5 rounded ${skeletonBg}`} />
                <div className={`h-3 w-1/2 rounded ${skeletonSoft}`} />
              </div>
            </div>
            <div className={`w-16 h-9 rounded-2xl shrink-0 ${skeletonBg}`} />
          </div>
        </div>
      ) : heroTrack ? (
        <div className="relative overflow-hidden rounded-3xl glass-panel p-4 group">
          <div
            className={`absolute -right-10 -bottom-10 w-40 h-40 rounded-full ${currentAccent.bgClass} opacity-20 filter blur-3xl pointer-events-none`}
          />

          <div className="relative z-10 flex items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div
                className={`relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-lg border ${
                  isLight ? 'border-slate-900/10' : 'border-white/10'
                }`}
              >
                <SmartThumbnail
                  src={heroTrack.thumbnail}
                  highResSrc={heroTrack.highResThumbnail}
                  videoId={heroTrack.id}
                  alt={heroTrack.title}
                  size="small"
                  priority
                  loading="eager"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (currentTrack?.id === heroTrack.id) {
                      togglePlayPause();
                    } else {
                      playTrack(heroTrack, [heroTrack, ...forYouTracks]);
                    }
                  }}
                  className={`absolute inset-0 bg-black/45 flex items-center justify-center text-white transition-opacity ${
                    isHeroPlaying ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                  }`}
                >
                  {isHeroPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate">
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${currentAccent.textClass}`}>
                    Recentes
                  </span>
                  {heroTrack.publishedAgo && (
                    <span className={`text-[10px] font-medium truncate ${mutedText}`}>
                      · {heroTrack.publishedAgo}
                    </span>
                  )}
                </div>
                <h2
                  onClick={() => playTrack(heroTrack, [heroTrack, ...forYouTracks])}
                  className={`text-sm font-bold truncate mt-0.5 cursor-pointer ${titleText}`}
                >
                  {heroTrack.title}
                </h2>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openChannelModal(heroTrack.artist);
                  }}
                  className={`text-xs truncate hover:underline text-left block w-full ${mutedText}`}
                >
                  {heroTrack.artist}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (currentTrack?.id === heroTrack.id) {
                  togglePlayPause();
                } else {
                  playTrack(heroTrack, [heroTrack, ...forYouTracks]);
                }
              }}
              className="liquid-glass-btn-active px-4 py-2.5 rounded-full font-bold text-xs shrink-0 transition-transform active:scale-95"
            >
              {isHeroPlaying ? 'Tocando' : 'Ouvir'}
            </button>
          </div>
        </div>
      ) : null)}

      {/* VIEW: "Para você" */}
      {selectedFilter === 'forYou' && (
        <section className="space-y-3">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Sparkles className={`w-4 h-4 ${currentAccent.textClass}`} />
            Para você
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {forYouTracks.map((track, idx) => renderTrackCard(track, forYouTracks, 'fy-list', true, idx < 6))}
          </div>
        </section>
      )}

      {/* VIEW: "Dos seus canais" (subscribed + similar channels merged) */}
      {selectedFilter === 'fromChannels' && (
        <section className="space-y-3">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Radio className={`w-4 h-4 ${currentAccent.textClass}`} />
            Dos seus canais
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {fromChannelsTracks.map((track, idx) =>
              renderTrackCard(track, fromChannelsTracks, 'ch-list', true, idx < 6)
            )}
          </div>
        </section>
      )}

      {/* VIEW: "Ao vivo" (real live streams only) */}
      {selectedFilter === 'live' && (
        <section className="space-y-3">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Radio className="w-4 h-4 text-rose-500" />
            Ao vivo
          </h2>
          {isLoading && liveTracks.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={`sk-live-${i}`} className="p-2.5 rounded-3xl glass-panel space-y-2.5 animate-pulse">
                  <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                  <div className={`h-3.5 w-3/4 rounded ${skeletonBg}`} />
                </div>
              ))}
            </div>
          ) : liveTracks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {liveTracks.map((track, idx) =>
                renderTrackCard(track, liveTracks, 'live-list', true, idx < 6)
              )}
            </div>
          ) : (
            <div className="text-center py-12 glass-panel rounded-3xl p-6 space-y-2">
              <Radio className={`w-8 h-8 mx-auto ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>Nenhuma transmissão ao vivo no momento</p>
            </div>
          )}
        </section>
      )}

      {/* VIEW: "Todos" */}
      {selectedFilter === 'all' && (
        <>
          {/* 1. Para você */}
          <section className="space-y-3">
            <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
              <Sparkles className={`w-4 h-4 ${currentAccent.textClass}`} />
              Para você
            </h2>

            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
              {isLoading && forYouTracks.length === 0
                ? [1, 2, 3].map((i) => (
                    <div
                      key={`sk-fy-${i}`}
                      className="w-56 shrink-0 p-2.5 rounded-3xl glass-panel space-y-2.5 animate-pulse"
                    >
                      <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                      <div className="space-y-1.5">
                        <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                        <div className={`h-2.5 w-3/5 rounded ${skeletonSoft}`} />
                      </div>
                    </div>
                  ))
                : forYouTracks.map((track, idx) => renderTrackCard(track, forYouTracks, 'fy', false, idx < 5))}
            </div>
          </section>

          {/* 2. Dos seus canais (includes subscribed + similar channels) */}
          {(isLoading || fromChannelsTracks.length > 0) && (
            <section className="space-y-3">
              <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
                <Radio className={`w-4 h-4 ${currentAccent.textClass}`} />
                Dos seus canais
              </h2>

              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {isLoading && fromChannelsTracks.length === 0
                  ? [1, 2, 3].map((i) => (
                      <div
                        key={`sk-ch-${i}`}
                        className="w-56 shrink-0 p-2.5 rounded-3xl glass-panel space-y-2.5 animate-pulse"
                      >
                        <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                        <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                      </div>
                    ))
                  : fromChannelsTracks.map((track, idx) =>
                      renderTrackCard(track, fromChannelsTracks, 'ch', false, idx < 5)
                    )}
              </div>
            </section>
          )}

          {/* 3. Varied Recommendation Categories (Sono e relaxamento, Psicologia, Curiosidades, Cortes de lives, Humor, etc.) */}
          {categorySections.map((sec) => (
            <section key={sec.key} className="space-y-3">
              <h2 className={`text-xs font-bold uppercase tracking-widest ${titleText}`}>
                {sec.title}
              </h2>

              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {sec.videos.map((track) => renderTrackCard(track, sec.videos, sec.key))}
              </div>
            </section>
          ))}

          {/* Skeletons during initial empty load */}
          {isLoading && categorySections.length === 0 && (
            <div className="space-y-5">
              {[1, 2].map((s) => (
                <div key={`sk-sec-${s}`} className="space-y-3 animate-pulse">
                  <div className={`h-3 w-32 rounded ${skeletonBg}`} />
                  <div className="flex gap-3.5 overflow-hidden">
                    {[1, 2].map((c) => (
                      <div key={`sk-card-${s}-${c}`} className="w-56 shrink-0 p-2.5 rounded-3xl glass-panel space-y-2">
                        <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                        <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4. "Outros" — Title only + automatic continuous loading */}
          <section className="space-y-3 pt-2">
            <h2 className={`text-xs font-bold uppercase tracking-widest ${titleText}`}>
              Outros
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {outrosVideos.map((track) =>
                renderTrackCard(track, outrosVideos, 'outros', true)
              )}
              {isLoadingMoreOutros && (
                <div className="p-2.5 rounded-3xl glass-panel space-y-2.5 animate-pulse">
                  <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                  <div className={`h-3.5 w-3/4 rounded ${skeletonBg}`} />
                  <div className={`h-3 w-1/2 rounded ${skeletonSoft}`} />
                </div>
              )}
            </div>

            <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
          </section>
        </>
      )}
    </div>
  );
};

export const HomeScreen = React.memo(HomeScreenInner);
