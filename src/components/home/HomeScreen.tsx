import React, { useState, useEffect, useMemo } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track } from '../../types/player';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { ShareModal } from '../modals/ShareModal';
import { OblivionIcon } from '../common/OblivionIcon';
import {
  Play,
  Pause,
  Flame,
  Heart,
  BookOpen,
  Radio,
  Loader2,
  RefreshCw,
  Skull,
  Tv,
  Moon,
} from 'lucide-react';

export const HomeScreen: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    isFavorite,
    toggleFavorite,
    currentAccent,
    openChannelModal,
    homeOverviewData,
    isHomeLoaded,
    fetchHomeOverview,
    recommendedLatest,
    isRecommendedLatestLoading,
    fetchRecommendedLatest,
    themeSettings,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';

  const [modalPlaylistTrack, setModalPlaylistTrack] = useState<Track | null>(null);
  const [modalShareTrack, setModalShareTrack] = useState<Track | null>(null);
  const [refreshSeed, setRefreshSeed] = useState<number>(0);
  const [showRefreshToast, setShowRefreshToast] = useState<boolean>(false);
  const [isRefreshingManual, setIsRefreshingManual] = useState<boolean>(false);

  // Infinite Scroll state for "Outros" category
  const [outrosPage, setOutrosPage] = useState<number>(1);
  const [outrosItems, setOutrosItems] = useState<Track[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  // Fetch home overview and latest upload from most-watched channel on mount
  useEffect(() => {
    fetchHomeOverview();
    fetchRecommendedLatest();
  }, [fetchHomeOverview, fetchRecommendedLatest]);

  // Handle Home tab refresh event (only place where suggestions refresh)
  useEffect(() => {
    const handleHomeRefresh = async () => {
      setIsRefreshingManual(true);
      setRefreshSeed((prev) => prev + 1);
      await Promise.all([fetchHomeOverview(true), fetchRecommendedLatest(true)]);
      setIsRefreshingManual(false);
      setShowRefreshToast(true);
      setTimeout(() => setShowRefreshToast(false), 2000);
    };

    window.addEventListener('oblivion-refresh-home', handleHomeRefresh);
    return () => window.removeEventListener('oblivion-refresh-home', handleHomeRefresh);
  }, [fetchHomeOverview, fetchRecommendedLatest]);

  // Deterministic shuffle with seed offset (does NOT depend on playback history)
  const shuffleWithSeed = <T,>(arr: T[], seed: number): T[] => {
    const array = [...arr];
    if (seed === 0) return array;
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor((i + seed * 7) % array.length);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  };

  // Memoize recommendation sections strictly from homeOverviewData & refreshSeed
  // so selecting or playing a track NEVER alters suggestions on the Home screen.
  const {
    musicRecs,
    terrorRecs,
    humorLivesRecs,
    storiesRecs,
    relaxationRecs,
    outrosPool,
  } = useMemo(() => {
    const paraVoceServer = homeOverviewData?.paraVoce || [];
    const topBrasilServer = homeOverviewData?.sections?.topBrasil || [];
    const terrorServer = homeOverviewData?.sections?.terror || [];
    const humorLivesServer = homeOverviewData?.sections?.humorLives || [];
    const podcastServer = homeOverviewData?.sections?.podcast || [];
    const relaxServer = homeOverviewData?.sections?.relax || [];
    const sertanejoServer = homeOverviewData?.sections?.sertanejo || [];
    const popHitsServer = homeOverviewData?.sections?.popHits || [];

    const dedupe = (list: Track[]) => Array.from(new Map(list.map((t) => [t.id, t])).values());

    const music = dedupe(
      shuffleWithSeed(
        [...paraVoceServer, ...topBrasilServer, ...sertanejoServer, ...popHitsServer],
        refreshSeed
      )
    );
    const terror = dedupe(shuffleWithSeed(terrorServer, refreshSeed + 1));
    const humorLives = dedupe(shuffleWithSeed(humorLivesServer, refreshSeed + 2));
    const stories = dedupe(shuffleWithSeed(podcastServer, refreshSeed + 3));
    const relaxation = dedupe(shuffleWithSeed(relaxServer, refreshSeed + 4));

    const allMixed = dedupe(
      shuffleWithSeed(
        [
          ...paraVoceServer,
          ...topBrasilServer,
          ...terrorServer,
          ...humorLivesServer,
          ...podcastServer,
          ...relaxServer,
          ...sertanejoServer,
          ...popHitsServer,
        ],
        refreshSeed + 10
      )
    );

    return {
      musicRecs: music,
      terrorRecs: terror,
      humorLivesRecs: humorLives,
      storiesRecs: stories,
      relaxationRecs: relaxation,
      outrosPool: allMixed,
    };
  }, [homeOverviewData, refreshSeed]);

  useEffect(() => {
    setOutrosItems(outrosPool);
    setOutrosPage(1);
  }, [outrosPool]);

  const loadMoreOutros = () => {
    setIsLoadingMore(true);
    setTimeout(() => {
      const nextPage = outrosPage + 1;
      const extraItems: Track[] = outrosPool.map((t, idx) => ({
        ...t,
        id: t.id,
        playsCount: (t.playsCount || 50000) + nextPage * 1234,
        tags: [...(t.tags || []), `p-${nextPage}-${idx}`],
      }));
      const shuffledExtra = shuffleWithSeed(extraItems, nextPage * 5);
      setOutrosItems((prev) => [...prev, ...shuffledExtra]);
      setOutrosPage(nextPage);
      setIsLoadingMore(false);
    }, 350);
  };

  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const secondaryText = isLight ? 'text-slate-600' : 'text-zinc-300';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const skeletonBg = isLight ? 'bg-slate-900/10' : 'bg-white/10';
  const skeletonBgSoft = isLight ? 'bg-slate-900/5' : 'bg-white/5';
  const cardBorderHover = isLight
    ? 'hover:border-slate-900/20'
    : 'hover:border-white/25';

  const isRecommendedPlaying = Boolean(
    recommendedLatest && currentTrack?.id === recommendedLatest.id && isPlaying
  );

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-7 animate-fade-in select-none">
      {/* Top Header */}
      <div
        className={`flex items-center justify-between border-b pb-3.5 ${
          isLight ? 'border-slate-900/10' : 'border-white/10'
        }`}
      >
        <div className="flex items-center gap-3">
          <OblivionIcon size={26} />
          <h1 className={`text-xl font-bold tracking-tight font-sans ${titleText}`}>
            Oblivion
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {showRefreshToast && (
            <span
              className={`text-xs font-semibold px-3 py-1.5 rounded-full animate-fade-in backdrop-blur-xl border ${
                isLight
                  ? 'text-violet-700 bg-violet-100/80 border-violet-300/60'
                  : 'text-violet-300 bg-violet-950/60 border-violet-700/40'
              }`}
            >
              Atualizado
            </span>
          )}

          <button
            onClick={() => window.dispatchEvent(new CustomEvent('oblivion-refresh-home'))}
            aria-label="Atualizar página inicial"
            title="Atualizar página inicial"
            className={`min-w-[44px] min-h-[44px] rounded-2xl glass-panel flex items-center justify-center transition-transform active:scale-90 ${secondaryText} ${cardBorderHover}`}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingManual ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Hero Recommendation Box (Exact dimensions/style of original "Continuar Ouvindo") */}
      {isRecommendedLatestLoading && !recommendedLatest ? (
        <div className="relative overflow-hidden rounded-3xl glass-panel p-5 animate-pulse">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div className={`w-16 h-16 rounded-2xl shrink-0 ${skeletonBg}`} />
              <div className="min-w-0 flex-1 space-y-2">
                <div className={`h-2.5 w-24 rounded ${skeletonBgSoft}`} />
                <div className={`h-3.5 w-4/5 rounded ${skeletonBg}`} />
                <div className={`h-3 w-1/2 rounded ${skeletonBgSoft}`} />
              </div>
            </div>
            <div className={`w-16 h-9 rounded-2xl shrink-0 ${skeletonBg}`} />
          </div>
        </div>
      ) : recommendedLatest ? (
        <div className="relative overflow-hidden rounded-3xl glass-panel p-5 group">
          <div className={`absolute -right-10 -bottom-10 w-44 h-44 rounded-full ${currentAccent.bgClass} opacity-20 filter blur-3xl pointer-events-none`} />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div
                className={`relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-lg border ${
                  isLight ? 'border-slate-900/10' : 'border-white/10'
                }`}
              >
                <img
                  src={recommendedLatest.thumbnail}
                  alt={recommendedLatest.title}
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={() => {
                    if (currentTrack?.id === recommendedLatest.id) {
                      togglePlayPause();
                    } else {
                      playTrack(recommendedLatest, [recommendedLatest, ...musicRecs]);
                    }
                  }}
                  className={`absolute inset-0 bg-black/45 flex items-center justify-center text-white transition-opacity ${
                    isRecommendedPlaying ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                  }`}
                >
                  {isRecommendedPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate">
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${currentAccent.textClass}`}>
                    Recentes
                  </span>
                  {recommendedLatest.publishedAgo && (
                    <span className={`text-[10px] font-medium truncate ${mutedText}`}>
                      · {recommendedLatest.publishedAgo}
                    </span>
                  )}
                </div>
                <h3
                  onClick={() => playTrack(recommendedLatest, [recommendedLatest, ...musicRecs])}
                  className={`text-sm font-bold truncate mt-0.5 cursor-pointer ${titleText}`}
                >
                  {recommendedLatest.title}
                </h3>
                <button
                  onClick={() => openChannelModal(recommendedLatest.artist)}
                  className={`text-xs truncate hover:underline text-left block w-full ${mutedText}`}
                >
                  {recommendedLatest.artist}
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                if (currentTrack?.id === recommendedLatest.id) {
                  togglePlayPause();
                } else {
                  playTrack(recommendedLatest, [recommendedLatest, ...musicRecs]);
                }
              }}
              className={`px-4 py-2.5 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} shadow-lg shrink-0 transition-transform active:scale-95`}
            >
              {isRecommendedPlaying ? 'Tocando' : 'Ouvir'}
            </button>
          </div>
        </div>
      ) : null}

      {/* SECTION 1: SUGESTÕES (16:9 widescreen cards, matching PiP format) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Flame className="w-4 h-4 text-rose-500" />
            Sugestões
          </h2>
        </div>

        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
          {!isHomeLoaded || musicRecs.length === 0 ? (
            [1, 2, 3].map((i) => (
              <div
                key={`skeleton-sugestao-${i}`}
                className="w-56 shrink-0 p-2.5 rounded-3xl glass-panel space-y-2.5 animate-pulse"
              >
                <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                <div className="space-y-1.5 px-0.5">
                  <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                  <div className={`h-2.5 w-3/5 rounded ${skeletonBgSoft}`} />
                </div>
              </div>
            ))
          ) : (
            musicRecs.map((track) => (
              <div
                key={`trending-${track.id}`}
                className={`w-56 shrink-0 group space-y-2.5 p-2.5 rounded-3xl glass-panel transition-all hover:scale-[1.01] ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, musicRecs)}
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden shadow-md border cursor-pointer ${
                    isLight ? 'border-slate-900/10' : 'border-white/10'
                  }`}
                >
                  <img
                    src={track.highResThumbnail || track.thumbnail}
                    alt={track.title}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== track.thumbnail) img.src = track.thumbnail;
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <div className={`p-2.5 rounded-full ${currentAccent.bgClass} text-white shadow-xl`}>
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                </div>
                <div className="px-0.5">
                  <p
                    onClick={() => playTrack(track, musicRecs)}
                    className={`text-xs font-bold truncate cursor-pointer ${titleText}`}
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className={`text-[11px] truncate mt-0.5 hover:underline text-left block w-full ${mutedText}`}
                  >
                    {track.artist}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 2: TERROR & CREEPYPASTAS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Skull className="w-4 h-4 text-purple-400" />
            Terror & Creepypastas
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!isHomeLoaded || terrorRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-terror-${i}`}
                className="p-3 rounded-2xl glass-panel space-y-2 animate-pulse"
              >
                <div className={`w-full aspect-video rounded-xl ${skeletonBg}`} />
                <div className="space-y-1.5">
                  <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                  <div className={`h-2.5 w-1/2 rounded ${skeletonBgSoft}`} />
                </div>
              </div>
            ))
          ) : (
            terrorRecs.slice(0, 4).map((track) => (
              <div
                key={`terror-${track.id}`}
                className={`p-3 rounded-2xl glass-panel space-y-2 transition-all hover:scale-[1.01] ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, terrorRecs)}
                  className={`relative w-full aspect-video rounded-xl overflow-hidden border cursor-pointer ${
                    isLight ? 'border-slate-900/10' : 'border-white/10'
                  }`}
                >
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Play className="w-5 h-5 text-white fill-current" />
                  </div>
                </div>
                <div>
                  <p
                    onClick={() => playTrack(track, terrorRecs)}
                    className={`text-xs font-bold truncate cursor-pointer ${titleText}`}
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className={`text-[11px] truncate hover:underline text-left block w-full ${mutedText}`}
                  >
                    {track.artist}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 3: HUMOR & LIVES */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Tv className="w-4 h-4 text-amber-400" />
            Humor & Lives
          </h2>
        </div>

        <div className="space-y-2.5">
          {!isHomeLoaded || humorLivesRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-humor-${i}`}
                className="p-3.5 rounded-2xl glass-panel flex items-center justify-between animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className={`w-24 aspect-video rounded-xl shrink-0 ${skeletonBg}`} />
                  <div className="space-y-2 flex-1 min-w-0 pr-4">
                    <div className={`h-3 w-3/4 rounded ${skeletonBg}`} />
                    <div className={`h-2.5 w-1/2 rounded ${skeletonBgSoft}`} />
                  </div>
                </div>
                <div className={`w-10 h-10 rounded-xl shrink-0 ${skeletonBgSoft}`} />
              </div>
            ))
          ) : (
            humorLivesRecs.slice(0, 4).map((track) => (
              <div
                key={`humor-${track.id}`}
                className={`group flex items-center justify-between gap-3 p-3 rounded-2xl glass-panel transition-all ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, humorLivesRecs)}
                  className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <div
                    className={`relative w-24 aspect-video rounded-xl overflow-hidden shrink-0 border ${
                      isLight ? 'border-slate-900/10' : 'border-white/10'
                    }`}
                  >
                    <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold truncate ${titleText}`}>{track.title}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openChannelModal(track.artist);
                      }}
                      className={`text-[11px] truncate hover:underline block text-left ${mutedText}`}
                    >
                      {track.artist}
                    </button>
                    <p className={`text-[10px] font-mono mt-0.5 ${mutedText}`}>{track.durationFormatted}</p>
                  </div>
                </div>

                <button
                  onClick={() => playTrack(track, humorLivesRecs)}
                  className={`min-w-[44px] min-h-[44px] rounded-xl ${currentAccent.bgClass} text-white shadow-md flex items-center justify-center shrink-0 transition-transform active:scale-90`}
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 4: PODCASTS & CONTOS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <BookOpen className="w-4 h-4 text-emerald-400" />
            Podcasts & Contos
          </h2>
        </div>

        <div className="space-y-2.5">
          {!isHomeLoaded || storiesRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-story-${i}`}
                className="p-3.5 rounded-2xl glass-panel flex items-center justify-between animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className={`w-24 aspect-video rounded-xl shrink-0 ${skeletonBg}`} />
                  <div className="space-y-2 flex-1 min-w-0 pr-4">
                    <div className={`h-3 w-3/4 rounded ${skeletonBg}`} />
                    <div className={`h-2.5 w-1/2 rounded ${skeletonBgSoft}`} />
                  </div>
                </div>
                <div className={`w-10 h-10 rounded-xl shrink-0 ${skeletonBgSoft}`} />
              </div>
            ))
          ) : (
            storiesRecs.slice(0, 4).map((track) => (
              <div
                key={`story-${track.id}`}
                className={`group flex items-center justify-between gap-3 p-3 rounded-2xl glass-panel transition-all ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, storiesRecs)}
                  className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <div
                    className={`relative w-24 aspect-video rounded-xl overflow-hidden shrink-0 border ${
                      isLight ? 'border-slate-900/10' : 'border-white/10'
                    }`}
                  >
                    <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold truncate ${titleText}`}>{track.title}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openChannelModal(track.artist);
                      }}
                      className={`text-[11px] truncate hover:underline block text-left ${mutedText}`}
                    >
                      {track.artist}
                    </button>
                    <p className={`text-[10px] font-mono mt-0.5 ${mutedText}`}>{track.durationFormatted}</p>
                  </div>
                </div>

                <button
                  onClick={() => playTrack(track, storiesRecs)}
                  className={`min-w-[44px] min-h-[44px] rounded-xl ${currentAccent.bgClass} text-white shadow-md flex items-center justify-center shrink-0 transition-transform active:scale-90`}
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 5: RELAXAMENTO & SONO */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Moon className="w-4 h-4 text-violet-400" />
            Relaxamento & Sono
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!isHomeLoaded || relaxationRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-relax-${i}`}
                className="p-3 rounded-2xl glass-panel space-y-2 animate-pulse"
              >
                <div className={`w-full aspect-video rounded-xl ${skeletonBg}`} />
                <div className="space-y-1.5">
                  <div className={`h-3 w-4/5 rounded ${skeletonBg}`} />
                  <div className={`h-2.5 w-1/2 rounded ${skeletonBgSoft}`} />
                </div>
              </div>
            ))
          ) : (
            relaxationRecs.slice(0, 4).map((track) => (
              <div
                key={`relax-${track.id}`}
                className={`p-3 rounded-2xl glass-panel space-y-2 transition-all hover:scale-[1.01] ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, relaxationRecs)}
                  className={`relative w-full aspect-video rounded-xl overflow-hidden border cursor-pointer ${
                    isLight ? 'border-slate-900/10' : 'border-white/10'
                  }`}
                >
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Play className="w-5 h-5 text-white fill-current" />
                  </div>
                </div>
                <div>
                  <p
                    onClick={() => playTrack(track, relaxationRecs)}
                    className={`text-xs font-bold truncate cursor-pointer ${titleText}`}
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className={`text-[11px] truncate hover:underline text-left block w-full ${mutedText}`}
                  >
                    {track.artist}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 6: OUTROS */}
      <div className={`space-y-4 pt-4 border-t ${isLight ? 'border-slate-900/10' : 'border-white/10'}`}>
        <div className="flex items-center justify-between">
          <h2 className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 ${titleText}`}>
            <Radio className="w-4 h-4 text-purple-400" />
            Outros
          </h2>
        </div>

        <div className="space-y-3">
          {!isHomeLoaded || outrosItems.length === 0 ? (
            [1, 2, 3].map((i) => (
              <div
                key={`skeleton-outros-${i}`}
                className="p-3.5 rounded-3xl glass-panel space-y-3 animate-pulse"
              >
                <div className={`w-full aspect-video rounded-2xl ${skeletonBg}`} />
                <div className="space-y-2">
                  <div className={`h-4 w-5/6 rounded ${skeletonBg}`} />
                  <div className={`h-3 w-1/2 rounded ${skeletonBgSoft}`} />
                </div>
              </div>
            ))
          ) : (
            outrosItems.map((track, idx) => (
              <div
                key={`outros-${track.id}-${idx}`}
                className={`p-3.5 rounded-3xl glass-panel space-y-3 transition-all ${cardBorderHover}`}
              >
                <div
                  onClick={() => playTrack(track, outrosItems)}
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden border cursor-pointer group shadow-lg ${
                    isLight ? 'border-slate-900/10' : 'border-white/10'
                  }`}
                >
                  <img
                    src={track.highResThumbnail || track.thumbnail}
                    alt={track.title}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== track.thumbnail) img.src = track.thumbnail;
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <div className={`p-4 rounded-full ${currentAccent.bgClass} text-white shadow-2xl`}>
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </div>
                  </div>

                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md text-[10px] font-mono font-bold text-white border border-white/15">
                    {track.durationFormatted}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3
                      onClick={() => playTrack(track, outrosItems)}
                      className={`text-sm font-bold line-clamp-2 cursor-pointer ${titleText}`}
                    >
                      {track.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        onClick={() => openChannelModal(track.artist)}
                        className={`text-xs hover:underline truncate ${mutedText}`}
                      >
                        {track.artist}
                      </button>
                      <span className={`text-[10px] ${mutedText}`}>·</span>
                      <span className={`text-[10px] font-mono ${mutedText}`}>
                        {(track.playsCount || 1000000).toLocaleString('pt-BR')} visualizações
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleFavorite(track)}
                    className={`min-w-[44px] min-h-[44px] rounded-2xl transition-colors shrink-0 flex items-center justify-center ${
                      isFavorite(track.id)
                        ? 'text-rose-500 bg-rose-500/15'
                        : isLight
                        ? 'text-slate-500 hover:text-slate-900 bg-slate-900/5'
                        : 'text-zinc-400 hover:text-white bg-white/5'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFavorite(track.id) ? 'fill-rose-500' : ''}`} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Load More Button Trigger */}
        <div className="pt-2 text-center">
          <button
            onClick={loadMoreOutros}
            disabled={isLoadingMore}
            className={`w-full py-3.5 rounded-2xl glass-panel font-bold text-xs flex items-center justify-center gap-2 transition-all ${secondaryText} ${cardBorderHover} ${
              isLoadingMore ? 'opacity-50 cursor-wait' : 'active:scale-98'
            }`}
          >
            {isLoadingMore ? (
              <>
                <Loader2 className={`w-4 h-4 animate-spin ${currentAccent.textClass}`} />
                <span>Carregando mais sugestões...</span>
              </>
            ) : (
              <>
                <RefreshCw className={`w-4 h-4 ${currentAccent.textClass}`} />
                <span>Carregar mais vídeos em "Outros"</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Modals */}
      <AddToPlaylistModal
        track={modalPlaylistTrack}
        isOpen={!!modalPlaylistTrack}
        onClose={() => setModalPlaylistTrack(null)}
      />
      <ShareModal
        track={modalShareTrack}
        isOpen={!!modalShareTrack}
        onClose={() => setModalShareTrack(null)}
      />
    </div>
  );
};
