import React, { useEffect, useRef, useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { formatTime } from '../../utils/youtube';
import {
  getIosNativePlayerHandler,
  isCapacitorNative,
  sendIosNativePlayerCommand,
} from '../../utils/native';
import { AddToPlaylistModal } from '../modals/AddToPlaylistModal';
import { SleepTimerModal } from '../modals/SleepTimerModal';
import { ShareModal } from '../modals/ShareModal';
import { QueueDrawer } from './QueueDrawer';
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
  ListMusic,
  Moon,
  Gauge,
  PictureInPicture2,
  Battery,
  Download,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';

export const FullPlayerModal: React.FC = () => {
  const {
    isFullPlayerOpen,
    setIsFullPlayerOpen,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    isShuffle,
    repeatMode,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    setPlaybackRate,
    toggleShuffle,
    toggleRepeat,
    toggleFavorite,
    isFavorite,
    sleepTimerMinutes,
    currentAccent,
    openChannelModal,
    selectedChannelName,
  } = useAudio();

  const isNative = isCapacitorNative();
  const [hasIosBridge, setHasIosBridge] = useState<boolean>(() => Boolean(getIosNativePlayerHandler()));
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isBatterySaverOpen, setIsBatterySaverOpen] = useState(false);
  const [isVideoModeActive, setIsVideoModeActive] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const [downloadToast, setDownloadToast] = useState(false);
  const pipTimerRef = useRef<number | null>(null);
  const pipThumbRef = useRef<HTMLImageElement | null>(null);
  const pipTrackIdRef = useRef<string | null>(null);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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

  const anyOverlayOpen =
    isPlaylistModalOpen ||
    isSleepModalOpen ||
    isShareModalOpen ||
    isQueueOpen ||
    isBatterySaverOpen ||
    showSpeedMenu ||
    Boolean(selectedChannelName);

  const shouldShowNativeIosVideo = hasIosBridge && isFullPlayerOpen && isVideoModeActive && !anyOverlayOpen;

  // Position the live native iOS YouTube WKWebView directly inside the artwork/video card
  useEffect(() => {
    if (!hasIosBridge) return;

    if (!shouldShowNativeIosVideo) {
      sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      return;
    }

    const syncRect = (cmd: 'setVideoMode' | 'updateVideoRect') => {
      const el = videoSlotRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      sendIosNativePlayerCommand({
        cmd,
        active: true,
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        radius: 24,
      });
    };

    const raf1 = window.requestAnimationFrame(() => syncRect('setVideoMode'));
    const timer = window.setTimeout(() => syncRect('updateVideoRect'), 380);
    const onResizeOrScroll = () => syncRect('updateVideoRect');

    window.addEventListener('resize', onResizeOrScroll);
    const scroller = scrollContainerRef.current;
    if (scroller) {
      scroller.addEventListener('scroll', onResizeOrScroll, { passive: true });
    }
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && videoSlotRef.current) {
      ro = new ResizeObserver(() => syncRect('updateVideoRect'));
      ro.observe(videoSlotRef.current);
    }

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResizeOrScroll);
      if (scroller) scroller.removeEventListener('scroll', onResizeOrScroll);
      if (ro) ro.disconnect();
    };
  }, [hasIosBridge, shouldShowNativeIosVideo, currentTrack?.id]);

  // Always return native WKWebView to hidden background audio mode on unmount
  useEffect(() => {
    return () => {
      if (getIosNativePlayerHandler()) {
        sendIosNativePlayerCommand({ cmd: 'setVideoMode', active: false });
      }
    };
  }, []);

  // Preload artwork image for PiP canvas drawing
  useEffect(() => {
    if (!currentTrack) return;
    if (pipTrackIdRef.current !== currentTrack.id) {
      pipTrackIdRef.current = currentTrack.id;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = currentTrack.highResThumbnail || currentTrack.thumbnail;
      img.onload = () => {
        pipThumbRef.current = img;
      };
      img.onerror = () => {
        pipThumbRef.current = null;
      };
    }
  }, [currentTrack]);

  // Keep PiP canvas updated with artwork, title, and live progress bar
  useEffect(() => {
    const drawPipFrame = () => {
      const canvas = document.getElementById('pip-canvas') as HTMLCanvasElement | null;
      if (!canvas || !currentTrack) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#09090b');
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (pipThumbRef.current) {
        try {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.drawImage(pipThumbRef.current, 0, 0, w, h);
          ctx.restore();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.fillRect(0, 0, w, h);

          // Centered cover art
          const artSize = 160;
          ctx.drawImage(pipThumbRef.current, 40, (h - artSize) / 2 - 12, artSize, artSize);
        } catch {
          // ignore tainted image draw
        }
      }

      ctx.fillStyle = '#a78bfa';
      ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('OBLIVION', 228, 108);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
      const title = currentTrack.title.length > 26 ? `${currentTrack.title.slice(0, 25)}…` : currentTrack.title;
      ctx.fillText(title, 228, 148);

      ctx.fillStyle = '#d4d4d8';
      ctx.font = '20px -apple-system, BlinkMacSystemFont, sans-serif';
      const artist = currentTrack.artist.length > 30 ? `${currentTrack.artist.slice(0, 29)}…` : currentTrack.artist;
      ctx.fillText(artist, 228, 184);

      ctx.fillStyle = '#e4e4e7';
      ctx.font = '16px monospace';
      ctx.fillText(`${formatTime(currentTime)} / ${formatTime(duration)}`, 228, 224);

      // Progress track
      const barX = 40;
      const barY = h - 42;
      const barW = w - 80;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(barX, barY, barW, 8);
      const pct = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
      ctx.fillStyle = currentAccent.hex || '#8b5cf6';
      ctx.fillRect(barX, barY, barW * pct, 8);
    };

    if (isPipActive) {
      drawPipFrame();
      pipTimerRef.current = window.setInterval(drawPipFrame, 400);
    } else if (pipTimerRef.current) {
      clearInterval(pipTimerRef.current);
      pipTimerRef.current = null;
    }

    return () => {
      if (pipTimerRef.current) {
        clearInterval(pipTimerRef.current);
        pipTimerRef.current = null;
      }
    };
  }, [isPipActive, currentTrack, currentTime, duration, currentAccent.hex]);

  if (!isFullPlayerOpen || !currentTrack) return null;

  const isFav = isFavorite(currentTrack.id);
  const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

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

  const handleTogglePiP = async () => {
    // On native iOS / Android, swap directly to the real original YouTube video
    // instead of opening a fake muted canvas "LIVE" stream.
    if (isNative || hasIosBridge) {
      setIsPipActive(false);
      setIsVideoModeActive((prev) => !prev);
      return;
    }

    try {
      let videoEl = document.getElementById('pip-canvas-video') as any;
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setIsPipActive(false);
        return;
      }
      if (videoEl && videoEl.webkitPresentationMode === 'picture-in-picture') {
        videoEl.webkitSetPresentationMode('inline');
        setIsPipActive(false);
        return;
      }

      let canvas = document.getElementById('pip-canvas') as HTMLCanvasElement | null;
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'pip-canvas';
        canvas.width = 640;
        canvas.height = 360;
        canvas.style.position = 'fixed';
        canvas.style.width = '1px';
        canvas.style.height = '1px';
        canvas.style.opacity = '0.001';
        canvas.style.pointerEvents = 'none';
        canvas.style.bottom = '0';
        canvas.style.right = '0';
        document.body.appendChild(canvas);
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, 640, 360);
      }

      if (!videoEl) {
        const stream = (canvas as any).captureStream ? (canvas as any).captureStream(15) : null;
        if (!stream) {
          setIsVideoModeActive((prev) => !prev);
          return;
        }
        videoEl = document.createElement('video');
        videoEl.id = 'pip-canvas-video';
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('webkit-playsinline', '');
        videoEl.style.position = 'fixed';
        videoEl.style.width = '2px';
        videoEl.style.height = '2px';
        videoEl.style.opacity = '0.001';
        videoEl.style.pointerEvents = 'none';
        videoEl.style.bottom = '0';
        videoEl.style.right = '0';
        videoEl.srcObject = stream;
        videoEl.addEventListener('enterpictureinpicture', () => setIsPipActive(true));
        videoEl.addEventListener('leavepictureinpicture', () => setIsPipActive(false));
        videoEl.addEventListener('webkitpresentationmodechanged', () => {
          setIsPipActive(videoEl.webkitPresentationMode === 'picture-in-picture');
        });
        document.body.appendChild(videoEl);
      }

      setIsPipActive(true);
      await videoEl.play();

      if (typeof videoEl.webkitSupportsPresentationMode === 'function' && videoEl.webkitSupportsPresentationMode('picture-in-picture')) {
        videoEl.webkitSetPresentationMode('picture-in-picture');
      } else if (document.pictureInPictureEnabled && typeof videoEl.requestPictureInPicture === 'function') {
        await videoEl.requestPictureInPicture();
      } else {
        setIsPipActive(false);
        setIsVideoModeActive((prev) => !prev);
      }
    } catch (e) {
      console.warn('PiP fallback to inline video mode:', e);
      setIsPipActive(false);
      setIsVideoModeActive((prev) => !prev);
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white overflow-hidden animate-slide-up select-none">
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

      {/* Liquid Glass Background Ambient Glow Blur */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-35">
        <img
          src={currentTrack.highResThumbnail || currentTrack.thumbnail}
          alt=""
          className="w-full h-full object-cover filter blur-3xl scale-150 transform transition-all duration-1000"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/95 to-black" />
      </div>

      {/* Header Bar */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-4">
        <button
          onClick={() => setIsFullPlayerOpen(false)}
          className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <ChevronDown className="w-6 h-6" />
        </button>

        <div className="text-center">
          <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">Tocando em Oblivion</p>
          <p className="text-xs font-semibold text-zinc-300">{currentTrack.category || 'Música'}</p>
        </div>

        <button
          onClick={() => setIsShareModalOpen(true)}
          className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          title="Compartilhar"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content Area */}
      <div
        ref={scrollContainerRef}
        className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 py-4 max-w-md mx-auto w-full overflow-y-auto no-scrollbar"
      >
        {/* Artwork / Video Container */}
        <div className="w-full flex flex-col items-center justify-center my-auto pt-2 pb-4">
          {isVideoModeActive ? (
            hasIosBridge ? (
              <div
                ref={videoSlotRef}
                className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-black flex items-center justify-center"
              >
                {anyOverlayOpen && (
                  <img
                    src={currentTrack.highResThumbnail || currentTrack.thumbnail}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover opacity-50"
                  />
                )}
              </div>
            ) : (
              <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-black">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${currentTrack.id}?autoplay=1&controls=1&modestbranding=1&rel=0&playsinline=1&start=${Math.floor(currentTime)}`}
                  title={currentTrack.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )
          ) : (
            <div className="relative w-72 h-72 sm:w-80 sm:h-80 rounded-3xl overflow-hidden shadow-[0_15px_50px_rgba(0,0,0,0.9)] border border-white/10 group">
              <img
                src={currentTrack.highResThumbnail || currentTrack.thumbnail}
                alt={currentTrack.title}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80" />
              
              {/* Subtle Liquid Glass Pill Tag */}
              <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-bold text-white tracking-wide">
                Áudio High Quality
              </div>
            </div>
          )}
        </div>

        {/* Metadata & Actions Row */}
        <div className="w-full flex items-center justify-between gap-4 mt-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold text-white truncate tracking-tight">{currentTrack.title}</h2>
            <button
              onClick={() => openChannelModal(currentTrack.artist)}
              className="text-sm font-medium text-zinc-400 truncate mt-0.5 hover:text-violet-300 hover:underline transition-colors flex items-center gap-1 group text-left"
            >
              <span className="truncate">{currentTrack.artist}</span>
              <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-violet-400 shrink-0" />
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => toggleFavorite(currentTrack)}
              className={`p-3 rounded-full transition-transform active:scale-75 ${
                isFav ? 'text-rose-500 bg-rose-500/10' : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Heart className={`w-6 h-6 ${isFav ? 'fill-rose-500' : ''}`} />
            </button>

            <button
              onClick={() => setIsPlaylistModalOpen(true)}
              className="p-3 rounded-full text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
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
        <div className="w-full space-y-2 mt-6">
          <div className="relative group">
            <input
              type="range"
              min="0"
              max={duration || 100}
              step="0.1"
              value={currentTime}
              onChange={handleSeekChange}
              className="w-full h-1.5 bg-zinc-800/90 rounded-lg appearance-none cursor-pointer accent-violet-500 focus:outline-none"
              style={{
                background: `linear-gradient(to right, ${currentAccent.hex} ${progressPercent}%, #27272a ${progressPercent}%)`,
              }}
            />
          </div>

          <div className="flex justify-between text-xs font-mono font-medium text-zinc-400">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Main Controls Bar */}
        <div className="w-full flex items-center justify-between my-6">
          <button
            onClick={toggleShuffle}
            className={`p-3 rounded-full transition-colors ${
              isShuffle ? currentAccent.textClass : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Shuffle className="w-5 h-5" />
          </button>

          <button
            onClick={previousTrack}
            className="p-3 rounded-full text-zinc-200 hover:text-white transition-transform active:scale-90"
          >
            <SkipBack className="w-7 h-7 fill-current" />
          </button>

          <button
            onClick={togglePlayPause}
            className={`w-16 h-16 rounded-full ${currentAccent.bgClass} text-white flex items-center justify-center shadow-2xl ${currentAccent.glowClass} transition-transform active:scale-90`}
          >
            {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
          </button>

          <button
            onClick={nextTrack}
            className="p-3 rounded-full text-zinc-200 hover:text-white transition-transform active:scale-90"
          >
            <SkipForward className="w-7 h-7 fill-current" />
          </button>

          <button
            onClick={toggleRepeat}
            className={`p-3 rounded-full transition-colors ${
              repeatMode !== 'off' ? currentAccent.textClass : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
          </button>
        </div>

        {/* Bottom Utility Tools Bar */}
        <div className="w-full flex items-center justify-between pt-3 border-t border-white/5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-zinc-400">
          {/* Playback Speed Popover */}
          <div className="relative">
            <button
              onClick={() => setShowSpeedMenu((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 rounded-2xl bg-white/5 border border-white/10 hover:text-white"
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>{playbackRate}x</span>
            </button>

            {showSpeedMenu && (
              <div className="absolute bottom-12 left-0 bg-zinc-950/95 border border-white/10 rounded-2xl p-2 shadow-2xl grid grid-cols-3 gap-1 w-48 z-20 backdrop-blur-xl">
                {speeds.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setPlaybackRate(s);
                      setShowSpeedMenu(false);
                    }}
                    className={`py-1.5 text-xs font-semibold rounded-xl ${
                      playbackRate === s ? `${currentAccent.bgClass} text-white` : 'text-zinc-400 hover:bg-white/10'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sleep Timer */}
          <button
            onClick={() => setIsSleepModalOpen(true)}
            className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 rounded-2xl bg-white/5 border border-white/10 hover:text-white ${
              sleepTimerMinutes !== null ? currentAccent.textClass : ''
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>{sleepTimerMinutes !== null ? `${sleepTimerMinutes}m` : 'Timer'}</span>
          </button>

          {/* Queue Drawer Button */}
          <button
            onClick={() => setIsQueueOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 rounded-2xl bg-white/5 border border-white/10 hover:text-white"
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Fila</span>
          </button>

          {/* Battery Saver Button */}
          <button
            onClick={() => setIsBatterySaverOpen(true)}
            className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
            title="Modo Economia de Bateria"
          >
            <Battery className="w-4 h-4" />
          </button>

          {/* Download Button (Copies link and opens y2meta.is) */}
          <button
            onClick={handleDownloadClick}
            className="p-2.5 rounded-2xl bg-white/5 border border-white/10 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors"
            title="Baixar Áudio / Vídeo (Copiar link e abrir y2meta)"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* PiP Button */}
          <button
            onClick={handleTogglePiP}
            className={`p-2.5 rounded-2xl border transition-colors ${
              isPipActive || isVideoModeActive
                ? `${currentAccent.bgClass} text-white border-transparent shadow-lg`
                : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
            title="Picture-in-Picture (PiP)"
          >
            <PictureInPicture2 className="w-4 h-4" />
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
      <QueueDrawer isOpen={isQueueOpen} onClose={() => setIsQueueOpen(false)} />
    </div>
  );
};
