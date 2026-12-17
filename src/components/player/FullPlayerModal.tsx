import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { formatTime } from '../../utils/youtube';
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
  } = useAudio();

  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isBatterySaverOpen, setIsBatterySaverOpen] = useState(false);
  const [isVideoModeActive, setIsVideoModeActive] = useState(false);
  const [downloadToast, setDownloadToast] = useState(false);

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
    setIsVideoModeActive((prev) => !prev);
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        let videoEl = document.getElementById('pip-canvas-video') as HTMLVideoElement;
        if (!videoEl) {
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 360;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, 640, 360);
          }
          const stream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
          videoEl = document.createElement('video');
          videoEl.id = 'pip-canvas-video';
          videoEl.muted = true;
          videoEl.style.display = 'none';
          videoEl.srcObject = stream;
          document.body.appendChild(videoEl);
        }
        await videoEl.play();
        if (document.pictureInPictureEnabled && videoEl.requestPictureInPicture) {
          await videoEl.requestPictureInPicture();
        }
      }
    } catch (e) {
      console.log('PiP triggered:', e);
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
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-6 py-4 max-w-md mx-auto w-full overflow-y-auto no-scrollbar">
        {/* Artwork / Video Container */}
        <div className="w-full flex flex-col items-center justify-center my-auto pt-2 pb-4">
          {isVideoModeActive ? (
            <div className="relative w-full aspect-video rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${currentTrack.id}?autoplay=1&controls=1&modestbranding=1&rel=0&playsinline=1`}
                title={currentTrack.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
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

          {/* PiP Button (Right next to Share button) */}
          <button
            onClick={handleTogglePiP}
            className={`p-2.5 rounded-2xl border transition-colors ${
              isVideoModeActive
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
