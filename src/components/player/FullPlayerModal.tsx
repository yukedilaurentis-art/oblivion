import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAudio, usePlaybackTime } from '../../context/AudioContext';
import { SmartThumbnail } from '../common/SmartThumbnail';
import { formatTime, searchYouTubeOnline } from '../../utils/youtube';
import {
  getIosNativePlayerHandler,
  isPipSupported,
  sendIosNativePlayerCommand,
} from '../../utils/native';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { SleepTimerModal } from '../modals/SleepTimerModal';
import { ShareModal } from '../modals/ShareModal';
import { QueueDrawer } from './QueueDrawer';
import { PlaybackRate, Track } from '../../types/player';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  MoreHorizontal,
  Play,
  Pause,
  SkipForward,
  SkipBack,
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
  PictureInPicture2,
} from 'lucide-react';

const PLAYBACK_RATES: PlaybackRate[] = [0.75, 1, 1.25, 1.5, 2];
const SAVEFROM_URL = 'https://pt1.savefrom.net/1-how-to-download-youtube-video-10Yu.html';

export const FullPlayerModal: React.FC = () => {
  const {
    isFullPlayerOpen,
    setIsFullPlayerOpen,
    isVideoModeActive,
    setIsVideoModeActive,
    setVideoSlotRect,
    currentTrack,
    isPlaying,
    playbackRate,
    setPlaybackRate,
    queue,
    playTrack,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    toggleFavorite,
    isFavorite,
    sleepTimerMinutes,
    openChannelModal,
    selectedChannelName,
    themeSettings,
    isAutoplayMuted,
    unmuteAutoplay,
  } = useAudio();
  const { currentTime, duration } = usePlaybackTime();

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
  const [pipSupported, setPipSupported] = useState<boolean>(() => isPipSupported());
  const [pipNotice, setPipNotice] = useState<string | null>(null);
  const [showRelatedVideos, setShowRelatedVideos] = useState(false);
  const [relatedVideos, setRelatedVideos] = useState<Track[]>([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [localClock, setLocalClock] = useState('');

  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const relatedScrollRef = useRef<HTMLDivElement | null>(null);
  const relatedPageRef = useRef<number>(0);
  const relatedFetchingRef = useRef<boolean>(false);
  const relatedTrackIdRef = useRef<string>('');
  const dragStartYRef = useRef(0);
  const dragStartXRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const dragTrackingRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragLockedRef = useRef<'y' | 'none' | null>(null);
  const dragYRef = useRef(0);
  const dragRafRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const baseStageRectRef = useRef<{ x: number; y: number; w: number; h: number; radius: number } | null>(null);
  const shouldShowVideoPlayerRef = useRef(false);
  const visualOpenRef = useRef(false);
  const historyPushedRef = useRef(false);
  const closedByPopstateRef = useRef(false);

  useEffect(() => {
    const update = () => setLocalClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const syncNativeCapabilities = () => {
      if (getIosNativePlayerHandler()) setHasIosBridge(true);
      setPipSupported(isPipSupported());
    };
    syncNativeCapabilities();
    window.addEventListener('oblivion-native-ready', syncNativeCapabilities);

    let timer: number | null = null;
    const onPipStatus = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || typeof detail !== 'object') return;
      if (detail.ok === false) {
        if (detail.reason === 'unsupported') {
          setPipSupported(false);
        }
        setPipNotice('Picture-in-Picture indisponível neste dispositivo ou modo.');
        if (timer) window.clearTimeout(timer);
        timer = window.setTimeout(() => setPipNotice(null), 3200);
      }
    };
    window.addEventListener('oblivion-pip-status', onPipStatus);
    return () => {
      window.removeEventListener('oblivion-native-ready', syncNativeCapabilities);
      window.removeEventListener('oblivion-pip-status', onPipStatus);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const anyOverlayOpen =
    showMoreMenu ||
    showSpeedModal ||
    showQueueDrawer ||
    isPlaylistModalOpen ||
    isSleepModalOpen ||
    isShareModalOpen ||
    isBatterySaverOpen ||
    Boolean(selectedChannelName);

  // Keep the single YouTube player visible continuously during open, drag, and close animations (never hidden on drag!)
  const shouldShowVideoPlayer = Boolean(
    currentTrack &&
      isRendered &&
      isVideoModeActive &&
      !anyOverlayOpen
  );
  shouldShowVideoPlayerRef.current = shouldShowVideoPlayer;

  const measureUnscaledStageRect = useCallback(() => {
    const stage = document.getElementById('app-media-stage') || videoSlotRef.current;
    const sheet = scrollContainerRef.current;
    if (!stage || !sheet) return null;
    let x = 0;
    let y = 0;
    let el: HTMLElement | null = stage;
    while (el && el !== sheet) {
      x += el.offsetLeft - el.scrollLeft;
      y += el.offsetTop - el.scrollTop;
      el = el.offsetParent as HTMLElement | null;
    }
    const w = Math.max(10, stage.offsetWidth - 2);
    const h = Math.max(10, stage.offsetHeight - 2);
    if (w < 10 || h < 10) return null;
    return { x: x + 1, y: y + 1, w, h, radius: 23 };
  }, []);

  // Direct DOM frame application (zero React re-renders during drag/open/close!)
  const applySheetTransform = useCallback(
    (dy: number, opts?: { withTransition?: boolean; dragging?: boolean; closing?: boolean }) => {
      const sheet = scrollContainerRef.current;
      const backdrop = backdropRef.current;
      const withTransition = Boolean(opts?.withTransition);
      const dragging = Boolean(opts?.dragging);
      const closing = Boolean(opts?.closing);

      const clampedDy = Math.max(0, dy);
      const progress = Math.min(1, clampedDy / 360);
      const scale = 1 - progress * 0.08;
      const opacity = closing ? 0 : Math.max(0.25, 1 - progress * 0.65);
      const backdropOpacity = closing ? 0 : Math.max(0, 1 - progress);
      const radius = clampedDy > 1 ? 28 : 0;

      if (sheet) {
        sheet.classList.toggle('arrastando', dragging);
        sheet.classList.toggle('soltando', withTransition);
        sheet.style.setProperty('--drag-y', `${clampedDy}px`);
        sheet.style.transformOrigin = 'center bottom';
        sheet.style.transform = `translate3d(0px, ${clampedDy}px, 0px) scale(${scale})`;
        sheet.style.opacity = `${opacity}`;
        sheet.style.borderRadius = `${radius}px`;
      }

      if (backdrop) {
        backdrop.classList.toggle('soltando', withTransition);
        backdrop.style.opacity = `${backdropOpacity}`;
      }

      if (hasIosBridge) {
        if (shouldShowVideoPlayerRef.current || closing) {
          sendIosNativePlayerCommand({
            cmd: 'setDragTransform',
            dy: clampedDy,
            scale,
            opacity,
            durationMs: withTransition ? 320 : 0,
          });
        }
        return;
      }

      const shell = document.getElementById('oblivion-yt-shell');
      const r = baseStageRectRef.current;
      if (shell && r && (shouldShowVideoPlayerRef.current || closing)) {
        const ox = window.innerWidth / 2;
        const oy = window.innerHeight;
        const tx = (ox - r.x) * (1 - scale);
        const ty = (oy - r.y) * (1 - scale) + clampedDy;
        shell.style.transformOrigin = '0 0';
        shell.style.transition = withTransition
          ? 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1), opacity 320ms ease'
          : 'none';
        shell.style.transform = `translate3d(${tx}px, ${ty}px, 0px) scale(${scale})`;
        shell.style.opacity = `${opacity}`;
        shell.style.pointerEvents = dragging || closing ? 'none' : 'auto';
      }
    },
    [hasIosBridge]
  );

  const scheduleDragFrame = useCallback(() => {
    if (dragRafRef.current !== null) return;
    dragRafRef.current = window.requestAnimationFrame(() => {
      dragRafRef.current = null;
      applySheetTransform(dragYRef.current, { dragging: isDraggingRef.current, withTransition: false });
    });
  }, [applySheetTransform]);

  // Smooth open/close transitions synced identically on both sheet and single video wrapper
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let unmountTimer: number | null = null;

    if (isFullPlayerOpen && currentTrack) {
      visualOpenRef.current = true;
      setIsRendered(true);
      dragYRef.current = window.innerHeight * 0.85;
      isDraggingRef.current = false;
      raf1 = window.requestAnimationFrame(() => {
        const rect = measureUnscaledStageRect();
        if (rect) baseStageRectRef.current = rect;
        applySheetTransform(dragYRef.current, { withTransition: false, dragging: false });
        raf2 = window.requestAnimationFrame(() => {
          dragYRef.current = 0;
          applySheetTransform(0, { withTransition: true, dragging: false });
        });
      });
    } else if (visualOpenRef.current) {
      visualOpenRef.current = false;
      isDraggingRef.current = false;
      dragTrackingRef.current = false;
      activePointerIdRef.current = null;
      dragYRef.current = window.innerHeight;
      applySheetTransform(window.innerHeight, { withTransition: true, dragging: false, closing: true });
      unmountTimer = window.setTimeout(() => {
        setIsRendered(false);
        dragYRef.current = 0;
        if (hasIosBridge) {
          sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
        }
        setVideoSlotRect(null);
      }, 330);
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (unmountTimer !== null) window.clearTimeout(unmountTimer);
    };
  }, [isFullPlayerOpen, Boolean(currentTrack), applySheetTransform, hasIosBridge, measureUnscaledStageRect, setVideoSlotRect]);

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

  // Sync resting unscaled coordinates of #app-media-stage onto single YouTube wrapper (never moves DOM node!)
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
      const rect = measureUnscaledStageRect();
      if (!rect) {
        if (hasIosBridge) sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
        setVideoSlotRect(null);
        return;
      }

      baseStageRectRef.current = rect;

      if (hasIosBridge) {
        setVideoSlotRect(null);
        sendIosNativePlayerCommand({
          cmd: isUpdate ? 'updateVideoRect' : 'setVideoMode',
          active: true,
          x: rect.x,
          y: rect.y,
          width: rect.w,
          height: rect.h,
          radius: rect.radius,
        });
      } else {
        setVideoSlotRect({
          top: rect.y,
          left: rect.x,
          width: rect.w,
          height: rect.h,
          radius: rect.radius,
          visible: true,
        });
      }

      // Immediately keep current drag/open transform applied in the same frame after any resize
      if (dragYRef.current > 0 || isDraggingRef.current) {
        applySheetTransform(dragYRef.current, {
          dragging: isDraggingRef.current,
          withTransition: false,
        });
      }
    };

    const schedule = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => syncRect(true));
    };

    const initialRaf = window.requestAnimationFrame(() => syncRect(false));
    const t1 = window.setTimeout(() => syncRect(true), 80);

    const stageEl = document.getElementById('app-media-stage') || videoSlotRef.current;
    if (stageEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      ro.observe(stageEl);
    }

    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.cancelAnimationFrame(initialRaf);
      window.clearTimeout(t1);
      ro?.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, [hasIosBridge, shouldShowVideoPlayer, currentTrack?.id, showRelatedVideos, measureUnscaledStageRect, applySheetTransform, setVideoSlotRect]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current);
      if (getIosNativePlayerHandler()) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
      setVideoSlotRect(null);
    };
  }, [setVideoSlotRect]);

  const loadMoreRelated = useCallback(
    async (track: Track, reset = false) => {
      if (relatedFetchingRef.current && !reset) return;
      if (reset) {
        relatedPageRef.current = 0;
        relatedTrackIdRef.current = track.id;
      }
      relatedFetchingRef.current = true;
      setIsLoadingRelated(true);

      const page = relatedPageRef.current;
      relatedPageRef.current = page + 1;

      const cleanTitle = (track.title || '').replace(/[()\[\]|—\-]+/g, ' ').trim();
      const words = cleanTitle.split(/\s+/).filter((w) => w.length > 2);
      const shortTitle = words.slice(0, 3).join(' ');
      const tinyTitle = words.slice(0, 2).join(' ');
      const artist = (track.artist || '').trim();
      const category = track.category && track.category !== 'Geral' ? track.category : '';

      const baseQueries = [
        `${artist} ${shortTitle}`.trim(),
        `${artist} ${category || 'mais tocadas'}`.trim(),
        `${shortTitle || artist} relacionados`.trim(),
        `${artist} novidades`.trim(),
        `${artist} mix`.trim(),
        `${tinyTitle || artist} playlist`.trim(),
        `${artist} ao vivo`.trim(),
        `${category || 'música'} brasil`.trim(),
      ].filter(Boolean);

      const infiniteModifiers = ['hits', 'melhores', 'remix', 'acústico', 'oficial', '2025', 'top', 'clássicos'];
      const query =
        page < baseQueries.length
          ? baseQueries[page]
          : `${artist || tinyTitle || 'música'} ${infiniteModifiers[page % infiniteModifiers.length]}`.trim();

      try {
        const fetched = await searchYouTubeOnline(query, 24, { fast: false, timeoutMs: 7000 });
        if (relatedTrackIdRef.current !== track.id) return;

        setRelatedVideos((prev) => {
          const base = reset ? [] : prev;
          const seen = new Set(base.map((t) => t.id));
          seen.add(track.id);
          const additions = fetched.filter((item) => item?.id && !seen.has(item.id));
          return [...base, ...additions];
        });
      } catch {
        // ignore network errors silently
      } finally {
        if (relatedTrackIdRef.current === track.id) {
          relatedFetchingRef.current = false;
          setIsLoadingRelated(false);
        }
      }
    },
    []
  );

  // Reset / reload related videos when track changes while suggestions strip is open
  useEffect(() => {
    if (!currentTrack?.id) return;
    if (relatedTrackIdRef.current !== currentTrack.id) {
      relatedTrackIdRef.current = currentTrack.id;
      relatedPageRef.current = 0;
      relatedFetchingRef.current = false;
      setRelatedVideos([]);
      if (relatedScrollRef.current) relatedScrollRef.current.scrollLeft = 0;
      if (showRelatedVideos) {
        void loadMoreRelated(currentTrack, true);
      }
    }
  }, [currentTrack, loadMoreRelated, showRelatedVideos]);

  const handleToggleRelated = () => {
    const nextOpen = !showRelatedVideos;
    setShowRelatedVideos(nextOpen);
    if (nextOpen && currentTrack && relatedVideos.length === 0) {
      void loadMoreRelated(currentTrack, true);
    }
  };

  const handleRelatedScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!currentTrack || relatedFetchingRef.current) return;
    const el = e.currentTarget;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 260) {
      void loadMoreRelated(currentTrack, false);
    }
  };

  if (!isRendered || !currentTrack) return null;

  const isFav = isFavorite(currentTrack.id);
  const safeDuration = duration > 0 ? duration : 240;
  const progressPercent = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const handleSaveClick = () => {
    const videoUrl = `https://www.youtube.com/watch?v=${currentTrack.id}`;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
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

  const beginDrag = (clientX: number, clientY: number, target: EventTarget | null, pointerId?: number) => {
    if (!isFullPlayerOpen || anyOverlayOpen) return;
    const el = target as HTMLElement | null;
    if (el?.closest('button, input, textarea, select, a')) return;
    const rect = measureUnscaledStageRect();
    if (rect) baseStageRectRef.current = rect;
    activePointerIdRef.current = pointerId ?? -1;
    dragStartYRef.current = clientY - dragYRef.current;
    dragStartXRef.current = clientX;
    dragStartTimeRef.current = Date.now();
    dragTrackingRef.current = true;
    dragLockedRef.current = null;
  };

  const moveDrag = (clientX: number, clientY: number, sheetEl: HTMLDivElement, pointerId?: number) => {
    if (!dragTrackingRef.current) return;
    if (pointerId !== undefined && activePointerIdRef.current !== pointerId) return;
    const dy = clientY - dragStartYRef.current;
    const dx = clientX - dragStartXRef.current;

    if (!dragLockedRef.current) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        dragLockedRef.current = 'y';
        isDraggingRef.current = true;
        sheetEl.classList.add('arrastando');
        sheetEl.classList.remove('soltando');
        if (pointerId !== undefined) {
          try {
            sheetEl.setPointerCapture(pointerId);
          } catch {
            // ignore
          }
        }
      } else {
        dragLockedRef.current = 'none';
        dragTrackingRef.current = false;
        activePointerIdRef.current = null;
        return;
      }
    }

    if (dragLockedRef.current === 'y') {
      dragYRef.current = Math.max(0, dy);
      scheduleDragFrame();
    }
  };

  const finishDrag = (sheetEl: HTMLDivElement, pointerId?: number) => {
    if (!dragTrackingRef.current) return;
    if (pointerId !== undefined && activePointerIdRef.current !== pointerId) return;
    if (pointerId !== undefined) {
      try {
        if (sheetEl.hasPointerCapture?.(pointerId)) {
          sheetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
    }

    const wasDragging = isDraggingRef.current;
    const finalY = dragYRef.current;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = finalY / elapsed;

    dragTrackingRef.current = false;
    activePointerIdRef.current = null;
    dragLockedRef.current = null;
    isDraggingRef.current = false;

    if (!wasDragging) {
      sheetEl.classList.remove('arrastando');
      return;
    }

    if (finalY > 140 || (velocity > 0.48 && finalY > 48)) {
      // Smoothly drop sheet + video shell together down toward miniplayer
      setIsFullPlayerOpen(false);
    } else {
      dragYRef.current = 0;
      applySheetTransform(0, { withTransition: true, dragging: false });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    beginDrag(e.clientX, e.clientY, e.target, e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    moveDrag(e.clientX, e.clientY, e.currentTarget, e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    finishDrag(e.currentTarget, e.pointerId);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragTrackingRef.current || e.touches.length !== 1) return;
    const t = e.touches[0];
    beginDrag(t.clientX, t.clientY, e.target);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== -1 || e.touches.length !== 1) return;
    const t = e.touches[0];
    moveDrag(t.clientX, t.clientY, e.currentTarget);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== -1) return;
    finishDrag(e.currentTarget);
  };

  return (
    <div
      className="fixed inset-0 z-50"
      style={{
        pointerEvents: isFullPlayerOpen ? 'auto' : 'none',
      }}
    >
      {/* Subtle fading backdrop so minimizing reveals the app smoothly underneath */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="oblivion-backdrop fixed inset-0 bg-black/55"
        style={{ opacity: 0 }}
      />

      <div
        ref={scrollContainerRef}
        id="app-player-scroll"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          transformOrigin: 'center bottom',
          touchAction: 'pan-y',
          backgroundColor: isLight ? undefined : '#000000',
        }}
        className={`oblivion-sheet relative z-10 h-[100dvh] overflow-hidden select-none shadow-2xl ${
          isLight ? 'bg-slate-50 text-slate-900' : 'text-white'
        }`}
      >
        {/* AMOLED Pro ambient illumination (zero colored blurs in pure AMOLED mode) */}
        {!isLight && themeSettings.mode !== 'amoled_black' && themeSettings.mode !== 'dark' && (
          <div className="amoled-ambient-layer is-local" aria-hidden="true">
            <div className="amoled-glow amoled-glow-top-right" />
            <div className="amoled-glow amoled-glow-mid-left" />
            <div className="amoled-glow amoled-glow-bottom-right" />
            <div className="amoled-grain" />
          </div>
        )}

        <div className="relative z-10 h-full w-full flex flex-col pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:px-6 lg:px-10 pt-[calc(env(safe-area-inset-top,0px)+0.85rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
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
              className="liquid-glass-btn w-10 h-10 rounded-full flex items-center justify-center active:scale-95 transition-transform shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

          <div className="liquid-glass flex items-center p-0.5 rounded-full shrink-0">
            <button
              type="button"
              onClick={() => setIsVideoModeActive(false)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                !isVideoModeActive
                  ? 'liquid-glass-btn-active'
                  : isLight
                  ? 'text-neutral-600'
                  : 'text-neutral-300'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Áudio</span>
            </button>
            <button
              type="button"
              onClick={() => setIsVideoModeActive(true)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                isVideoModeActive
                  ? 'liquid-glass-btn-active'
                  : isLight
                  ? 'text-neutral-600'
                  : 'text-neutral-300'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Vídeo</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreMenu(true)}
            aria-label="Opções"
            className="liquid-glass-btn w-10 h-10 rounded-full flex items-center justify-center relative shrink-0 active:scale-95 transition-transform"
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
        <section className="flex-1 flex flex-col items-center justify-center py-2 min-h-0">
          <div
            ref={videoSlotRef}
            id="app-media-stage"
            className={`w-full max-w-3xl aspect-video max-h-full rounded-3xl overflow-hidden relative bg-zinc-950 border shadow-2xl shrink-0 ${
              isLight ? 'border-black/10' : 'border-white/10'
            }`}
          >
            {!isVideoModeActive ? (
              <button type="button" onClick={togglePlayPause} className="relative w-full h-full block">
                {currentTrack.highResThumbnail || currentTrack.thumbnail ? (
                  <SmartThumbnail
                    src={currentTrack.thumbnail}
                    highResSrc={currentTrack.highResThumbnail}
                    videoId={currentTrack.id}
                    alt={currentTrack.title}
                    size="large"
                    priority
                    loading="eager"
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
                <div
                  className={`w-full h-full transition-opacity duration-150 ${
                    shouldShowVideoPlayer ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  <SmartThumbnail
                    src={currentTrack.thumbnail}
                    highResSrc={currentTrack.highResThumbnail}
                    videoId={currentTrack.id}
                    alt={currentTrack.title}
                    size="large"
                    priority
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}
            {/* Transparent shield active only while dragging so iframe never steals touch */}
            <div className="oblivion-video-shield" aria-hidden="true" />
          </div>

          {isAutoplayMuted && (
            <button
              type="button"
              onClick={unmuteAutoplay}
              className="liquid-glass-btn mt-3 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Ativar som</span>
            </button>
          )}
        </section>

        {downloadToast && (
          <div className="mb-2 px-4 py-2 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center gap-2 text-xs font-semibold text-emerald-300 animate-fade-in shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Link copiado! Abrindo página para salvar...</span>
          </div>
        )}

        {pipNotice && (
          <div className="mb-2 px-4 py-2 bg-zinc-900/90 border border-white/15 rounded-2xl flex items-center gap-2 text-xs font-semibold text-zinc-200 animate-fade-in shrink-0">
            <PictureInPicture2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{pipNotice}</span>
          </div>
        )}

        {/* Unified Controls Card + 4 Secondary Pills */}
        <section className="w-full max-w-3xl mx-auto shrink-0 space-y-3">
          <div
            className={`glass-panel rounded-3xl p-4 sm:p-5 space-y-4 ${
              isLight ? 'text-slate-900' : 'text-white'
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
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 ${
                  isFav
                    ? 'liquid-glass-btn-active text-pink-500'
                    : 'liquid-glass-btn'
                }`}
              >
                <Heart className={`w-5 h-5 ${isFav ? 'fill-current text-pink-500' : ''}`} />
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

            {/* Main Controls: Prev, -10s, Circular Play/Pause, +10s, Next */}
            <div className="flex items-center justify-between px-1 sm:px-2 pt-0.5 gap-1">
              <button
                type="button"
                onClick={previousTrack}
                aria-label="Anterior"
                className="liquid-glass-btn w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-transform shrink-0"
              >
                <SkipBack className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => seek(Math.max(0, currentTime - 10))}
                aria-label="Voltar 10 segundos"
                className="liquid-glass-btn h-10 px-2.5 rounded-full text-xs font-mono shrink-0 active:scale-95 transition-transform"
              >
                -10s
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                className="liquid-glass-btn-active w-16 h-16 rounded-full flex items-center justify-center active:scale-95 transition-transform shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" />
                ) : (
                  <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current translate-x-[1.5px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seek(Math.min(safeDuration, currentTime + 10))}
                aria-label="Avançar 10 segundos"
                className="liquid-glass-btn h-10 px-2.5 rounded-full text-xs font-mono shrink-0 active:scale-95 transition-transform"
              >
                +10s
              </button>

              <button
                type="button"
                onClick={nextTrack}
                aria-label="Próxima"
                className="liquid-glass-btn w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-transform shrink-0"
              >
                <SkipForward className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
              </button>
            </div>
          </div>

          {/* Single ^ / v toggle button for horizontal infinite related suggestions */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleToggleRelated}
              aria-label={showRelatedVideos ? 'Ocultar sugestões relacionadas' : 'Mostrar sugestões relacionadas'}
              aria-expanded={showRelatedVideos}
              className="liquid-glass-btn h-9 px-6 rounded-full flex items-center justify-center active:scale-95 transition-all"
            >
              {showRelatedVideos ? (
                <ChevronDown className="w-5 h-5" />
              ) : (
                <ChevronUp className="w-5 h-5" />
              )}
            </button>

            {showRelatedVideos && (
              <div
                ref={relatedScrollRef}
                onScroll={handleRelatedScroll}
                onPointerDown={(e) => e.stopPropagation()}
                className="w-full flex flex-nowrap gap-2.5 overflow-x-auto no-scrollbar pb-1"
                style={{ touchAction: 'pan-x' }}
              >
                {relatedVideos.map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => playTrack(video, [video, ...relatedVideos.filter((v) => v.id !== video.id)], { openFullPlayer: true })}
                    className={`w-[144px] shrink-0 rounded-2xl border p-1.5 text-left active:scale-95 transition-transform ${
                      isLight
                        ? 'bg-white/90 border-black/10 text-slate-900'
                        : 'bg-zinc-950/90 border-white/10 text-white'
                    }`}
                  >
                    <div className="w-full aspect-video rounded-xl overflow-hidden bg-zinc-900 mb-1.5 relative">
                      <SmartThumbnail
                        src={video.thumbnail}
                        highResSrc={video.highResThumbnail}
                        videoId={video.id}
                        alt={video.title}
                        size="small"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      {video.durationFormatted && (
                        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-mono text-white">
                          {video.durationFormatted}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold leading-tight line-clamp-1">{video.title}</p>
                    <p className={`text-[10px] leading-tight truncate mt-0.5 ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                      {video.artist}
                    </p>
                  </button>
                ))}

                {isLoadingRelated && (
                  <div className="w-[144px] shrink-0 rounded-2xl border border-white/10 bg-zinc-900/50 p-1.5 flex flex-col justify-between animate-pulse">
                    <div className="w-full aspect-video rounded-xl bg-zinc-800/80 mb-1.5" />
                    <div className="h-2.5 w-4/5 rounded bg-zinc-800/80" />
                    <div className="h-2 w-1/2 rounded bg-zinc-800/80 mt-1" />
                  </div>
                )}

                {!isLoadingRelated && relatedVideos.length === 0 && (
                  <div className={`w-full py-4 text-center text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                    Nenhuma sugestão encontrada agora.
                  </div>
                )}
              </div>
            )}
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
                setShowSpeedModal(true);
              }}
              className="liquid-glass-btn w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
            >
              <span className="flex items-center gap-2.5">
                <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                Velocidade
              </span>
              <span className="text-xs font-mono text-zinc-400">{playbackRate}x</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setShowQueueDrawer(true);
              }}
              className="liquid-glass-btn w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
            >
              <span className="flex items-center gap-2.5">
                <ListMusic className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                Fila de reprodução
              </span>
              <span className="text-xs font-mono text-zinc-400">{queue.length}</span>
            </button>
            {pipSupported && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('oblivion-request-pip'));
                  setShowMoreMenu(false);
                }}
                className="liquid-glass-btn w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
              >
                <PictureInPicture2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                Picture-in-Picture (Janela flutuante)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu(false);
                setIsSleepModalOpen(true);
              }}
              className="liquid-glass-btn w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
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
              className="liquid-glass-btn w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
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
              className="liquid-glass-btn w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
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
              className="liquid-glass-btn w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
            >
              <Share2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Compartilhar
            </button>
            <a
              href={SAVEFROM_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                handleSaveClick();
                setShowMoreMenu(false);
              }}
              className="liquid-glass-btn w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm active:scale-[0.98] transition-transform"
            >
              <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Salvar
            </a>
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
                  className={`py-2 text-xs font-mono rounded-full transition-all active:scale-95 ${
                    playbackRate === rate
                      ? 'liquid-glass-btn-active font-bold'
                      : 'liquid-glass-btn'
                  }`}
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
