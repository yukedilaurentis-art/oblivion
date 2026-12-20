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
import {
  ChevronDown,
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
  Battery,
  Download,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';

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
    isShuffle,
    repeatMode,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    toggleShuffle,
    toggleRepeat,
    toggleFavorite,
    isFavorite,
    sleepTimerMinutes,
    currentAccent,
    openChannelModal,
    selectedChannelName,
    themeSettings,
  } = useAudio();

  const isLight = themeSettings.mode === 'light';
  const [hasIosBridge, setHasIosBridge] = useState<boolean>(() => Boolean(getIosNativePlayerHandler()));
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isBatterySaverOpen, setIsBatterySaverOpen] = useState(false);
  const [downloadToast, setDownloadToast] = useState(false);
  const [isSlideSettled, setIsSlideSettled] = useState(false);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);

  // Track availability of native iOS OblivionNativePlayer WKWebView bridge
  useEffect(() => {
    if (hasIosBridge) return;
    const onReady = () => {
      if (getIosNativePlayerHandler()) setHasIosBridge(true);
    };
    onReady();
    window.addEventListener('oblivion-native-ready', onReady);
    return () => {
      window.removeEventListener('oblivion-native-ready', onReady);
    };
  }, [hasIosBridge]);

  // Wait for the slide-up animation to finish when opening so getBoundingClientRect()
  // measures the exact settled box instead of a mid-animation translateY position.
  useEffect(() => {
    if (!isFullPlayerOpen) {
      setIsSlideSettled(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSlideSettled(true);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [isFullPlayerOpen]);

  const anyOverlayOpen =
    isPlaylistModalOpen ||
    isSleepModalOpen ||
    isShareModalOpen ||
    isBatterySaverOpen ||
    Boolean(selectedChannelName);

  const shouldShowVideoPlayer = Boolean(
    currentTrack && isFullPlayerOpen && isSlideSettled && isVideoModeActive && !anyOverlayOpen
  );

  // Sync live video position (both native iOS WKWebView and single Web/Android YouTube player)
  useEffect(() => {
    if (!shouldShowVideoPlayer) {
      if (hasIosBridge) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
      setVideoSlotRect(null);
      return;
    }

    const syncRect = (isUpdate: boolean) => {
      const el = videoSlotRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      // Inset by 1px border so the player fits strictly inside the frame with zero border overlap
      const innerX = rect.left + 1;
      const innerY = rect.top + 1;
      const innerW = Math.max(10, rect.width - 2);
      const innerH = Math.max(10, rect.height - 2);

      if (hasIosBridge) {
        setVideoSlotRect(null);
        sendIosNativePlayerCommand({
          cmd: isUpdate ? 'updateVideoRect' : 'setVideoMode',
          active: true,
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
          visible: true,
        });
      }
    };

    const raf1 = window.requestAnimationFrame(() => syncRect(false));
    const timer1 = window.setTimeout(() => syncRect(true), 120);
    const onResize = () => syncRect(true);

    window.addEventListener('resize', onResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && videoSlotRef.current) {
      ro = new ResizeObserver(() => syncRect(true));
      ro.observe(videoSlotRef.current);
    }

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(timer1);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    };
  }, [hasIosBridge, shouldShowVideoPlayer, currentTrack?.id, setVideoSlotRect]);

  // Always return native WKWebView / Web slot to background audio mode on unmount
  useEffect(() => {
    return () => {
      if (getIosNativePlayerHandler()) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
      setVideoSlotRect(null);
    };
  }, [setVideoSlotRect]);

  if (!isFullPlayerOpen || !currentTrack) return null;

  const isFav = isFavorite(currentTrack.id);

  const handleDownloadClick = () => {
    const videoUrl = `https://www.youtube.com/watch?v=${currentTrack.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(videoUrl).catch(() => {});
    }
    setDownloadToast(true);
    setTimeout(() => {
      setDownloadToast(false);
    }, 3000);
    window.open('https://y2meta.is/pt93/', '_blank');
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    seek(val);
  };

  const handleToggleMode = () => {
    setIsVideoModeActive((prev) => !prev);
  };

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col overflow-hidden overscroll-none touch-none animate-slide-up select-none ${
        isLight ? 'bg-slate-100 text-slate-900' : 'bg-black text-white'
      }`}
    >
      {/* Battery Saver Fullscreen Overlay */}
      {isBatterySaverOpen && (
        <div
          onClick={() => setIsBatterySaverOpen(false)}
          className="fixed inset-0 z-[100] bg-black flex items-center justify-center p-6 cursor-pointer select-none"
        >
          <p className="text-zinc-600 text-sm font-medium tracking-wide text-center">
            Toque em qualquer lugar da tela para sair
          </p>
        </div>
      )}

      {/* Luminous Translucent Liquid Glass Background Blur */}
      <div
        className={`absolute inset-0 overflow-hidden pointer-events-none ${
          isLight ? 'opacity-45' : 'opacity-65'
        }`}
      >
        <img
          src={currentTrack.highResThumbnail || currentTrack.thumbnail}
          alt=""
          className="w-full h-full object-cover filter blur-3xl saturate-150 scale-125 transform transition-opacity duration-300"
        />
        <div
          className={`absolute inset-0 ${
            isLight
              ? 'bg-gradient-to-b from-white/45 via-slate-50/65 to-slate-100/90'
              : 'bg-gradient-to-b from-black/25 via-black/45 to-black/80'
          }`}
        />
      </div>

      {/* Header Bar */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-[calc(1rem+env(safe-area-inset-top))] pb-2">
        <button
          onClick={() => setIsFullPlayerOpen(false)}
          className={`p-2.5 rounded-2xl backdrop-blur-xl border transition-colors touch-manipulation ${
            isLight
              ? 'bg-white/65 border-slate-900/10 text-slate-700 hover:text-slate-900 hover:bg-white/85'
              : 'bg-white/10 border-white/15 text-zinc-200 hover:text-white hover:bg-white/20'
          }`}
          title="Minimizar player"
        >
          <ChevronDown className="w-6 h-6" />
        </button>

        <div className="text-center">
          <p className={`text-[10px] font-bold uppercase tracking-widest ${currentAccent.textClass}`}>
            Oblivion
          </p>
          <p className={`text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-zinc-200'}`}>
            {currentTrack.category || 'YouTube'}
          </p>
        </div>

        <button
          onClick={() => setIsShareModalOpen(true)}
          className={`p-2.5 rounded-2xl backdrop-blur-xl border transition-colors touch-manipulation ${
            isLight
              ? 'bg-white/65 border-slate-900/10 text-slate-700 hover:text-slate-900 hover:bg-white/85'
              : 'bg-white/10 border-white/15 text-zinc-200 hover:text-white hover:bg-white/20'
          }`}
          title="Compartilhar"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content Area (Fixed, Non-Scrollable on Touch) */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 py-2 max-w-md mx-auto w-full overflow-hidden touch-none">
        {/* Compact Centered Artwork / Video Container (identical dimensions & shape in Video and Audio modes) */}
        <div className="w-full flex flex-col items-center justify-center my-auto py-2">
          <div
            ref={videoSlotRef}
            className={`relative w-full max-w-[272px] sm:max-w-[296px] aspect-video mx-auto rounded-3xl overflow-hidden shadow-2xl border bg-black flex items-center justify-center ${
              isLight ? 'border-slate-900/10' : 'border-white/15'
            }`}
          >
            <img
              src={currentTrack.highResThumbnail || currentTrack.thumbnail}
              alt={currentTrack.title}
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src !== currentTrack.thumbnail) {
                  img.src = currentTrack.thumbnail;
                }
              }}
              className={`w-full h-full object-cover transition-opacity duration-150 ${
                shouldShowVideoPlayer ? 'opacity-0' : 'opacity-100'
              }`}
            />
          </div>
        </div>

        {/* Metadata & Actions Row */}
        <div className="w-full flex items-center justify-between gap-4 mt-1">
          <div className="min-w-0 flex-1">
            <h2
              className={`text-xl font-extrabold truncate tracking-tight ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {currentTrack.title}
            </h2>
            <button
              onClick={() => openChannelModal(currentTrack.artist)}
              className={`text-sm font-medium truncate mt-0.5 hover:underline transition-colors flex items-center gap-1 group text-left touch-manipulation ${
                isLight ? 'text-slate-600 hover:text-slate-900' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <span className="truncate">{currentTrack.artist}</span>
              <ExternalLink className={`w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ${currentAccent.textClass}`} />
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => toggleFavorite(currentTrack)}
              className={`p-3 rounded-full transition-transform active:scale-75 touch-manipulation ${
                isFav
                  ? 'text-rose-500 bg-rose-500/15'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Heart className={`w-6 h-6 ${isFav ? 'fill-rose-500' : ''}`} />
            </button>

            <button
              onClick={() => setIsPlaylistModalOpen(true)}
              className={`p-3 rounded-full transition-colors touch-manipulation ${
                isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/5'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Download Toast Alert */}
        {downloadToast && (
          <div className="my-2 px-4 py-2 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center gap-2 text-xs font-semibold text-emerald-300 animate-fade-in shadow-lg">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Link copiado! Redirecionando para y2meta...</span>
          </div>
        )}

        {/* Scrubbable Timeline Progress Bar */}
        <div className="w-full space-y-2 mt-4">
          <div className="relative group">
            <input
              type="range"
              min="0"
              max={duration || 100}
              step="0.1"
              value={currentTime}
              onChange={handleSeekChange}
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer focus:outline-none touch-pan-x"
              style={{
                background: `linear-gradient(to right, ${currentAccent.hex} ${progressPercent}%, ${
                  isLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.22)'
                } ${progressPercent}%)`,
              }}
            />
          </div>

          <div
            className={`flex justify-between text-xs font-mono font-medium ${
              isLight ? 'text-slate-600' : 'text-zinc-300'
            }`}
          >
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Main Controls Bar */}
        <div className="w-full flex items-center justify-between my-4">
          <button
            onClick={toggleShuffle}
            className={`p-3 rounded-full transition-colors touch-manipulation ${
              isShuffle
                ? currentAccent.textClass
                : isLight
                ? 'text-slate-500 hover:text-slate-900'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Shuffle className="w-5 h-5" />
          </button>

          <button
            onClick={previousTrack}
            className={`p-3 rounded-full transition-transform active:scale-90 touch-manipulation ${
              isLight ? 'text-slate-800 hover:text-slate-950' : 'text-zinc-100 hover:text-white'
            }`}
          >
            <SkipBack className="w-7 h-7 fill-current" />
          </button>

          <button
            onClick={togglePlayPause}
            className={`w-16 h-16 rounded-full ${currentAccent.bgClass} text-white flex items-center justify-center shadow-2xl ${currentAccent.glowClass} transition-transform active:scale-90 touch-manipulation`}
          >
            {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
          </button>

          <button
            onClick={nextTrack}
            className={`p-3 rounded-full transition-transform active:scale-90 touch-manipulation ${
              isLight ? 'text-slate-800 hover:text-slate-950' : 'text-zinc-100 hover:text-white'
            }`}
          >
            <SkipForward className="w-7 h-7 fill-current" />
          </button>

          <button
            onClick={toggleRepeat}
            className={`p-3 rounded-full transition-colors touch-manipulation ${
              repeatMode !== 'off'
                ? currentAccent.textClass
                : isLight
                ? 'text-slate-500 hover:text-slate-900'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
          </button>
        </div>

        {/* Bottom Utility Tools Bar (without Speed and Queue) */}
        <div
          className={`w-full flex items-center justify-between gap-2 pt-3 border-t pb-[calc(1.25rem+env(safe-area-inset-bottom))] ${
            isLight ? 'border-slate-900/10 text-slate-600' : 'border-white/10 text-zinc-300'
          }`}
        >
          {/* Sleep Timer */}
          <button
            onClick={() => setIsSleepModalOpen(true)}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-2xl backdrop-blur-xl border touch-manipulation ${
              isLight
                ? 'bg-white/65 border-slate-900/10 hover:bg-white'
                : 'bg-white/10 border-white/15 hover:bg-white/20'
            } ${sleepTimerMinutes !== null ? currentAccent.textClass : ''}`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>{sleepTimerMinutes !== null ? `${sleepTimerMinutes}m` : 'Timer'}</span>
          </button>

          {/* Battery Saver Button */}
          <button
            onClick={() => setIsBatterySaverOpen(true)}
            className={`p-2.5 rounded-2xl backdrop-blur-xl border text-emerald-500 transition-colors touch-manipulation ${
              isLight
                ? 'bg-white/65 border-slate-900/10 hover:bg-emerald-50'
                : 'bg-white/10 border-white/15 hover:bg-emerald-500/15'
            }`}
            title="Modo Economia de Bateria"
          >
            <Battery className="w-4 h-4" />
          </button>

          {/* Download Button */}
          <button
            onClick={handleDownloadClick}
            className={`p-2.5 rounded-2xl backdrop-blur-xl border text-cyan-500 transition-colors touch-manipulation ${
              isLight
                ? 'bg-white/65 border-slate-900/10 hover:bg-cyan-50'
                : 'bg-white/10 border-white/15 hover:bg-cyan-500/15'
            }`}
            title="Baixar Áudio / Vídeo"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Audio <-> Video Mode Toggle Button */}
          <button
            onClick={handleToggleMode}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-bold transition-all backdrop-blur-xl touch-manipulation ${
              !isVideoModeActive
                ? `${currentAccent.bgClass} text-white border-transparent shadow-lg`
                : isLight
                ? 'bg-white/65 border-slate-900/10 text-slate-700 hover:bg-white'
                : 'bg-white/10 border-white/15 text-zinc-200 hover:bg-white/20'
            }`}
            title={isVideoModeActive ? 'Mudar para modo Áudio' : 'Voltar para modo Vídeo'}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Áudio</span>
          </button>
        </div>
      </div>

      {/* Sub Modals */}
      <AddToPlaylistModal
        track={currentTrack}
        isOpen={isPlaylistModalOpen}
        onClose={() => setIsPlaylistModalOpen(false)}
      />
      <SleepTimerModal isOpen={isSleepModalOpen} onClose={() => setIsSleepModalOpen(false)} />
      <ShareModal track={currentTrack} isOpen={isShareModalOpen} onClose={() => setIsShareModalOpen(false)} />
    </div>
  );
};
