import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useAudio, usePlaybackTime } from '../../context/AudioContext';
import {
  getIosNativePlayerHandler,
  isCapacitorNative,
  isIosDevice,
  requestAndroidNativePip,
  sendIosNativePlayerCommand,
  syncAndroidNativePlayback,
} from '../../utils/native';
import { fetchNativeAudioStreamUrl } from '../../utils/youtube';

const MAX_CONSECUTIVE_ERRORS = 2;

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<any> | null = null;

function loadYouTubeIframeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    let poll = 0;
    let timeoutId = 0;

    const cleanupTimers = () => {
      if (poll) {
        window.clearInterval(poll);
        poll = 0;
      }
      if (timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutId = 0;
      }
    };

    const resolveOnce = (yt: any) => {
      if (settled) return;
      settled = true;
      cleanupTimers();
      resolve(yt);
    };

    const rejectOnce = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanupTimers();
      ytApiPromise = null;
      reject(err);
    };

    const existing = window.onYouTubeIframeAPIReady;
    const prevHandler =
      existing && !(existing as any).__oblivionWrapped ? existing : undefined;

    const handler = () => {
      if (typeof prevHandler === 'function') {
        try {
          prevHandler();
        } catch {
          // ignore external handler errors
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolveOnce(window.YT);
      }
    };
    (handler as any).__oblivionWrapped = true;
    window.onYouTubeIframeAPIReady = handler;

    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        try {
          script.remove();
        } catch {
          // ignore
        }
        rejectOnce(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }

    poll = window.setInterval(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        resolveOnce(window.YT);
      }
    }, 100);

    timeoutId = window.setTimeout(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        resolveOnce(window.YT);
      } else {
        rejectOnce(new Error('YouTube IFrame API timeout'));
      }
    }, 12000);
  });

  return ytApiPromise;
}

/**
 * Generates a real 2-second silent PCM WAV Blob URL so iOS Safari / WebKit
 * keeps an active AVAudioSession rather than discarding a 0-byte header.
 */
function createSilentWavBlobUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * 2;
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples, true);

  const samples = new Uint8Array(buffer, 44);
  samples.fill(128);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export const HiddenYouTubeEngine: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    volume,
    isMuted,
    playbackRate,
    setYtPlayerInstance,
    playGestureHandlerRef,
    isAutoplayMuted,
    setIsAutoplayMuted,
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    videoSlotRect,
  } = useAudio();
  const { currentTime, duration } = usePlaybackTime();

  const isNative = isCapacitorNative();
  const isIosNative = isNative && isIosDevice();
  const isAndroidNative = isNative && !isIosNative;
  const [hasIosBridge, setHasIosBridge] = useState<boolean>(() => Boolean(getIosNativePlayerHandler()));
  const [iosBridgeTimedOut, setIosBridgeTimedOut] = useState<boolean>(false);
  const [isAndroidPipActive, setIsAndroidPipActive] = useState<boolean>(false);
  const [isWebPipActive, setIsWebPipActive] = useState<boolean>(false);

  // Android / older iOS fallback: direct <audio> stream, then iframe
  const [nativeUseIframeFallbackForId, setNativeUseIframeFallbackForId] = useState<string | null>(null);
  const [androidAudioFallbackForId, setAndroidAudioFallbackForId] = useState<string | null>(null);
  const waitingForIosBridge = isIosNative && !hasIosBridge && !iosBridgeTimedOut;

  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const ytReadyRef = useRef<boolean>(false);
  const ytPlayerObjRef = useRef<any>(null);
  const playerRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<any>(null);
  const kickTimersRef = useRef<number[]>([]);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipStreamRef = useRef<MediaStream | null>(null);
  const pipImageRef = useRef<HTMLImageElement | null>(null);
  const pipImageUrlRef = useRef<string>('');
  const lastLoadedTrackIdRef = useRef<string | null>(null);
  const pendingTrackToLoadRef = useRef<{ videoId: string; autoplay: boolean } | null>(null);
  const loadTokenRef = useRef<number>(0);
  const consecutiveErrorsRef = useRef<number>(0);
  const iosTimeRef = useRef<number>(0);
  const iosDurationRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);
  const isAutoplayMutedRef = useRef<boolean>(isAutoplayMuted);
  const playbackRateRef = useRef<number>(playbackRate);
  const currentTrackIdRef = useRef<string | null>(currentTrack?.id || null);
  const currentTrackRef = useRef(currentTrack);
  const currentTimeRef = useRef<number>(currentTime || 0);
  const durationRef = useRef<number>(duration || 0);
  const lastTrackLoadAtRef = useRef<number>(0);
  const lastBackgroundTransitionAtRef = useRef<number>(0);
  const audioBridgeRef = useRef<any>(null);
  const nativeFallbackRef = useRef<string | null>(nativeUseIframeFallbackForId);
  const androidAudioFallbackRef = useRef<string | null>(androidAudioFallbackForId);
  const callbacksRef = useRef<{
    applyDesiredVolume: (target: any) => void;
    clearKickTimers: () => void;
    handleFatalTrackError: (source: string, err: unknown) => void;
    handlePlaybackEnded: () => void;
    scheduleAutoplayKick: (target: any) => void;
    setYtPlayerInstance: (player: any) => void;
    togglePlayPause: () => void;
  }>({
    applyDesiredVolume: () => {},
    clearKickTimers: () => {},
    handleFatalTrackError: () => {},
    handlePlaybackEnded: () => {},
    scheduleAutoplayKick: () => {},
    setYtPlayerInstance: () => {},
    togglePlayPause: () => {},
  });

  isPlayingRef.current = isPlaying;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isAutoplayMutedRef.current = isAutoplayMuted;
  playbackRateRef.current = playbackRate;
  currentTrackIdRef.current = currentTrack?.id || null;
  currentTrackRef.current = currentTrack;
  currentTimeRef.current = currentTime || 0;
  durationRef.current = duration || 0;
  nativeFallbackRef.current = nativeUseIframeFallbackForId;
  androidAudioFallbackRef.current = androidAudioFallbackForId;

  // Keep PiP bridge canvas frame synchronized with current track/time without touching the single YouTube iframe
  const drawPipBridgeFrame = useCallback(() => {
    const canvas = pipCanvasRef.current;
    if (!canvas) return;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const trk = currentTrackRef.current;
      const t = Math.max(0, currentTimeRef.current || 0);
      const d = Math.max(0, durationRef.current || 0);
      const playing = isPlayingRef.current;

      ctx.fillStyle = '#07070b';
      ctx.fillRect(0, 0, w, h);

      // Draw thumbnail if loaded without CORS taint
      const img = pipImageRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = w / h;
        let drawW = w;
        let drawH = h;
        let drawX = 0;
        let drawY = 0;
        if (imgAspect > boxAspect) {
          drawW = h * imgAspect;
          drawX = (w - drawW) / 2;
        } else {
          drawH = w / imgAspect;
          drawY = (h - drawH) / 2;
        }
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        const grad = ctx.createLinearGradient(0, h * 0.42, 0, h);
        grad.addColorStop(0, 'rgba(0,0,0,0.08)');
        grad.addColorStop(1, 'rgba(0,0,0,0.88)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#141024');
        grad.addColorStop(1, '#050508');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Subtle live pulse dot so frame stays active
      ctx.fillStyle = playing ? '#a855f7' : '#71717a';
      const pulse = playing ? 4 + Math.sin(Date.now() / 350) * 1.5 : 4;
      ctx.beginPath();
      ctx.arc(28, 28, pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(playing ? 'Oblivion' : 'Pausado', 44, 34);

      if (trk) {
        const title = trk.title || 'Oblivion';
        const artist = trk.artist || '';
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 22px system-ui, -apple-system, sans-serif';
        const maxChars = 36;
        const clippedTitle = title.length > maxChars ? `${title.slice(0, maxChars - 1)}…` : title;
        ctx.fillText(clippedTitle, 24, h - 54);

        if (artist) {
          ctx.fillStyle = 'rgba(255,255,255,0.72)';
          ctx.font = '500 16px system-ui, -apple-system, sans-serif';
          const clippedArtist = artist.length > 42 ? `${artist.slice(0, 41)}…` : artist;
          ctx.fillText(clippedArtist, 24, h - 30);
        }
      }

      // Progress bar
      const barX = 24;
      const barY = h - 14;
      const barW = w - 48;
      const progress = d > 0 ? Math.min(1, Math.max(0, t / d)) : 0;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(barX, barY, barW * progress, 4);
    } catch {
      // ignore canvas errors (e.g. tainted image or unavailable context)
    }
  }, []);

  const ensurePipBridgeStream = useCallback(() => {
    if (isAndroidNative || hasIosBridge || typeof document === 'undefined') return null;
    const video = pipVideoRef.current;
    if (!video) return null;

    if (!pipCanvasRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      pipCanvasRef.current = canvas;
    }

    const canvas = pipCanvasRef.current;
    drawPipBridgeFrame();

    if (!pipStreamRef.current && typeof (canvas as any).captureStream === 'function') {
      try {
        const stream = (canvas as any).captureStream(4) as MediaStream;
        pipStreamRef.current = stream;
        if (video.srcObject !== stream) {
          video.srcObject = stream;
        }
        window.requestAnimationFrame(() => {
          drawPipBridgeFrame();
          window.requestAnimationFrame(() => drawPipBridgeFrame());
        });
      } catch {
        return null;
      }
    }
    return video;
  }, [drawPipBridgeFrame, hasIosBridge, isAndroidNative]);

  const requestPip = useCallback(async (manual = false) => {
    const notifyStatus = (ok: boolean, reason?: string) => {
      if (manual) {
        window.dispatchEvent(new CustomEvent('oblivion-pip-status', { detail: { ok, reason } }));
      }
    };

    if (isAndroidNative) {
      const ok = requestAndroidNativePip();
      notifyStatus(ok, ok ? undefined : 'unsupported');
      return ok;
    }
    if (hasIosBridge) {
      const ok = sendIosNativePlayerCommand({ cmd: 'enterPip' });
      if (!ok) notifyStatus(false, 'unsupported');
      return ok;
    }
    const video = ensurePipBridgeStream();
    if (!video) {
      notifyStatus(false, 'unsupported');
      return false;
    }
    if (video.paused) {
      // Keep play() synchronous without awaiting so iOS/Safari user activation is preserved
      video.play().catch(() => {});
    }

    const wkVideo = video as HTMLVideoElement & {
      webkitSupportsPresentationMode?: (mode: string) => boolean;
      webkitPresentationMode?: string;
      webkitSetPresentationMode?: (mode: string) => void;
    };
    const hasSafariWkPip =
      typeof wkVideo.webkitSupportsPresentationMode === 'function' &&
      typeof wkVideo.webkitSetPresentationMode === 'function' &&
      wkVideo.webkitSupportsPresentationMode('picture-in-picture');

    // 1. Standard Picture-in-Picture API
    try {
      const doc = document as Document & { pictureInPictureEnabled?: boolean; pictureInPictureElement?: Element | null };
      if (doc.pictureInPictureEnabled && !video.disablePictureInPicture && typeof video.requestPictureInPicture === 'function') {
        if (doc.pictureInPictureElement === video) {
          notifyStatus(true);
          return true;
        }
        if (video.readyState < 1 && !hasSafariWkPip) {
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              video.removeEventListener('loadedmetadata', finish);
              resolve();
            };
            video.addEventListener('loadedmetadata', finish, { once: true });
            window.setTimeout(finish, 450);
          });
        }
        if (video.readyState >= 1) {
          await video.requestPictureInPicture();
          notifyStatus(true);
          return true;
        }
      }
    } catch {
      // fall through to Safari presentation mode
    }

    // 2. Safari webkitSetPresentationMode fallback (e.g. iOS Safari)
    try {
      if (hasSafariWkPip && wkVideo.webkitPresentationMode !== 'picture-in-picture') {
        wkVideo.webkitSetPresentationMode?.('picture-in-picture');
        notifyStatus(true);
        return true;
      }
    } catch {
      // ignore
    }

    notifyStatus(false, 'unsupported');
    return false;
  }, [ensurePipBridgeStream, hasIosBridge, isAndroidNative]);

  const clearKickTimers = useCallback(() => {
    kickTimersRef.current.forEach((id) => window.clearTimeout(id));
    kickTimersRef.current = [];
  }, []);

  // Ensure silent keep-alive audio element exists early on Web
  const ensureSilentAudio = useCallback(() => {
    if (isNative || typeof document === 'undefined') return null;
    if (!silentAudioRef.current) {
      const url = createSilentWavBlobUrl();
      silentUrlRef.current = url;
      const audio = document.createElement('audio');
      audio.src = url;
      audio.loop = true;
      audio.volume = 0.01;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      silentAudioRef.current = audio;
    }
    return silentAudioRef.current;
  }, [isNative]);

  // Synchronously unlock browser audio session inside the user's tap gesture
  const unlockAudioInGesture = useCallback(() => {
    if (isNative) return;
    const silent = ensureSilentAudio();
    if (silent) {
      silent.play().catch(() => {});
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }, [ensureSilentAudio, isNative]);

  const applyDesiredVolume = useCallback((target: any) => {
    if (!target) return;
    try {
      if (isMutedRef.current) {
        target.mute?.();
      } else {
        target.unMute?.();
        target.setVolume?.(volumeRef.current > 0 ? volumeRef.current : 85);
      }
    } catch {
      // ignore
    }
  }, []);

  // Guaranteed unmuted start loop: retries unMute() + setVolume() + playVideo()
  // until the video actually enters PLAYING (1) or BUFFERING (3), never muting.
  const scheduleAutoplayKick = useCallback(
    (target: any) => {
      clearKickTimers();
      if (!target || hasIosBridge) return;

      const isAlreadyActive = () => {
        try {
          const st = typeof target.getPlayerState === 'function' ? target.getPlayerState() : -1;
          return st === 1 || st === 3; // PLAYING or BUFFERING
        } catch {
          return false;
        }
      };

      const attemptUnmuted = () => {
        if (!isPlayingRef.current || !currentTrackIdRef.current) return;
        if (isAlreadyActive()) {
          if (isAutoplayMutedRef.current && !isMutedRef.current) {
            try {
              target.unMute?.();
              target.setVolume?.(volumeRef.current > 0 ? volumeRef.current : 85);
              setIsAutoplayMuted(false);
            } catch {
              // ignore
            }
          }
          return;
        }
        try {
          applyDesiredVolume(target);
          target.playVideo?.();
        } catch {
          // ignore
        }
      };

      kickTimersRef.current = [
        window.setTimeout(attemptUnmuted, 100),
        window.setTimeout(attemptUnmuted, 280),
        window.setTimeout(attemptUnmuted, 550),
        window.setTimeout(attemptUnmuted, 950),
        window.setTimeout(attemptUnmuted, 1500),
      ];
    },
    [applyDesiredVolume, clearKickTimers, hasIosBridge, setIsAutoplayMuted]
  );

  // Auto-unmute on very next interaction if browser forced muted autoplay
  useEffect(() => {
    if (!isAutoplayMuted) return;
    const handleUnlock = () => {
      const target = playerRef.current;
      if (!target) return;
      try {
        target.unMute?.();
        target.setVolume?.(volumeRef.current > 0 ? volumeRef.current : 85);
        if (isPlayingRef.current) target.playVideo?.();
      } catch {
        // ignore
      }
      setIsAutoplayMuted(false);
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, capture: true });
    window.addEventListener('touchstart', handleUnlock, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock, { capture: true } as EventListenerOptions);
      window.removeEventListener('touchstart', handleUnlock, { capture: true } as EventListenerOptions);
    };
  }, [isAutoplayMuted, setIsAutoplayMuted]);

  const handleFatalTrackError = useCallback(
    (source: string, err: unknown) => {
      consecutiveErrorsRef.current += 1;
      console.warn(`Playback error (${source}, count=${consecutiveErrorsRef.current}):`, err);

      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        console.warn('Reached max consecutive playback errors; pausing to prevent skip loop.');
        if (isPlayingRef.current) {
          togglePlayPause();
        }
        return;
      }

      handlePlaybackEnded();
    },
    [handlePlaybackEnded, togglePlayPause]
  );

  // Detect async attachment of OblivionNativePlayer in AppDelegate.swift
  useEffect(() => {
    if (!isIosNative || hasIosBridge) return;

    const checkBridge = () => {
      if (getIosNativePlayerHandler()) {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
          audioRef.current.load();
        }
        lastLoadedTrackIdRef.current = null;
        setHasIosBridge(true);
        setIosBridgeTimedOut(false);
        return true;
      }
      return false;
    };

    if (checkBridge()) return;

    const onReady = () => {
      checkBridge();
    };
    window.addEventListener('oblivion-native-ready', onReady);
    const interval = window.setInterval(checkBridge, 100);
    const timeout = window.setTimeout(() => {
      if (!checkBridge()) {
        setIosBridgeTimedOut(true);
      }
    }, 2500);

    return () => {
      window.removeEventListener('oblivion-native-ready', onReady);
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [isIosNative, hasIosBridge]);

  // ------------------------------------------------------------------
  // 1. iOS Native WKWebView Bridge (https://com.app.oblivion Referer -> Zero Error 153)
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!hasIosBridge) return;
    const handler = getIosNativePlayerHandler();
    if (!handler) return;

    const send = (msg: Record<string, any>) => {
      sendIosNativePlayerCommand(msg);
    };

    const bridge = {
      loadVideoById: (id: string) => {
        if (!id) return;
        lastLoadedTrackIdRef.current = id;
        lastTrackLoadAtRef.current = Date.now();
        iosTimeRef.current = 0;
        iosDurationRef.current = 0;
        send({ cmd: 'load', videoId: id });
      },
      playVideo: () => send({ cmd: 'play' }),
      pauseVideo: () => send({ cmd: 'pause' }),
      stopVideo: () => send({ cmd: 'pause' }),
      seekTo: (seconds: number) => {
        if (isFinite(seconds)) {
          iosTimeRef.current = Math.max(0, seconds);
          send({ cmd: 'seek', seconds: iosTimeRef.current });
        }
      },
      getCurrentTime: () => iosTimeRef.current,
      getDuration: () => iosDurationRef.current,
      setVolume: (vol: number) => send({ cmd: 'volume', volume: vol }),
      mute: () => send({ cmd: 'mute' }),
      unMute: () => send({ cmd: 'unmute' }),
      setPlaybackRate: (rate: number) => send({ cmd: 'rate', rate }),
    };

    playerRef.current = bridge;
    setYtPlayerInstance(bridge);

    const onNativeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || typeof detail !== 'object') return;

      if (detail.type === 'ready') {
        send({ cmd: 'volume', volume: isMutedRef.current ? 0 : volumeRef.current });
        send({ cmd: 'rate', rate: playbackRateRef.current || 1 });
        if (isPlayingRef.current) {
          send({ cmd: 'play' });
        }
      } else if (detail.type === 'time') {
        const t = Number(detail.currentTime) || 0;
        const d = Number(detail.duration) || 0;
        iosTimeRef.current = t;
        if (d > 0) iosDurationRef.current = d;
        updateCurrentTimeFromPlayer(t, d);
      } else if (detail.type === 'state') {
        if (detail.state === 1) {
          consecutiveErrorsRef.current = 0;
          if (!isPlayingRef.current && Date.now() - lastTrackLoadAtRef.current > 800) {
            togglePlayPause();
          }
        } else if (detail.state === 2) {
          if (isPlayingRef.current && detail.inForeground && Date.now() - lastTrackLoadAtRef.current > 1500) {
            togglePlayPause();
          }
        } else if (detail.state === 0) {
          consecutiveErrorsRef.current = 0;
          handlePlaybackEnded();
        } else if (detail.state === 5 && isPlayingRef.current) {
          send({ cmd: 'play' });
        }
      } else if (detail.type === 'remote') {
        if (detail.action === 'play' && !isPlayingRef.current) {
          togglePlayPause();
        } else if (detail.action === 'pause' && isPlayingRef.current) {
          togglePlayPause();
        } else if (detail.action === 'next') {
          nextTrack();
        } else if (detail.action === 'previous') {
          previousTrack();
        } else if (detail.action === 'seek') {
          const s = Number(detail.seconds);
          if (isFinite(s)) seek(s);
        }
      } else if (detail.type === 'pip') {
        window.dispatchEvent(
          new CustomEvent('oblivion-pip-status', {
            detail: { ok: true, active: Boolean(detail.active), restored: Boolean(detail.restored) },
          })
        );
      } else if (detail.type === 'pipError') {
        window.dispatchEvent(
          new CustomEvent('oblivion-pip-status', {
            detail: { ok: false, reason: detail.reason || 'not_possible' },
          })
        );
      } else if (detail.type === 'error') {
        handleFatalTrackError(`ios-native-player:${detail.code}`, detail);
      }
    };

    window.addEventListener('oblivion-player-event', onNativeEvent);
    return () => {
      window.removeEventListener('oblivion-player-event', onNativeEvent);
    };
  }, [
    hasIosBridge,
    setYtPlayerInstance,
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
    handleFatalTrackError,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
  ]);

  // Keep native iOS Lock Screen / Control Center Now Playing info in sync
  useEffect(() => {
    if (!hasIosBridge || !currentTrack) return;
    sendIosNativePlayerCommand({
      cmd: 'nowPlaying',
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: 'Oblivion',
      artworkUrl: currentTrack.highResThumbnail || currentTrack.thumbnail || '',
      duration: Math.max(0, iosDurationRef.current || currentTrack.duration || 0),
      currentTime: Math.max(0, iosTimeRef.current || 0),
      isPlaying,
      playbackRate: playbackRate || 1,
    });
  }, [hasIosBridge, currentTrack?.id, currentTrack?.title, currentTrack?.artist, isPlaying, playbackRate]);

  // ------------------------------------------------------------------
  // 2. Android / fallback native direct <audio> stream via CapacitorHttp
  // ------------------------------------------------------------------
  const loadNativeAudioForTrack = useCallback(
    async (videoId: string) => {
      if (hasIosBridge) return;
      const audio = audioRef.current;
      if (!audio) return;

      const token = ++loadTokenRef.current;
      lastLoadedTrackIdRef.current = videoId;
      nativeFallbackRef.current = null;
      setNativeUseIframeFallbackForId((prev) => (prev === videoId ? null : prev));
      if (audioBridgeRef.current) {
        playerRef.current = audioBridgeRef.current;
        setYtPlayerInstance(audioBridgeRef.current);
      }

      try {
        audio.pause();
        const stream = await fetchNativeAudioStreamUrl(videoId);
        if (loadTokenRef.current !== token || getIosNativePlayerHandler()) return;

        if (!stream?.url) {
          if (isAndroidNative) {
            handleFatalTrackError('android-audio-stream-missing', 'No stream URL');
            return;
          }
          console.warn('No direct native audio stream for track; trying iframe fallback:', videoId);
          audio.removeAttribute('src');
          audio.load();
          nativeFallbackRef.current = videoId;
          setNativeUseIframeFallbackForId(videoId);
          return;
        }

        audio.src = stream.url;
        audio.volume = isMutedRef.current ? 0 : Math.min(1, Math.max(0, volumeRef.current / 100));
        audio.playbackRate = playbackRateRef.current || 1;
        audio.load();

        if (isPlayingRef.current) {
          await audio.play().catch((playErr) => {
            console.warn('Native audio play() waiting or rejected:', playErr);
          });
        }
      } catch (err) {
        if (loadTokenRef.current !== token) return;
        if (isAndroidNative) {
          handleFatalTrackError('android-audio-stream-error', err);
          return;
        }
        console.warn('Error loading native audio stream; trying iframe fallback:', err);
        nativeFallbackRef.current = videoId;
        setNativeUseIframeFallbackForId(videoId);
      }
    },
    [hasIosBridge, isAndroidNative, setYtPlayerInstance, handleFatalTrackError]
  );

  useEffect(() => {
    if (!isNative || hasIosBridge || waitingForIosBridge) return;

    const audio = audioRef.current;
    if (!audio) return;

    const bridge = {
      loadVideoById: (id: string) => {
        if (id) loadNativeAudioForTrack(id);
      },
      playVideo: () => {
        const el = audioRef.current;
        if (el && el.src) el.play().catch(() => {});
      },
      pauseVideo: () => {
        audioRef.current?.pause();
      },
      stopVideo: () => {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
          audioRef.current.load();
        }
      },
      seekTo: (seconds: number) => {
        const el = audioRef.current;
        if (el && isFinite(seconds)) {
          try {
            el.currentTime = Math.max(0, seconds);
          } catch {
            // ignore
          }
        }
      },
      getCurrentTime: () => audioRef.current?.currentTime || 0,
      getDuration: () => {
        const d = audioRef.current?.duration;
        return d && isFinite(d) ? d : 0;
      },
      setVolume: (vol: number) => {
        const el = audioRef.current;
        if (el) {
          el.volume = Math.min(1, Math.max(0, vol / 100));
          el.muted = vol === 0;
        }
      },
      mute: () => {
        if (audioRef.current) audioRef.current.muted = true;
      },
      unMute: () => {
        if (audioRef.current) audioRef.current.muted = false;
      },
      setPlaybackRate: (rate: number) => {
        if (audioRef.current && rate > 0) audioRef.current.playbackRate = rate;
      },
    };

    audioBridgeRef.current = bridge;
    if (
      (isAndroidNative && androidAudioFallbackRef.current === currentTrackIdRef.current) ||
      (!isAndroidNative && nativeFallbackRef.current !== currentTrackIdRef.current)
    ) {
      playerRef.current = bridge;
      setYtPlayerInstance(bridge);
    }

    const onTimeUpdate = () => {
      const el = audioRef.current;
      if (!el) return;
      if (isAndroidNative && androidAudioFallbackRef.current !== currentTrackIdRef.current) return;
      if (!isAndroidNative && nativeFallbackRef.current === currentTrackIdRef.current) return;
      const dur = el.duration && isFinite(el.duration) ? el.duration : 0;
      updateCurrentTimeFromPlayer(el.currentTime || 0, dur);
    };
    const onPlaying = () => {
      consecutiveErrorsRef.current = 0;
    };
    const onEnded = () => {
      if (isAndroidNative && androidAudioFallbackRef.current !== currentTrackIdRef.current) return;
      if (!isAndroidNative && nativeFallbackRef.current === currentTrackIdRef.current) return;
      consecutiveErrorsRef.current = 0;
      handlePlaybackEnded();
    };
    const onError = () => {
      const trackId = currentTrackIdRef.current;
      if (!trackId || !audio.src) return;
      if (isAndroidNative) {
        handleFatalTrackError('android-native-audio', audio.error);
        return;
      }
      if (nativeFallbackRef.current !== trackId) {
        nativeFallbackRef.current = trackId;
        setNativeUseIframeFallbackForId(trackId);
      } else {
        handleFatalTrackError('native-audio', audio.error);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [
    isNative,
    isAndroidNative,
    hasIosBridge,
    waitingForIosBridge,
    loadNativeAudioForTrack,
    setYtPlayerInstance,
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
    handleFatalTrackError,
  ]);

  // Keep latest callbacks accessible inside the single persistent YT.Player instance
  // so changing currentTrack / queue / play state NEVER destroys or recreates the iframe!
  callbacksRef.current = {
    applyDesiredVolume,
    clearKickTimers,
    handleFatalTrackError,
    handlePlaybackEnded,
    scheduleAutoplayKick,
    setYtPlayerInstance,
    togglePlayPause,
  };

  // ------------------------------------------------------------------
  // 3. Single Persistent Web & Android YouTube IFrame API Instance
  // ------------------------------------------------------------------
  const shouldMountWebIframe = !hasIosBridge && !waitingForIosBridge && (!isNative || isAndroidNative);
  const shouldMountNativeFallbackIframe =
    !hasIosBridge &&
    !waitingForIosBridge &&
    isIosNative &&
    Boolean(currentTrack?.id) &&
    nativeUseIframeFallbackForId === currentTrack?.id;
  const activeWebIframeMount = shouldMountWebIframe || shouldMountNativeFallbackIframe;

  useEffect(() => {
    if (!activeWebIframeMount) return;
    if (ytReadyRef.current && playerRef.current) return;

    let cancelled = false;
    let localPlayer: any = null;
    let rafId = 0;
    const hostEl = ytMountRef.current;
    if (!hostEl) return;

    const targetDiv = document.createElement('div');
    targetDiv.style.width = '100%';
    targetDiv.style.height = '100%';
    hostEl.innerHTML = '';
    hostEl.appendChild(targetDiv);

    // Defer one frame so React 18 StrictMode's immediate unmount/remount never spawns & tears down a cross-origin YouTube iframe mid-boot
    rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      loadYouTubeIframeApi()
        .then((YT) => {
          if (cancelled || !targetDiv.isConnected || typeof YT?.Player !== 'function') return;
          let player: any;
          try {
            player = new YT.Player(targetDiv, {
              width: '100%',
              height: '100%',
              host: isIosNative ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com',
              playerVars: {
                autoplay: 1,
                controls: 1,
                disablekb: 0,
                fs: 1,
                modestbranding: 1,
                rel: 0,
                iv_load_policy: 3,
                playsinline: 1,
                enablejsapi: 1,
                ...(typeof window !== 'undefined' && /^https?:\/\//.test(window.location.origin)
                  ? { origin: window.location.origin }
                  : {}),
              },
              events: {
                onReady: (event: any) => {
                  if (cancelled) return;
                  const target = event.target;
                  ytReadyRef.current = true;
                  ytPlayerObjRef.current = target;
                  playerRef.current = target;
                  callbacksRef.current.setYtPlayerInstance(target);

                  try {
                    const iframe = target.getIframe?.();
                    if (iframe) {
                      iframe.allowFullscreen = true;
                      iframe.setAttribute('allowfullscreen', '');
                      iframe.setAttribute(
                        'allow',
                        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
                      );
                      iframe.setAttribute('playsinline', '1');
                      iframe.setAttribute('webkit-playsinline', '1');
                      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                    }
                  } catch {
                    // ignore
                  }

                  callbacksRef.current.applyDesiredVolume(target);
                  try {
                    target.setPlaybackRate?.(playbackRateRef.current || 1);
                  } catch {
                    // ignore
                  }

                  // If user already tapped a track while API was booting, load & play IMMEDIATELY!
                  const pending = pendingTrackToLoadRef.current;
                  const desiredId = pending?.videoId || (isPlayingRef.current ? currentTrackIdRef.current : null);
                  pendingTrackToLoadRef.current = null;
                  if (desiredId) {
                    lastLoadedTrackIdRef.current = desiredId;
                    lastTrackLoadAtRef.current = Date.now();
                    try {
                      callbacksRef.current.applyDesiredVolume(target);
                      target.loadVideoById?.({ videoId: desiredId, startSeconds: 0 });
                      target.playVideo?.();
                      callbacksRef.current.scheduleAutoplayKick(target);
                    } catch {
                      // ignore
                    }
                  }
                },
                onStateChange: (event: any) => {
                  if (cancelled) return;
                  const st = event.data;
                  if (st === 1) {
                    // PLAYING
                    consecutiveErrorsRef.current = 0;
                    callbacksRef.current.clearKickTimers();
                    if (!isPlayingRef.current && Date.now() - lastTrackLoadAtRef.current > 800) {
                      callbacksRef.current.togglePlayPause();
                    }
                  } else if (st === 3) {
                    // BUFFERING — active loading toward playback
                    consecutiveErrorsRef.current = 0;
                  } else if (st === 2) {
                    // PAUSED — never honor automatic pauses caused by backgrounding/minimizing/PiP
                    const recentlyBackgrounded = Date.now() - lastBackgroundTransitionAtRef.current < 2500;
                    const justLoaded = Date.now() - lastTrackLoadAtRef.current < 2200;
                    const isHidden = typeof document !== 'undefined' && document.visibilityState !== 'visible';
                    if ((isHidden || recentlyBackgrounded || justLoaded) && isPlayingRef.current) {
                      try {
                        callbacksRef.current.applyDesiredVolume(event.target);
                        event.target.playVideo?.();
                      } catch {
                        // ignore
                      }
                      return;
                    }
                    if (isPlayingRef.current && document.visibilityState === 'visible') {
                      callbacksRef.current.togglePlayPause();
                    }
                  } else if (st === 0) {
                    // ENDED
                    consecutiveErrorsRef.current = 0;
                    callbacksRef.current.clearKickTimers();
                    callbacksRef.current.handlePlaybackEnded();
                  } else if ((st === 5 || st === -1) && isPlayingRef.current && currentTrackIdRef.current) {
                    // CUED or UNSTARTED — kick directly into playing with sound!
                    try {
                      callbacksRef.current.applyDesiredVolume(event.target);
                      event.target.playVideo?.();
                    } catch {
                      // ignore
                    }
                  }
                },
                onError: (err: any) => {
                  if (cancelled) return;
                  callbacksRef.current.clearKickTimers();
                  const activeId = currentTrackIdRef.current;
                  if (isAndroidNative && activeId && androidAudioFallbackRef.current !== activeId) {
                    console.warn(`Android iframe error (${err?.data}); switching seamlessly to native audio stream:`, activeId);
                    androidAudioFallbackRef.current = activeId;
                    setAndroidAudioFallbackForId(activeId);
                    try {
                      playerRef.current?.stopVideo?.();
                    } catch {
                      // ignore
                    }
                    void loadNativeAudioForTrack(activeId);
                    return;
                  }
                  callbacksRef.current.handleFatalTrackError(`youtube-iframe:${err?.data}`, err);
                },
              },
            });
          } catch (err) {
            console.warn('YouTube Player construction warning:', err);
            return;
          }
          localPlayer = player;
          ytPlayerObjRef.current = player;
          playerRef.current = player;
        })
        .catch((err) => {
          console.warn('YouTube IFrame API init warning:', err);
        });
    });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      callbacksRef.current.clearKickTimers();
      if (localPlayer) {
        if (ytPlayerObjRef.current === localPlayer) {
          ytReadyRef.current = false;
          ytPlayerObjRef.current = null;
        }
        if (playerRef.current === localPlayer) {
          playerRef.current = null;
          callbacksRef.current.setYtPlayerInstance(null);
        }
        try {
          localPlayer.destroy?.();
        } catch {
          // ignore
        }
      } else {
        ytReadyRef.current = false;
        ytPlayerObjRef.current = null;
      }
      if (hostEl) hostEl.innerHTML = '';
    };
  }, [activeWebIframeMount, isIosNative, isAndroidNative, loadNativeAudioForTrack]);

  // ------------------------------------------------------------------
  // 4. Synchronous User-Gesture Handler (runs inside tap on ANY video card!)
  // ------------------------------------------------------------------
  useEffect(() => {
    playGestureHandlerRef.current = (videoId: string, isSameTrack: boolean) => {
      if (!videoId) return false;
      unlockAudioInGesture();
      setIsAutoplayMuted(false);

      // Prepare & start the persistent PiP bridge <video> inside the user gesture (Web/PWA/iOS Safari)
      if (!isAndroidNative && !hasIosBridge) {
        const pipVid = ensurePipBridgeStream();
        if (pipVid) {
          pipVid.play().catch(() => {});
        }
      }

      if (hasIosBridge) {
        if (isSameTrack) {
          sendIosNativePlayerCommand({ cmd: 'play' });
        } else {
          lastLoadedTrackIdRef.current = videoId;
          lastTrackLoadAtRef.current = Date.now();
          iosTimeRef.current = 0;
          iosDurationRef.current = 0;
          sendIosNativePlayerCommand({ cmd: 'load', videoId });
          sendIosNativePlayerCommand({ cmd: 'play' });
        }
        return true;
      }

      if (isIosNative && nativeFallbackRef.current !== videoId) {
        if (isSameTrack && audioRef.current?.src) {
          audioRef.current.play().catch(() => {});
          return true;
        }
        void loadNativeAudioForTrack(videoId);
        return true;
      }

      if (isAndroidNative) {
        if (!isSameTrack || androidAudioFallbackRef.current !== videoId) {
          androidAudioFallbackRef.current = null;
          setAndroidAudioFallbackForId(null);
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.removeAttribute('src');
            audioRef.current.load();
          }
          if (ytPlayerObjRef.current) {
            playerRef.current = ytPlayerObjRef.current;
            setYtPlayerInstance(ytPlayerObjRef.current);
          }
        } else if (audioRef.current?.src) {
          audioRef.current.play().catch(() => {});
          return true;
        }
      }

      const target = ytPlayerObjRef.current || playerRef.current;
      if (ytReadyRef.current && target && typeof target.loadVideoById === 'function') {
        playerRef.current = target;
        applyDesiredVolume(target);
        if (isSameTrack) {
          try {
            target.playVideo?.();
            scheduleAutoplayKick(target);
          } catch {
            // ignore
          }
          return true;
        }

        lastLoadedTrackIdRef.current = videoId;
        lastTrackLoadAtRef.current = Date.now();
        pendingTrackToLoadRef.current = null;
        try {
          target.loadVideoById({ videoId, startSeconds: 0 });
          target.playVideo?.();
          scheduleAutoplayKick(target);
          return true;
        } catch {
          return false;
        }
      }

      // API still booting on very first second after opening app — queue for onReady!
      pendingTrackToLoadRef.current = { videoId, autoplay: true };
      lastLoadedTrackIdRef.current = videoId;
      lastTrackLoadAtRef.current = Date.now();
      return true;
    };

    return () => {
      playGestureHandlerRef.current = null;
    };
  }, [
    applyDesiredVolume,
    ensurePipBridgeStream,
    hasIosBridge,
    isIosNative,
    isAndroidNative,
    loadNativeAudioForTrack,
    playGestureHandlerRef,
    scheduleAutoplayKick,
    setIsAutoplayMuted,
    setYtPlayerInstance,
    unlockAudioInGesture,
  ]);

  // ------------------------------------------------------------------
  // 5. Silent WAV keep-alive ONLY on Web
  // ------------------------------------------------------------------
  useEffect(() => {
    if (isNative) return;
    const silent = ensureSilentAudio();
    if (!silent) return;

    if (isPlaying) {
      silent.play().catch(() => {});
    } else {
      silent.pause();
    }
  }, [ensureSilentAudio, isNative, isPlaying]);

  useEffect(() => {
    return () => {
      clearKickTimers();
      if (silentAudioRef.current) silentAudioRef.current.pause();
      if (silentUrlRef.current) URL.revokeObjectURL(silentUrlRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearKickTimers]);

  // Load track artwork into CORS-safe image for the PiP bridge canvas
  useEffect(() => {
    if (isAndroidNative || hasIosBridge) return;
    const artUrl = currentTrack?.highResThumbnail || currentTrack?.thumbnail || '';
    if (!artUrl || artUrl === pipImageUrlRef.current) {
      drawPipBridgeFrame();
      return;
    }
    pipImageUrlRef.current = artUrl;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (pipImageUrlRef.current === artUrl) {
        pipImageRef.current = img;
        drawPipBridgeFrame();
      }
    };
    img.onerror = () => {
      if (pipImageUrlRef.current === artUrl) {
        pipImageRef.current = null;
        drawPipBridgeFrame();
      }
    };
    img.src = artUrl.startsWith('http')
      ? `${artUrl}${artUrl.includes('?') ? '&' : '?'}pipcors=1`
      : artUrl;
  }, [currentTrack?.thumbnail, currentTrack?.highResThumbnail, drawPipBridgeFrame, hasIosBridge, isAndroidNative]);

  // Keep Web/PWA/iOS Safari PiP bridge <video> synced with playback state & events (never pauses main player)
  useEffect(() => {
    if (isAndroidNative || hasIosBridge) return;
    const video = pipVideoRef.current as (HTMLVideoElement & { autoPictureInPicture?: boolean }) | null;
    if (!video) return;

    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');
    video.disablePictureInPicture = false;
    try {
      video.autoPictureInPicture = true;
    } catch {
      // ignore
    }

    const onEnterPip = () => setIsWebPipActive(true);
    const onLeavePip = () => {
      setIsWebPipActive(false);
      // Keep single YouTube player continuing smoothly when returning from PiP (never pause/reset)
      if (isPlayingRef.current && playerRef.current && typeof playerRef.current.playVideo === 'function') {
        try {
          playerRef.current.playVideo();
        } catch {
          // ignore
        }
      }
    };
    const onWkModeChange = () => {
      const wkVideo = video as HTMLVideoElement & { webkitPresentationMode?: string };
      const active = wkVideo.webkitPresentationMode === 'picture-in-picture';
      setIsWebPipActive(active);
      if (!active && isPlayingRef.current && playerRef.current && typeof playerRef.current.playVideo === 'function') {
        try {
          playerRef.current.playVideo();
        } catch {
          // ignore
        }
      }
    };

    video.addEventListener('enterpictureinpicture', onEnterPip);
    video.addEventListener('leavepictureinpicture', onLeavePip);
    video.addEventListener('webkitpresentationmodechanged', onWkModeChange as EventListener);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPip);
      video.removeEventListener('leavepictureinpicture', onLeavePip);
      video.removeEventListener('webkitpresentationmodechanged', onWkModeChange as EventListener);
    };
  }, [hasIosBridge, isAndroidNative]);

  useEffect(() => {
    if (isAndroidNative || hasIosBridge) return;
    const video = ensurePipBridgeStream();
    if (!video) return;
    if (isPlaying && currentTrack) {
      video.play().catch(() => {});
      const id = window.setInterval(drawPipBridgeFrame, 250);
      return () => window.clearInterval(id);
    }
    drawPipBridgeFrame();
    if (!isWebPipActive) {
      // Keep canvas frame updated while paused without tearing down srcObject
      return;
    }
  }, [currentTrack, drawPipBridgeFrame, ensurePipBridgeStream, hasIosBridge, isAndroidNative, isPlaying, isWebPipActive]);

  // Listen to explicit PiP requests & Android native PiP/notification events
  useEffect(() => {
    const onPipRequest = () => {
      void requestPip(true);
    };
    const onAndroidPipChange = (ev: Event) => {
      const active = Boolean((ev as CustomEvent)?.detail?.active);
      setIsAndroidPipActive(active);
    };
    const onAndroidPlaybackAction = (ev: Event) => {
      const action = (ev as CustomEvent)?.detail?.action;
      if (action === 'play' && !isPlayingRef.current) {
        togglePlayPause();
      } else if (action === 'pause' && isPlayingRef.current) {
        togglePlayPause();
      } else if (action === 'toggle') {
        togglePlayPause();
      } else if (action === 'stop' && isPlayingRef.current) {
        togglePlayPause();
      } else if (action === 'next') {
        nextTrack();
      } else if (action === 'previous') {
        previousTrack();
      }
    };

    window.addEventListener('oblivion-request-pip', onPipRequest);
    window.addEventListener('oblivion-pip-change', onAndroidPipChange);
    window.addEventListener('oblivion-native-playback-action', onAndroidPlaybackAction);
    return () => {
      window.removeEventListener('oblivion-request-pip', onPipRequest);
      window.removeEventListener('oblivion-pip-change', onAndroidPipChange);
      window.removeEventListener('oblivion-native-playback-action', onAndroidPlaybackAction);
    };
  }, [nextTrack, previousTrack, requestPip, togglePlayPause]);

  // Sync Android native foreground service + auto-PiP state
  useEffect(() => {
    if (!isAndroidNative) return;
    syncAndroidNativePlayback(
      Boolean(isPlaying && currentTrack),
      currentTrack?.title || 'Oblivion',
      currentTrack?.artist || '',
      currentTrack?.highResThumbnail || currentTrack?.thumbnail || ''
    );
  }, [
    isAndroidNative,
    isPlaying,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    currentTrack?.thumbnail,
    currentTrack?.highResThumbnail,
  ]);

  // Keep playing (and auto-attempt PiP on Web/PWA/iOS Safari) when backgrounded / screen locked — NEVER pause!
  useEffect(() => {
    const resumeIfPlaying = () => {
      lastBackgroundTransitionAtRef.current = Date.now();
      if (!isPlayingRef.current) return;
      if (!isNative && silentAudioRef.current) {
        silentAudioRef.current.play().catch(() => {});
      }
      const attemptPlay = () => {
        if (!isPlayingRef.current) return;
        if (hasIosBridge) {
          getIosNativePlayerHandler()?.postMessage({ cmd: 'play' });
        } else if (isNative && audioRef.current && audioRef.current.src && audioRef.current.paused) {
          audioRef.current.play().catch(() => {});
        } else if (playerRef.current && typeof playerRef.current.playVideo === 'function') {
          try {
            playerRef.current.playVideo();
          } catch {
            // ignore
          }
        }
      };
      attemptPlay();
      setTimeout(attemptPlay, 150);
      setTimeout(attemptPlay, 450);
      setTimeout(attemptPlay, 900);
    };

    const handleVisibilityChange = () => {
      resumeIfPlaying();
      if (document.hidden && isPlayingRef.current && !isAndroidNative && !hasIosBridge) {
        void requestPip(false);
      }
    };

    const handlePageHide = () => {
      resumeIfPlaying();
      if (isPlayingRef.current && !isAndroidNative && !hasIosBridge) {
        void requestPip(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('blur', resumeIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('blur', resumeIfPlaying);
    };
  }, [hasIosBridge, isAndroidNative, isNative, requestPip]);

  // Sync track changes (fallback path when not already loaded synchronously by gesture handler)
  useEffect(() => {
    if (!currentTrack) {
      clearKickTimers();
      pendingTrackToLoadRef.current = null;
      lastLoadedTrackIdRef.current = null;
      if (hasIosBridge) {
        sendIosNativePlayerCommand({ cmd: 'pause' });
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      return;
    }

    if (lastLoadedTrackIdRef.current === currentTrack.id) {
      return; // Already loaded synchronously inside the tap gesture!
    }

    if (hasIosBridge) {
      lastLoadedTrackIdRef.current = currentTrack.id;
      lastTrackLoadAtRef.current = Date.now();
      iosTimeRef.current = 0;
      iosDurationRef.current = currentTrack.duration || 0;
      sendIosNativePlayerCommand({ cmd: 'load', videoId: currentTrack.id });
      if (isPlayingRef.current) sendIosNativePlayerCommand({ cmd: 'play' });
      return;
    }

    if (waitingForIosBridge) return;

    if (isIosNative) {
      void loadNativeAudioForTrack(currentTrack.id);
      return;
    }

    if (isAndroidNative && androidAudioFallbackRef.current !== currentTrack.id) {
      androidAudioFallbackRef.current = null;
      setAndroidAudioFallbackForId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      if (ytPlayerObjRef.current) {
        playerRef.current = ytPlayerObjRef.current;
        setYtPlayerInstance(ytPlayerObjRef.current);
      }
    }

    const target = ytPlayerObjRef.current || playerRef.current;
    if (!ytReadyRef.current || !target) {
      pendingTrackToLoadRef.current = { videoId: currentTrack.id, autoplay: isPlayingRef.current };
      return;
    }

    lastLoadedTrackIdRef.current = currentTrack.id;
    lastTrackLoadAtRef.current = Date.now();
    try {
      applyDesiredVolume(target);
      if (typeof target.loadVideoById === 'function') {
        target.loadVideoById({ videoId: currentTrack.id, startSeconds: 0 });
        if (isPlayingRef.current) {
          target.playVideo?.();
          scheduleAutoplayKick(target);
        }
      }
    } catch (e) {
      console.warn('Error auto-playing video on track change:', e);
    }
  }, [
    currentTrack?.id,
    isIosNative,
    isAndroidNative,
    hasIosBridge,
    waitingForIosBridge,
    applyDesiredVolume,
    clearKickTimers,
    loadNativeAudioForTrack,
    scheduleAutoplayKick,
    setYtPlayerInstance,
  ]);

  // Sync play/pause
  useEffect(() => {
    if (hasIosBridge) {
      getIosNativePlayerHandler()?.postMessage({ cmd: isPlaying ? 'play' : 'pause' });
      return;
    }
    if (waitingForIosBridge) return;
    if (
      isNative &&
      audioRef.current &&
      ((isAndroidNative && androidAudioFallbackForId === currentTrack?.id) ||
        (!isAndroidNative && nativeUseIframeFallbackForId !== currentTrack?.id))
    ) {
      if (isPlaying && audioRef.current.src) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }
    const target = ytPlayerObjRef.current || playerRef.current;
    if (!ytReadyRef.current || !target) return;
    try {
      if (isPlaying) {
        if (!currentTrackIdRef.current) return;
        applyDesiredVolume(target);
        target.playVideo?.();
      } else {
        clearKickTimers();
        target.pauseVideo?.();
      }
    } catch {
      // loading
    }
  }, [
    isPlaying,
    isNative,
    isAndroidNative,
    hasIosBridge,
    waitingForIosBridge,
    nativeUseIframeFallbackForId,
    androidAudioFallbackForId,
    currentTrack?.id,
    applyDesiredVolume,
    clearKickTimers,
  ]);

  // MediaSession is centrally synchronized in AudioContext.tsx (single source of truth with seekbackward/seekforward/positionState).

  // Progress timer for Web & Android iframe
  useEffect(() => {
    if (hasIosBridge) return;
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        if (isAndroidNative && androidAudioFallbackRef.current === currentTrackIdRef.current) return;
        const target = ytPlayerObjRef.current || playerRef.current;
        if (target && typeof target.getCurrentTime === 'function') {
          try {
            const time = target.getCurrentTime() || 0;
            const dur = target.getDuration() || 0;
            updateCurrentTimeFromPlayer(time, dur);
          } catch {
            // ignore
          }
        }
      }, 300);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, hasIosBridge, isAndroidNative, updateCurrentTimeFromPlayer]);

  const isWebVideoVisible = Boolean(
    currentTrack &&
      (videoSlotRect?.visible || isAndroidPipActive) &&
      !hasIosBridge &&
      !waitingForIosBridge &&
      !(isAndroidNative && androidAudioFallbackForId === currentTrack.id)
  );

  // Clear stale drag transform when video shell switches to parked/Audio mode or Android PiP
  useEffect(() => {
    const el = ytMountRef.current;
    if (!el) return;
    if (!isWebVideoVisible || isAndroidPipActive) {
      el.style.transform = '';
      el.style.transition = '';
      el.style.transformOrigin = '';
    }
  }, [isWebVideoVisible, isAndroidPipActive]);

  return (
    <>
      {isNative && !hasIosBridge && !waitingForIosBridge && (
        <audio
          ref={audioRef}
          playsInline
          preload="auto"
          className="fixed bottom-0 right-0 w-px h-px opacity-[0.001] pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Persistent <video> PiP bridge for Web/PWA/iOS Safari (real playing video, never display:none/visibility:hidden) */}
      {!isAndroidNative && !hasIosBridge && (
        <video
          ref={pipVideoRef}
          playsInline
          preload="auto"
          className="fixed bottom-0 left-0 w-[160px] h-[90px] opacity-[0.002] pointer-events-none z-[-2]"
          aria-hidden="true"
        />
      )}

      {/* Single persistent YouTube player shell kept alive in the exact same DOM node (never recreated or moved on drag/open/close/Audio↔Video) */}
      {activeWebIframeMount && (
        <div
          id="oblivion-yt-shell"
          ref={ytMountRef}
          className={
            isAndroidPipActive
              ? 'oblivion-yt-wrapper fixed inset-0 w-screen h-screen z-[9999] overflow-hidden bg-black'
              : isWebVideoVisible
                ? 'oblivion-yt-wrapper fixed z-[55] overflow-hidden bg-black'
                : 'oblivion-yt-wrapper fixed bottom-0 right-0 pointer-events-none z-[-1] w-[320px] h-[180px] overflow-hidden'
          }
          style={
            isAndroidPipActive
              ? { borderRadius: 0, visibility: 'visible', opacity: 1 }
              : isWebVideoVisible && videoSlotRect
                ? {
                    top: `${videoSlotRect.top}px`,
                    left: `${videoSlotRect.left}px`,
                    width: `${videoSlotRect.width}px`,
                    height: `${videoSlotRect.height}px`,
                    borderRadius: `${videoSlotRect.radius ?? 24}px`,
                    clipPath: videoSlotRect.clipPath || undefined,
                    transformOrigin: '0 0',
                    visibility: 'visible',
                  }
                : {
                    visibility: 'hidden',
                    opacity: 0.001,
                    pointerEvents: 'none',
                  }
          }
          aria-hidden={!isWebVideoVisible}
        />
      )}
    </>
  );
};
