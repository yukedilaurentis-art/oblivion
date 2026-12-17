import React, { useState, useEffect } from 'react';
import { useAudio } from '../../context/AudioContext';
import { CURATED_TRACKS, CATEGORIES } from '../../data/curatedTracks';
import { Track } from '../../types/player';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { ShareModal } from '../modals/ShareModal';
import { OblivionIcon } from '../common/OblivionIcon';
import {
  Play,
  Pause,
  Flame,
  Plus,
  Heart,
  Clock,
  ListMusic,
  ChevronRight,
  Sparkles,
  Moon,
  BookOpen,
  Radio,
  Loader2,
  RefreshCw,
  Skull,
  Tv,
} from 'lucide-react';

export const HomeScreen: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    addToQueue,
    history,
    isFavorite,
    toggleFavorite,
    currentAccent,
    setActiveTab,
    openChannelModal,
    followedChannels,
    homeOverviewData,
    isHomeLoaded,
    fetchHomeOverview,
  } = useAudio();

  const [modalPlaylistTrack, setModalPlaylistTrack] = useState<Track | null>(null);
  const [modalShareTrack, setModalShareTrack] = useState<Track | null>(null);
  const [refreshSeed, setRefreshSeed] = useState<number>(0);
  const [showRefreshToast, setShowRefreshToast] = useState<boolean>(false);

  // Infinite Scroll state for "Outros" category
  const [outrosPage, setOutrosPage] = useState<number>(1);
  const [outrosItems, setOutrosItems] = useState<Track[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  // Fetch home overview on mount
  useEffect(() => {
    fetchHomeOverview();
  }, [fetchHomeOverview]);

  // Handle Home tab refresh event
  useEffect(() => {
    const handleHomeRefresh = () => {
      setRefreshSeed((prev) => prev + 1);
      fetchHomeOverview(true);
      setShowRefreshToast(true);
      setTimeout(() => setShowRefreshToast(false), 2000);
    };

    window.addEventListener('oblivion-refresh-home', handleHomeRefresh);
    return () => window.removeEventListener('oblivion-refresh-home', handleHomeRefresh);
  }, [fetchHomeOverview]);

  // Helper shuffle with seed offset
  const shuffleWithSeed = <T,>(arr: T[], seed: number): T[] => {
    const array = [...arr];
    if (seed === 0) return array;
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor((i + seed * 7) % array.length);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  };

  const watchedSet = new Set(history.map((h) => h.track.id));

  // Extract consumed sections from server overview
  const paraVoceServer = homeOverviewData?.paraVoce || [];
  const topBrasilServer = homeOverviewData?.sections?.topBrasil || [];
  const terrorServer = homeOverviewData?.sections?.terror || [];
  const humorLivesServer = homeOverviewData?.sections?.humorLives || [];
  const podcastServer = homeOverviewData?.sections?.podcast || [];
  const relaxServer = homeOverviewData?.sections?.relax || [];
  const sertanejoServer = homeOverviewData?.sections?.sertanejo || [];
  const popHitsServer = homeOverviewData?.sections?.popHits || [];

  const paraVoceClean = paraVoceServer.filter((t) => !watchedSet.has(t.id));

  // 1. Music Recommendations
  const trendingBase = [
    ...paraVoceClean,
    ...topBrasilServer.filter((t) => !watchedSet.has(t.id)),
    ...sertanejoServer.filter((t) => !watchedSet.has(t.id)),
    ...popHitsServer.filter((t) => !watchedSet.has(t.id)),
  ];
  let musicRecs = shuffleWithSeed<Track>(trendingBase, refreshSeed);
  musicRecs = Array.from(new Map(musicRecs.map((t) => [t.id, t])).values());

  // 2. Terror & Creepypastas Recommendations
  const terrorBase = terrorServer.filter((t) => !watchedSet.has(t.id));
  let terrorRecs = shuffleWithSeed<Track>(terrorBase, refreshSeed + 1);
  terrorRecs = Array.from(new Map(terrorRecs.map((t) => [t.id, t])).values());

  // 3. Humor & Lives Recommendations
  const humorLivesBase = humorLivesServer.filter((t) => !watchedSet.has(t.id));
  let humorLivesRecs = shuffleWithSeed<Track>(humorLivesBase, refreshSeed + 2);
  humorLivesRecs = Array.from(new Map(humorLivesRecs.map((t) => [t.id, t])).values());

  // 4. Stories & Podcasts Recommendations
  const storiesBase = podcastServer.filter((t) => !watchedSet.has(t.id));
  let storiesRecs = shuffleWithSeed<Track>(storiesBase, refreshSeed + 3);
  storiesRecs = Array.from(new Map(storiesRecs.map((t) => [t.id, t])).values());

  // 5. Relaxation Recommendations
  const relaxationBase = relaxServer.filter((t) => !watchedSet.has(t.id));
  let relaxationRecs = shuffleWithSeed<Track>(relaxationBase, refreshSeed + 4);
  relaxationRecs = Array.from(new Map(relaxationRecs.map((t) => [t.id, t])).values());

  // 6. Outros Section - Mixed Infinite Stream
  useEffect(() => {
    const allServerVideos = [
      ...paraVoceClean,
      ...topBrasilServer,
      ...terrorServer,
      ...humorLivesServer,
      ...podcastServer,
      ...relaxServer,
      ...sertanejoServer,
      ...popHitsServer,
    ].filter((t) => !watchedSet.has(t.id));

    const mix = shuffleWithSeed<Track>(allServerVideos, refreshSeed + 10);
    const uniqueMix = Array.from(new Map(mix.map((t) => [t.id, t])).values());
    setOutrosItems(uniqueMix);
    setOutrosPage(1);
  }, [refreshSeed, history.length, homeOverviewData]);

  const loadMoreOutros = () => {
    setIsLoadingMore(true);
    setTimeout(() => {
      const nextPage = outrosPage + 1;
      const basePool = [
        ...paraVoceClean,
        ...topBrasilServer,
        ...terrorServer,
        ...humorLivesServer,
        ...sertanejoServer,
        ...popHitsServer,
      ].filter((t) => !watchedSet.has(t.id));

      const extraItems: Track[] = basePool.map((t, idx) => ({
        ...t,
        id: `${t.id}-more-${nextPage}-${idx}`,
        playsCount: (t.playsCount || 50000) + nextPage * 1234,
      }));
      const shuffledExtra = shuffleWithSeed(extraItems, nextPage * 5);
      setOutrosItems((prev) => [...prev, ...shuffledExtra]);
      setOutrosPage(nextPage);
      setIsLoadingMore(false);
    }, 600);
  };

  return (
    <div className="pb-36 pt-[calc(1.25rem+env(safe-area-inset-top))] px-4 max-w-lg mx-auto space-y-7 animate-fade-in select-none">
      {/* Top Header - Left Aligned Oblivion Branding */}
      <div className="flex items-center justify-between border-b border-white/5 pb-3.5">
        <div className="flex items-center gap-2.5">
          <OblivionIcon size={28} />
          <h1 className="text-xl font-bold tracking-tight text-white font-sans">
            Oblivion
          </h1>
        </div>

        {showRefreshToast && (
          <span className="text-xs font-semibold text-violet-400 bg-violet-950/60 border border-violet-800/40 px-3 py-1 rounded-full animate-fade-in">
            Sugestões atualizadas ✨
          </span>
        )}
      </div>

      {/* Hero Banner: Continuar Ouvindo (Only shown when not currently playing) */}
      {currentTrack && !isPlaying && (
        <div className="relative overflow-hidden rounded-3xl bg-black/60 border border-white/10 p-5 shadow-2xl backdrop-blur-2xl group">
          <div className={`absolute -right-10 -bottom-10 w-44 h-44 rounded-full ${currentAccent.bgClass} opacity-20 filter blur-3xl pointer-events-none`} />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-lg border border-white/10">
                <img
                  src={currentTrack.thumbnail}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={togglePlayPause}
                  className={`absolute inset-0 bg-black/50 flex items-center justify-center text-white transition-opacity ${
                    isPlaying ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                  }`}
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-violet-400">Continuar Ouvindo</span>
                <h3 className="text-sm font-bold text-white truncate mt-0.5">{currentTrack.title}</h3>
                <p className="text-xs text-zinc-400 truncate">{currentTrack.artist}</p>
              </div>
            </div>

            <button
              onClick={() => playTrack(currentTrack)}
              className={`px-4 py-2.5 rounded-2xl font-bold text-xs text-white ${currentAccent.bgClass} shadow-lg shrink-0 transition-transform active:scale-95`}
            >
              {isPlaying ? 'Tocando' : 'Ouvir'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: SUGESTÕES DE MÚSICA */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-500" />
            Sugestões
          </h2>
        </div>

        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
          {!isHomeLoaded || musicRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-sugestao-${i}`}
                className="w-36 shrink-0 p-2.5 rounded-3xl bg-black/50 border border-white/10 space-y-2.5 animate-pulse"
              >
                <div className="w-full aspect-square rounded-2xl bg-zinc-800/80" />
                <div className="space-y-1.5 px-0.5">
                  <div className="h-3 w-4/5 bg-zinc-800/80 rounded" />
                  <div className="h-2.5 w-3/5 bg-zinc-800/50 rounded" />
                </div>
              </div>
            ))
          ) : (
            musicRecs.map((track) => (
              <div
                key={`trending-${track.id}`}
                className="w-36 shrink-0 group space-y-2.5 p-2.5 rounded-3xl bg-black/50 border border-white/10 hover:border-white/20 transition-all hover:scale-[1.02]"
              >
                <div
                  onClick={() => playTrack(track, musicRecs)}
                  className="relative w-full aspect-square rounded-2xl overflow-hidden shadow-lg border border-white/10 cursor-pointer"
                >
                  <img
                    src={track.thumbnail}
                    alt={track.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <div className={`p-2.5 rounded-full ${currentAccent.bgClass} text-white shadow-xl`}>
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                </div>
                <div>
                  <p
                    onClick={() => playTrack(track, musicRecs)}
                    className="text-xs font-bold text-white truncate cursor-pointer hover:text-violet-300"
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className="text-[11px] text-zinc-400 truncate mt-0.5 hover:text-white hover:underline text-left block w-full"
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
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Skull className="w-4 h-4 text-purple-400" />
            Terror & Creepypastas
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!isHomeLoaded || terrorRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-terror-${i}`}
                className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2 animate-pulse"
              >
                <div className="w-full aspect-video rounded-xl bg-zinc-800/80" />
                <div className="space-y-1.5">
                  <div className="h-3 w-4/5 bg-zinc-800/80 rounded" />
                  <div className="h-2.5 w-1/2 bg-zinc-800/50 rounded" />
                </div>
              </div>
            ))
          ) : (
            terrorRecs.slice(0, 4).map((track) => (
              <div
                key={`terror-${track.id}`}
                className="p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 space-y-2 transition-all hover:scale-[1.02]"
              >
                <div
                  onClick={() => playTrack(track, terrorRecs)}
                  className="relative w-full aspect-video rounded-xl overflow-hidden border border-white/10 cursor-pointer"
                >
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Play className="w-5 h-5 text-white fill-current" />
                  </div>
                </div>
                <div>
                  <p
                    onClick={() => playTrack(track, terrorRecs)}
                    className="text-xs font-bold text-white truncate cursor-pointer hover:text-purple-300"
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className="text-[11px] text-zinc-400 truncate hover:text-white hover:underline text-left block w-full"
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
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Tv className="w-4 h-4 text-amber-400" />
            Humor & Lives
          </h2>
        </div>

        <div className="space-y-2">
          {!isHomeLoaded || humorLivesRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-humor-${i}`}
                className="p-3.5 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className="w-12 h-12 rounded-xl bg-zinc-800/80 shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0 pr-4">
                    <div className="h-3 w-3/4 bg-zinc-800/80 rounded" />
                    <div className="h-2.5 w-1/2 bg-zinc-800/50 rounded" />
                  </div>
                </div>
                <div className="w-8 h-8 rounded-xl bg-zinc-800/60 shrink-0" />
              </div>
            ))
          ) : (
            humorLivesRecs.slice(0, 4).map((track) => (
              <div
                key={`humor-${track.id}`}
                className="group flex items-center justify-between p-3.5 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
              >
                <div
                  onClick={() => playTrack(track, humorLivesRecs)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                >
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/10">
                    <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{track.title}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openChannelModal(track.artist);
                      }}
                      className="text-[11px] text-zinc-400 truncate hover:text-amber-300 hover:underline block text-left"
                    >
                      {track.artist}
                    </button>
                    <p className="text-[10px] text-zinc-500 font-mono mt-0.5">{track.durationFormatted}</p>
                  </div>
                </div>

                <button
                  onClick={() => playTrack(track, humorLivesRecs)}
                  className={`p-2.5 rounded-xl ${currentAccent.bgClass} text-white shadow-md`}
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 4: PODCASTS & CONTOS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            Podcasts & Contos
          </h2>
        </div>

        <div className="space-y-2">
          {!isHomeLoaded || storiesRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-story-${i}`}
                className="p-3.5 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className="w-12 h-12 rounded-xl bg-zinc-800/80 shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0 pr-4">
                    <div className="h-3 w-3/4 bg-zinc-800/80 rounded" />
                    <div className="h-2.5 w-1/2 bg-zinc-800/50 rounded" />
                  </div>
                </div>
                <div className="w-8 h-8 rounded-xl bg-zinc-800/60 shrink-0" />
              </div>
            ))
          ) : (
            storiesRecs.slice(0, 4).map((track) => (
              <div
                key={`story-${track.id}`}
                className="group flex items-center justify-between p-3.5 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 transition-all"
              >
                <div
                  onClick={() => playTrack(track, storiesRecs)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                >
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/10">
                    <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{track.title}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openChannelModal(track.artist);
                      }}
                      className="text-[11px] text-zinc-400 truncate hover:text-emerald-300 hover:underline block text-left"
                    >
                      {track.artist}
                    </button>
                    <p className="text-[10px] text-zinc-500 font-mono mt-0.5">{track.durationFormatted}</p>
                  </div>
                </div>

                <button
                  onClick={() => playTrack(track, storiesRecs)}
                  className={`p-2.5 rounded-xl ${currentAccent.bgClass} text-white shadow-md`}
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* SECTION 5: RELAXAMENTO & SONO */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Moon className="w-4 h-4 text-violet-400" />
            Relaxamento & Sono
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {!isHomeLoaded || relaxationRecs.length === 0 ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={`skeleton-relax-${i}`}
                className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2 animate-pulse"
              >
                <div className="w-full aspect-video rounded-xl bg-zinc-800/80" />
                <div className="space-y-1.5">
                  <div className="h-3 w-4/5 bg-zinc-800/80 rounded" />
                  <div className="h-2.5 w-1/2 bg-zinc-800/50 rounded" />
                </div>
              </div>
            ))
          ) : (
            relaxationRecs.slice(0, 4).map((track) => (
              <div
                key={`relax-${track.id}`}
                className="p-3 rounded-2xl bg-black/50 border border-white/10 hover:border-white/20 space-y-2 transition-all hover:scale-[1.02]"
              >
                <div
                  onClick={() => playTrack(track, relaxationRecs)}
                  className="relative w-full aspect-video rounded-xl overflow-hidden border border-white/10 cursor-pointer"
                >
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Play className="w-5 h-5 text-white fill-current" />
                  </div>
                </div>
                <div>
                  <p
                    onClick={() => playTrack(track, relaxationRecs)}
                    className="text-xs font-bold text-white truncate cursor-pointer hover:text-violet-300"
                  >
                    {track.title}
                  </p>
                  <button
                    onClick={() => openChannelModal(track.artist)}
                    className="text-[11px] text-zinc-400 truncate hover:text-white hover:underline text-left block w-full"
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
      <div className="space-y-4 pt-4 border-t border-white/10">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Radio className="w-4 h-4 text-purple-400" />
            Outros
          </h2>
        </div>

        <div className="space-y-3">
          {!isHomeLoaded || outrosItems.length === 0 ? (
            [1, 2, 3].map((i) => (
              <div
                key={`skeleton-outros-${i}`}
                className="p-3.5 rounded-3xl bg-black/60 border border-white/10 space-y-3 animate-pulse"
              >
                <div className="w-full aspect-video rounded-2xl bg-zinc-800/80" />
                <div className="space-y-2">
                  <div className="h-4 w-5/6 bg-zinc-800/80 rounded" />
                  <div className="h-3 w-1/2 bg-zinc-800/50 rounded" />
                </div>
              </div>
            ))
          ) : (
            outrosItems.map((track, idx) => (
              <div
                key={`outros-${track.id}-${idx}`}
                className="p-3.5 rounded-3xl bg-black/60 border border-white/10 hover:border-white/20 space-y-3 transition-all"
              >
                <div
                  onClick={() => playTrack(track, outrosItems)}
                  className="relative w-full aspect-video rounded-2xl overflow-hidden border border-white/10 cursor-pointer group shadow-xl"
                >
                  <img
                    src={track.highResThumbnail || track.thumbnail}
                    alt={track.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <div className={`p-4 rounded-full ${currentAccent.bgClass} text-white shadow-2xl`}>
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </div>
                  </div>

                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/80 text-[10px] font-mono font-bold text-white border border-white/10">
                    {track.durationFormatted}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3
                      onClick={() => playTrack(track, outrosItems)}
                      className="text-sm font-bold text-white line-clamp-2 cursor-pointer hover:text-violet-300"
                    >
                      {track.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        onClick={() => openChannelModal(track.artist)}
                        className="text-xs text-zinc-400 hover:text-white hover:underline truncate"
                      >
                        {track.artist}
                      </button>
                      <span className="text-[10px] text-zinc-600">•</span>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        {(track.playsCount || 1000000).toLocaleString('pt-BR')} visualizações
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleFavorite(track)}
                    className={`p-2.5 rounded-2xl transition-colors shrink-0 ${
                      isFavorite(track.id) ? 'text-rose-500 bg-rose-500/10' : 'text-zinc-500 hover:text-white bg-white/5'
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
            className={`w-full py-3.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 font-bold text-xs text-zinc-300 hover:text-white flex items-center justify-center gap-2 transition-all ${
              isLoadingMore ? 'opacity-50 cursor-wait' : 'active:scale-98'
            }`}
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                <span>Carregando mais sugestões...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 text-purple-400" />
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
