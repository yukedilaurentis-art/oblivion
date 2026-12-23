import React, { useEffect, useRef, useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Play, Pause, SkipForward, ChevronUp } from 'lucide-react';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    nextTrack,
    dismissPlayer,
    setIsFullPlayerOpen,
    isFullPlayerOpen,
    currentAccent,
    themeSettings,
  } = useAudio();

  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const trackingRef = useRef(false);
  const axisLockedRef = useRef<'x' | 'y' | null>(null);
  const didSwipeRef = useRef(false);
  const offsetRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    setOffsetX(0);
    offsetRef.current = 0;
    setIsDragging(false);
    setIsDismissing(false);
    trackingRef.current = false;
    axisLockedRef.current = null;
    didSwipeRef.current = false;
    activePointerIdRef.current = null;
  }, [currentTrack?.id]);

  if (!currentTrack || isFullPlayerOpen) return null;

  const isLight = themeSettings.mode === 'light';

  const beginSwipe = (clientX: number, clientY: number, pointerId: number) => {
    if (isDismissing) return;
    activePointerIdRef.current = pointerId;
    startXRef.current = clientX;
    startYRef.current = clientY;
    startTimeRef.current = Date.now();
    trackingRef.current = true;
    axisLockedRef.current = null;
    didSwipeRef.current = false;
  };

  const moveSwipe = (
    clientX: number,
    clientY: number,
    pointerId: number,
    el: HTMLDivElement
  ) => {
    if (!trackingRef.current || isDismissing || activePointerIdRef.current !== pointerId) return;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;

    if (!axisLockedRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        axisLockedRef.current = 'x';
        didSwipeRef.current = true;
        setIsDragging(true);
        try {
          el.setPointerCapture(pointerId);
        } catch {
          // ignore
        }
      } else {
        axisLockedRef.current = 'y';
        trackingRef.current = false;
        activePointerIdRef.current = null;
        return;
      }
    }

    if (axisLockedRef.current === 'x') {
      offsetRef.current = dx;
      setOffsetX(dx);
    }
  };

  const endSwipe = (pointerId?: number, el?: HTMLDivElement) => {
    if (
      !trackingRef.current ||
      isDismissing ||
      (pointerId !== undefined && activePointerIdRef.current !== pointerId)
    ) {
      return;
    }

    if (pointerId !== undefined && el) {
      try {
        if (el.hasPointerCapture?.(pointerId)) {
          el.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
    }

    activePointerIdRef.current = null;
    trackingRef.current = false;
    setIsDragging(false);

    const dx = offsetRef.current;
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = Math.abs(dx) / elapsed;
    const shouldDismiss = Math.abs(dx) > 95 || (velocity > 0.45 && Math.abs(dx) > 36);

    if (shouldDismiss) {
      const direction = dx >= 0 ? 1 : -1;
      const flyOut = direction * (typeof window !== 'undefined' ? window.innerWidth : 420);
      setIsDismissing(true);
      setOffsetX(flyOut);
      window.setTimeout(() => {
        dismissPlayer();
      }, 190);
    } else {
      offsetRef.current = 0;
      setOffsetX(0);
    }
  };

  const opacity = isDismissing ? 0 : Math.max(0.18, 1 - Math.abs(offsetX) / 220);

  return (
    <div
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        beginSwipe(e.clientX, e.clientY, e.pointerId);
      }}
      onPointerMove={(e) => moveSwipe(e.clientX, e.clientY, e.pointerId, e.currentTarget)}
      onPointerUp={(e) => endSwipe(e.pointerId, e.currentTarget)}
      onPointerCancel={(e) => endSwipe(e.pointerId, e.currentTarget)}
      onClick={() => {
        if (didSwipeRef.current || isDismissing) {
          didSwipeRef.current = false;
          return;
        }
        setIsFullPlayerOpen(true);
      }}
      style={{
        transform: `translate3d(${offsetX}px, 0, 0)`,
        opacity,
        transition: isDragging
          ? 'none'
          : 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 200ms ease',
        touchAction: 'pan-y',
      }}
      className="fixed bottom-[calc(5.6rem+env(safe-area-inset-bottom,0px))] left-4 right-4 max-w-md mx-auto z-[46] cursor-pointer group animate-fade-in select-none"
    >
      <div
        className={`relative overflow-hidden rounded-[28px] border backdrop-blur-2xl px-2 py-1.5 transition-colors duration-200 active:scale-[0.99] ${
          isLight
            ? 'bg-white/75 border-slate-900/10 shadow-[0_12px_32px_rgba(15,23,42,0.12)] hover:border-slate-900/20'
            : 'bg-zinc-900/65 border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.55)] hover:border-white/25'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 min-h-[44px]">
          {/* 16:9 Artwork matching floating bar's rounded inset */}
          <div
            className={`relative h-[38px] aspect-video rounded-[20px] overflow-hidden shrink-0 shadow-sm border ${
              isLight ? 'border-slate-900/10' : 'border-white/15'
            }`}
          >
            <img
              src={currentTrack.thumbnail}
              alt={currentTrack.title}
              draggable={false}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Track Metadata */}
          <div className="flex-1 min-w-0">
            <p className={`text-[13px] font-semibold leading-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {currentTrack.title}
            </p>
            <p className={`text-[11px] leading-tight truncate flex items-center gap-1 mt-0.5 ${isLight ? 'text-slate-500' : 'text-zinc-300'}`}>
              <span className="truncate">{currentTrack.artist}</span>
              <span className="shrink-0">·</span>
              <span className="text-[10px] font-medium shrink-0">
                {isPlaying ? 'Tocando' : 'Pausado'}
              </span>
            </p>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={togglePlayPause}
              className={`w-[42px] h-[42px] rounded-[20px] text-white ${currentAccent.bgClass} shadow-md flex items-center justify-center transition-transform active:scale-90`}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button
              onClick={nextTrack}
              className={`w-[42px] h-[42px] rounded-[20px] flex items-center justify-center transition-colors ${
                isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsFullPlayerOpen(true)}
              className={`p-2 rounded-[20px] transition-colors hidden sm:block ${
                isLight ? 'text-slate-400 hover:text-slate-700' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
