import React, { useEffect, useRef, useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { formatTime } from '../../utils/youtube';
import {
  getIosNativePlayerHandler,
  sendIosNativePlayerCommand,
} from '../../utils/native';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { SleepTimerModal } from '../modals/SleepTimerModal';
import { ShareModal } from '../modals/ShareModal';
import { QueueDrawer } from './QueueDrawer';
import { PlaybackRate } from '../../types/player';
import {
  ChevronLeft,
  MoreHorizontal,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Plus,
  Share2,
  Moon,
  Headphones,
  Tv,
  BatteryCharging,
  Download,
  Clock,
  ListMusic,
  X,
  CheckCircle2,
  VolumeX,
} from 'lucide-react';

const PLAYBACK_RATES: PlaybackRate[] = [0.75, 1, 1.25, 1.5, 2];

export const FullPlayerModal: React.FC = () => {
  const {
    isFullPlayerOpen,
    setIsFullPlayerOpen,
    isVideoModeActive,
    setIsVideoModeActive,
    setVideoSlotRect,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    setPlaybackRate,
    isShuffle,
    repeatMode,
    queue,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    toggleShuffle,
    toggleRepeat,
    toggleFavorite,
    isFavorite,
    sleepTimerMinutes,
    openChannelModal,
    selectedChannelName,
    themeSettings,
    isAutoplayMuted,
    unmuteAutoplay,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';
  const [hasIosBridge, setHasIosBridge] = useState<boolean>(() => Boolean(getIosNativePlayerHandler()));
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSpeedModal, setShowSpeedModal] = useState(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isBatterySaverOpen, setIsBatterySaverOpen] = useState(false);
  const [downloadToast, setDownloadToast] = useState(false);
  const [isSlideSettled, setIsSlideSettled] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [visualOpen, setVisualOpen] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [localClock, setLocalClock] = useState('');

  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef(0);
  const dragStartXRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const dragTrackingRef = useRef(false);
  const dragLockedRef = useRef<'y' | 'none' | null>(null);
  const dragYRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);
  const historyPushedRef = useRef(false);
  const closedByPopstateRef = useRef(false);

  useEffect(() => {
    const update = () => setLocalClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (hasIosBridge) return;
    const onReady = () => {
      if (getIosNativePlayerHandler()) setHasIosBridge(true);
    };
    onReady();
    window.addEventListener('oblivion-native-ready', onReady);
    return () => window.removeEventListener('oblivion-native-ready', onReady);
  }, [hasIosBridge]);

  // Smooth mounted grow/shrink transitions (never unmounts abruptly; never flashes black)
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let settleTimer: number | null = null;
    let unmountTimer: number | null = null;

    if (isFullPlayerOpen && currentTrack) {
      setIsRendered(true);
      setIsSlideSettled(false);
      setDragY(0);
      dragYRef.current = 0;
      setIsDragging(false);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisualOpen(true);
        });
      });
      settleTimer = window.setTimeout(() => setIsSlideSettled(true), 250);
    } else {
      setIsSlideSettled(false);
      setVisualOpen(false);
      setIsDragging(false);
      dragTrackingRef.current = false;
      activePointerIdRef.current = null;
      unmountTimer = window.setTimeout(() => {
        setIsRendered(false);
        setDragY(0);
        dragYRef.current = 0;
      }, 240);
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (unmountTimer !== null) window.clearTimeout(unmountTimer);
    };
  }, [isFullPlayerOpen, Boolean(currentTrack)]);

  // Browser / device back button minimizes to MiniPlayer instead of leaving app or switching tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isFullPlayerOpen && currentTrack) {
      if (!historyPushedRef.current) {
        try {
          window.history.pushState({ ...(window.history.state || {}), oblivionPlayer: true }, '');
          historyPushedRef.current = true;
          closedByPopstateRef.current = false;
        } catch {
          // ignore history restrictions
        }
      }

      const onPopState = () => {
        if (historyPushedRef.current) {
          historyPushedRef.current = false;
          closedByPopstateRef.current = true;
          setIsFullPlayerOpen(false);
        }
      };

      window.addEventListener('popstate', onPopState);
      return () => {
        window.removeEventListener('popstate', onPopState);
      };
    }

    if (historyPushedRef.current && !closedByPopstateRef.current) {
      historyPushedRef.current = false;
      try {
        if (window.history.state?.oblivionPlayer) {
          window.history.back();
        }
      } catch {
        // ignore
      }
    }
    closedByPopstateRef.current = false;
  }, [isFullPlayerOpen, Boolean(currentTrack), setIsFullPlayerOpen]);

  const anyOverlayOpen =
    showMoreMenu ||
    showSpeedModal ||
    showQueueDrawer ||
    isPlaylistModalOpen ||
    isSleepModalOpen ||
    isShareModalOpen ||
    isBatterySaverOpen ||
    Boolean(selectedChannelName);

  const shouldShowVideoPlayer = Boolean(
    currentTrack &&
      isFullPlayerOpen &&
      visualOpen &&
      isSlideSettled &&
      !isDragging &&
      dragY < 2 &&
      isVideoModeActive &&
      !anyOverlayOpen
  );

  // Sync single playback engine precisely onto #app-media-stage with clipPath clipping
  useEffect(() => {
    if (!shouldShowVideoPlayer) {
      if (hasIosBridge) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
      setVideoSlotRect(null);
      return;
    }

    let rafId: number | null = null;
    let ro: ResizeObserver | null = null;

    const syncRect = (isUpdate: boolean) => {
      const stage = document.getElementById('app-media-stage') || videoSlotRef.current;
      if (!stage) {
        if (hasIosBridge) sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
        setVideoSlotRect(null);
        return;
      }
      const rect = stage.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) {
        setVideoSlotRect(null);
        return;
      }

      const header = document.getElementById('app-player-header');
      const clipTop = Math.max(0, (header ? header.getBoundingClientRect().bottom : 0) - rect.top);
      const clipBottom = Math.max(0, rect.bottom - window.innerHeight);
      const hidden = clipTop >= rect.height || clipBottom >= rect.height;

      const innerX = rect.left + 1;
      const innerY = rect.top + 1;
      const innerW = Math.max(10, rect.width - 2);
      const innerH = Math.max(10, rect.height - 2);

      if (hasIosBridge) {
        setVideoSlotRect(null);
        sendIosNativePlayerCommand({
          cmd: isUpdate ? 'updateVideoRect' : 'setVideoMode',
          active: !hidden,
          x: innerX,
          y: innerY,
          width: innerW,
          height: innerH,
          radius: 23,
        });
      } else {
        setVideoSlotRect({
          top: innerY,
          left: innerX,
          width: innerW,
          height: innerH,
          radius: 23,
          clipPath:
            clipTop > 0 || clipBottom > 0
              ? `inset(${clipTop}px 0px ${clipBottom}px 0px round 23px)`
              : undefined,
          visible: !hidden,
        });
      }
    };

    const schedule = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => syncRect(true));
    };

    const initialRaf = window.requestAnimationFrame(() => syncRect(false));
    const t1 = window.setTimeout(() => syncRect(true), 60);
    const t2 = window.setTimeout(() => syncRect(true), 180);

    const stageEl = document.getElementById('app-media-stage') || videoSlotRef.current;
    if (stageEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      ro.observe(stageEl);
    }

    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.cancelAnimationFrame(initialRaf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('scroll', schedule, { capture: true } as EventListenerOptions);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, [hasIosBridge, shouldShowVideoPlayer, currentTrack?.id, setVideoSlotRect]);

  useEffect(() => {
    return () => {
      if (getIosNativePlayerHandler()) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
      setVideoSlotRect(null);
    };
  }, [setVideoSlotRect]);

  if (!isRendered || !currentTrack) return null;

  const isFav = isFavorite(currentTrack.id);
  const safeDuration = duration > 0 ? duration : 240;
  const progressPercent = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const handleDownloadClick = () => {
    const videoUrl = `https://www.youtube.com/watch?v=${currentTrack.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(videoUrl).catch(() => {});
    }
    setDownloadToast(true);
    window.setTimeout(() => setDownloadToast(false), 3000);
  };

  if (isBatterySaverOpen) {
    return (
      <div
        className="fixed inset-0 z-[70] bg-black text-zinc-500 flex flex-col justify-between px-8 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] select-none"
        onClick={() => setIsBatterySaverOpen(false)}
      >
        <div className="flex items-center justify-between text-xs text-zinc-600 font-mono uppercase">
          <span className="flex items-center gap-2">
            <BatteryCharging className="w-3.5 h-3.5" />
            ECONOMIA AMOLED
          </span>
          <span>{localClock}</span>
        </div>
        <div className="flex flex-col items-center text-center my-auto">
          <span className="text-6xl font-light text-zinc-700 font-mono mb-6">{localClock}</span>
          <span className="text-sm font-medium text-zinc-400 max-w-xs truncate">{currentTrack.title}</span>
          <span className="text-xs text-zinc-600 mt-1">{currentTrack.artist}</span>
          <div className="flex items-center gap-8 mt-10" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={previousTrack} className="p-3 text-zinc-600 hover:text-white">
              <SkipBack className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              className="w-14 h-14 rounded-full border border-zinc-800 flex items-center justify-center text-zinc-300"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current translate-x-[1.5px]" />
              )}
            </button>
            <button type="button" onClick={nextTrack} className="p-3 text-zinc-600 hover:text-white">
              <SkipForward className="w-6 h-6" />
            </button>
          </div>
        </div>
        <div className="text-center text-[11px] text-zinc-700 uppercase">Toque na tela para sair</div>
      </div>
    );
  }

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFullPlayerOpen || anyOverlayOpen) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, textarea, select, a')) return;
    const scrollEl = scrollContainerRef.current;
    if (scrollEl && scrollEl.scrollTop > 4) return;
    activePointerIdRef.current = e.pointerId;
    dragStartYRef.current = e.clientY;
    dragStartXRef.current = e.clientX;
    dragStartTimeRef.current = Date.now();
    dragTrackingRef.current = true;
    dragLockedRef.current = null;
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragTrackingRef.current || activePointerIdRef.current !== e.pointerId) return;
    const dy = e.clientY - dragStartYRef.current;
    const dx = e.clientX - dragStartXRef.current;

    if (!dragLockedRef.current) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        dragLockedRef.current = 'y';
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        dragLockedRef.current = 'none';
        dragTrackingRef.current = false;
        activePointerIdRef.current = null;
        return;
      }
    }

    if (dragLockedRef.current === 'y') {
      const clamped = Math.max(0, dy);
      dragYRef.current = clamped;
      setDragY(clamped);
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragTrackingRef.current || activePointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const finalY = dragYRef.current;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = finalY / elapsed;

    dragTrackingRef.current = false;
    activePointerIdRef.current = null;
    dragLockedRef.current = null;
    setIsDragging(false);

    if (finalY > 110 || (velocity > 0.48 && finalY > 42)) {
      setIsFullPlayerOpen(false);
    } else {
      dragYRef.current = 0;
      setDragY(0);
    }
  };

  const dragProgress = Math.min(1, dragY / 360);
  const sheetScale = visualOpen ? 1 - dragProgress * 0.08 : 0.92;
  const sheetTranslateY = visualOpen ? dragY : 76;
  const sheetOpacity = visualOpen ? Math.max(0.25, 1 - dragProgress * 0.65) : 0;
  const needsTransform = !visualOpen || isDragging || dragY > 0 || !isSlideSettled;

  return (
    <div
      className="fixed inset-0 z-50"
      style={{
        pointerEvents: isFullPlayerOpen ? 'auto' : 'none',
      }}
    >
      {/* Subtle fading backdrop so minimizing reveals the app smoothly underneath */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-black/55"
        style={{
          opacity: visualOpen ? Math.max(0, 1 - dragProgress) : 0,
          transition: isDragging ? 'none' : 'opacity 220ms ease',
        }}
      />

      <div
        ref={scrollContainerRef}
        id="app-player-scroll"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        style={{
          transform: needsTransform
            ? `translate3d(0, ${sheetTranslateY}px, 0) scale(${sheetScale})`
            : undefined,
          opacity: sheetOpacity,
          borderRadius: dragY > 0 || !visualOpen ? '28px' : '0px',
          transition: isDragging
            ? 'none'
            : visualOpen
            ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease, border-radius 220ms ease'
            : 'transform 220ms cubic-bezier(0.32, 0, 0.67, 0), opacity 190ms ease, border-radius 180ms ease',
          transformOrigin: 'center bottom',
          touchAction: isDragging ? 'none' : 'pan-y',
          willChange: needsTransform ? 'transform, opacity' : undefined,
        }}
        className={`relative z-10 h-[100dvh] overflow-y-auto overflow-x-hidden select-none shadow-2xl ${
          isLight ? 'bg-slate-50 text-slate-900' : 'bg-black text-white'
        }`}
      >
        {/* Subtle Accent Ambient Glow */}
        <div
          className="fixed top-0 left-1/2 -translate-x-1/2 w-[360px] h-[220px] blur-[110px] opacity-20 pointer-events-none"
          style={{ backgroundColor: 'var(--accent)' }}
        />

        <div className="relative z-10 min-h-full max-w-lg mx-auto w-full flex flex-col px-4 sm:px-6 pt-[calc(env(safe-area-inset-top,0px)+0.85rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]">
          {/* Subtle iOS drag-to-minimize grabber handle */}
          <div className="flex justify-center pb-2 pt-0.5 shrink-0" aria-hidden="true">
            <span
              className={`w-10 h-1 rounded-full ${
                isLight ? 'bg-slate-900/20' : 'bg-white/25'
              }`}
            />
          </div>

          {/* Clean Header: Back (<), Audio/Video Toggle, More (...) */}
          <header id="app-player-header" className="flex items-center justify-between gap-3 py-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFullPlayerOpen(false)}
              aria-label="Voltar"
              className={`w-10 h-10 rounded-full flex items-center justify-center border active:scale-95 transition-transform shrink-0 ${
                isLight
                  ? 'bg-white border-black/10 text-slate-800'
                  : 'bg-zinc-900/80 border-white/10 text-zinc-200'
              }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

          <div
            className={`flex items-center p-0.5 rounded-full border shrink-0 ${
              isLight ? 'bg-zinc-200/80 border-black/10' : 'bg-zinc-950/90 border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsVideoModeActive(false)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                !isVideoModeActive ? 'text-white' : isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
              style={!isVideoModeActive ? { backgroundColor: 'var(--accent)' } : undefined}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Áudio</span>
            </button>
            <button
              type="button"
              onClick={() => setIsVideoModeActive(true)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                isVideoModeActive ? 'text-white' : isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
              style={isVideoModeActive ? { backgroundColor: 'var(--accent)' } : undefined}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Vídeo</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreMenu(true)}
            aria-label="Opções"
            className={`w-10 h-10 rounded-full flex items-center justify-center border relative shrink-0 ${
              isLight
                ? 'bg-white border-black/10 text-slate-800'
                : 'bg-zinc-900/80 border-white/10 text-zinc-200'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            {sleepTimerMinutes !== null && (
              <span
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-black"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
          </button>
        </header>

        {/* Shared Single Media Stage (exact same size/aspect/position/border in Video & Audio modes) */}
        <section className="flex-1 flex flex-col items-center justify-center py-4 min-h-[240px]">
          <div
            ref={videoSlotRef}
            id="app-media-stage"
            className={`w-full aspect-video rounded-3xl overflow-hidden relative bg-zinc-950 border shadow-2xl shrink-0 ${
              isLight ? 'border-black/10' : 'border-white/10'
            }`}
          >
            {!isVideoModeActive ? (
              <button type="button" onClick={togglePlayPause} className="relative w-full h-full block">
                {currentTrack.highResThumbnail || currentTrack.thumbnail ? (
                  <img
                    src={currentTrack.highResThumbnail || currentTrack.thumbnail}
                    alt={currentTrack.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== currentTrack.thumbnail) img.src = currentTrack.thumbnail;
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-zinc-950">
                    <Headphones className="w-12 h-12 text-zinc-600" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none" />
                {!isPlaying ? (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div
                      className="w-14 h-14 rounded-full bg-black/65 backdrop-blur-md border-2 flex items-center justify-center"
                      style={{ borderColor: 'var(--accent)' }}
                    >
                      <Play className="w-6 h-6 fill-white text-white translate-x-[1.5px]" />
                    </div>
                  </div>
                ) : (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-end gap-1 h-5 pointer-events-none">
                    {[55, 90, 65, 100, 75, 85, 50].map((h, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full animate-pulse"
                        style={{
                          height: `${Math.round(h * 0.2)}px`,
                          backgroundColor: 'var(--accent)',
                          animationDelay: `${i * 90}ms`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </button>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-zinc-950">
                <img
                  src={currentTrack.highResThumbnail || currentTrack.thumbnail}
                  alt={currentTrack.title}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== currentTrack.thumbnail) img.src = currentTrack.thumbnail;
                  }}
                  className={`w-full h-full object-cover transition-opacity duration-150 ${
                    shouldShowVideoPlayer ? 'opacity-0' : 'opacity-100'
                  }`}
                />
              </div>
            )}
          </div>

          {isAutoplayMuted && (
            <button
              type="button"
              onClick={unmuteAutoplay}
              className="mt-3 px-3.5 py-1.5 rounded-full bg-zinc-900/90 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg active:scale-95 transition-transform"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Ativar som</span>
            </button>
          )}
        </section>

        {downloadToast && (
          <div className="mb-3 px-4 py-2 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center gap-2 text-xs font-semibold text-emerald-300 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Link copiado!</span>
          </div>
        )}

        {/* Unified Controls Card + 4 Secondary Pills */}
        <section className="w-full shrink-0 space-y-3">
          <div
            className={`rounded-3xl border p-4 sm:p-5 backdrop-blur-md space-y-4 ${
              isLight ? 'bg-white/90 border-black/10' : 'bg-zinc-950/90 border-white/10'
            }`}
          >
            {/* Title, Artist & Favorite Heart */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="text-lg sm:text-xl font-bold truncate">{currentTrack.title}</h1>
                <button
                  type="button"
                  onClick={() => openChannelModal(currentTrack.artist)}
                  className={`text-xs sm:text-sm truncate mt-0.5 block hover:underline text-left ${
                    isLight ? 'text-slate-500' : 'text-zinc-400'
                  }`}
                >
                  {currentTrack.artist}
                </button>
              </div>
              <button
                type="button"
                onClick={() => toggleFavorite(currentTrack)}
                aria-label="Favoritar"
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isFav
                    ? 'text-pink-500 bg-pink-950/30 border border-pink-900/40'
                    : isLight
                    ? 'text-slate-500 hover:bg-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900'
                }`}
              >
                <Heart className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>

            {/* Custom Seek Bar (.starplay-seek) */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={safeDuration}
                step={0.5}
                value={Math.min(currentTime, safeDuration)}
                onChange={(e) => seek(parseFloat(e.target.value))}
                className="starplay-seek w-full"
                style={{
                  background: `linear-gradient(to right, var(--accent) ${progressPercent}%, ${
                    isLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.16)'
                  } ${progressPercent}%)`,
                }}
              />
              <div
                className={`flex justify-between text-[11px] sm:text-xs font-mono tabular-nums ${
                  isLight ? 'text-slate-500' : 'text-zinc-400'
                }`}
              >
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(safeDuration)}</span>
              </div>
            </div>

            {/* Main Controls: Shuffle, Prev, Circular Play/Pause, Next, Repeat */}
            <div className="flex items-center justify-between px-1 sm:px-2 pt-0.5">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Aleatório"
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={
                  isShuffle
                    ? { color: 'var(--accent)', backgroundColor: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)' }
                    : { color: isLight ? '#64748b' : '#a1a1aa' }
                }
              >
                <Shuffle className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <button
                type="button"
                onClick={previousTrack}
                aria-label="Anterior"
                className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-transform ${
                  isLight ? 'text-slate-900 hover:bg-zinc-100' : 'text-white hover:bg-white/10'
                }`}
              >
                <SkipBack className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                className={`w-16 h-16 rounded-full flex items-center justify-center border-2 active:scale-95 shadow-lg transition-transform ${
                  isLight ? 'bg-slate-900 text-white' : 'bg-black/70 text-white'
                }`}
                style={{ borderColor: 'var(--accent)' }}
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
                ) : (
                  <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current translate-x-[1.5px]" />
                )}
              </button>

              <button
                type="button"
                onClick={nextTrack}
                aria-label="Próxima"
                className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-transform ${
                  isLight ? 'text-slate-900 hover:bg-zinc-100' : 'text-white hover:bg-white/10'
                }`}
              >
                <SkipForward className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={toggleRepeat}
                aria-label="Repetir"
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={
                  repeatMode !== 'off'
                    ? { color: 'var(--accent)', backgroundColor: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)' }
                    : { color: isLight ? '#64748b' : '#a1a1aa' }
                }
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <Repeat className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
            </div>
          </div>

          {/* 4 Secondary Pills: 1x, -10s, +10s, Fila (N) */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setShowSpeedModal(true)}
              className={`h-10 flex items-center justify-center gap-1.5 rounded-full border text-xs font-medium ${
                isLight
                  ? 'bg-white border-black/10 text-slate-800'
                  : 'bg-zinc-950/90 border-white/10 text-zinc-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-zinc-400" />
              <span className="font-mono">{playbackRate}x</span>
            </button>
            <button
              type="button"
              onClick={() => seek(Math.max(0, currentTime - 10))}
              className={`h-10 rounded-full border text-xs font-mono ${
                isLight
                  ? 'bg-white border-black/10 text-slate-800'
                  : 'bg-zinc-950/90 border-white/10 text-zinc-200'
              }`}
            >
              -10s
            </button>
            <button
              type="button"
              onClick={() => seek(Math.min(safeDuration, currentTime + 10))}
              className={`h-10 rounded-full border text-xs font-mono ${
                isLight
                  ? 'bg-white border-black/10 text-slate-800'
                  : 'bg-zinc-950/90 border-white/10 text-zinc-200'
              }`}
            >
              +10s
            </button>
            <button
              type="button"
              onClick={() => setShowQueueDrawer(true)}
              className={`h-10 flex items-center justify-center gap-1 rounded-full border text-xs font-medium px-2 ${
                isLight
                  ? 'bg-white border-black/10 text-slate-800'
                  : 'bg-zinc-950/90 border-white/10 text-zinc-200'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">Fila ({queue.length})</span>
            </button>
          </div>
        </section>
      </div>

      {/* More Options Sheet (...) */}
      {showMoreMenu && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end justify-center sm:items-center sm:p-4"
          onClick={() => setShowMoreMenu(false)}
        >
          <div
            className={`border rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] max-w-sm w-full space-y-2 ${
              isLight ? 'bg-white border-black/10 text-slate-900' : 'bg-zinc-950 border-white/15 text-white'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between pb-2 border-b ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <h3 className="text-sm font-bold">Opções</h3>
              <button type="button" onClick={() => setShowMoreMenu(false)}>
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setIsSleepModalOpen(true);
              }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm ${
                isLight ? 'bg-zinc-100 text-slate-800' : 'bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Moon className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                Temporizador de Sono
              </span>
              {sleepTimerMinutes !== null && (
                <span className="text-xs font-mono text-zinc-400">{sleepTimerMinutes}m</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setIsBatterySaverOpen(true);
              }}
              className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm ${
                isLight ? 'bg-zinc-100 text-slate-800' : 'bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <BatteryCharging className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Economia AMOLED
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setIsPlaylistModalOpen(true);
              }}
              className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm ${
                isLight ? 'bg-zinc-100 text-slate-800' : 'bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <Plus className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Adicionar à Playlist
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setIsShareModalOpen(true);
              }}
              className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm ${
                isLight ? 'bg-zinc-100 text-slate-800' : 'bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <Share2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Compartilhar
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                handleDownloadClick();
              }}
              className={`w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm ${
                isLight ? 'bg-zinc-100 text-slate-800' : 'bg-zinc-900/70 text-zinc-200'
              }`}
            >
              <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Copiar link do vídeo
            </button>
          </div>
        </div>
      )}

      {/* Playback Speed Modal */}
      {showSpeedModal && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSpeedModal(false)}
        >
          <div
            className={`border rounded-3xl p-5 max-w-xs w-full ${
              isLight ? 'bg-white border-black/10 text-slate-900' : 'bg-zinc-950 border-white/15 text-white'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">Velocidade</h3>
              <button type="button" onClick={() => setShowSpeedModal(false)}>
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {PLAYBACK_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => {
                    setPlaybackRate(rate);
                    setShowSpeedModal(false);
                  }}
                  className={`py-2 text-xs font-mono rounded-xl ${
                    playbackRate === rate
                      ? 'text-white font-bold'
                      : isLight
                      ? 'bg-zinc-100 text-slate-600'
                      : 'bg-zinc-900 text-zinc-400'
                  }`}
                  style={playbackRate === rate ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub Modals & Queue Drawer */}
      <QueueDrawer isOpen={showQueueDrawer} onClose={() => setShowQueueDrawer(false)} />
      <AddToPlaylistModal
        track={currentTrack}
        isOpen={isPlaylistModalOpen}
        onClose={() => setIsPlaylistModalOpen(false)}
      />
      <SleepTimerModal isOpen={isSleepModalOpen} onClose={() => setIsSleepModalOpen(false)} />
      <ShareModal track={currentTrack} isOpen={isShareModalOpen} onClose={() => setIsShareModalOpen(false)} />
      </div>
    </div>
  );
};
