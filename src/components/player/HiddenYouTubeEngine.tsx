import React, { useEffect, useRef, useState, useCallback } from 'react';
import YouTube, { YouTubeProps } from 'react-youtube';
import { useAudio } from '../../context/AudioContext';
import {
  getIosNativePlayerHandler,
  isCapacitorNative,
  isIosDevice,
  sendIosNativePlayerCommand,
} from '../../utils/native';
import { fetchNativeAudioStreamUrl } from '../../utils/youtube';

const MAX_CONSECUTIVE_ERRORS = 2;

/**
 * Generates a real 2-second silent PCM WAV Blob URL so iOS Safari / WebKit
 * keeps an active AVAudioSession rather than discarding a 0-byte header.
 * Used only on the web YouTube iframe engine.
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
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
    togglePlayPause,
    nextTrack,
    previousTrack,
    seek,
    videoSlotRect,
  } = useAudio();

  const isNative = isCapacitorNative();
  const isIosNative = isNative && isIosDevice();
  const [hasIosBridge, setHasIosBridge] = useState<boolean>(() => Boolean(getIosNativePlayerHandler()));
  const [iosBridgeTimedOut, setIosBridgeTimedOut] = useState<boolean>(false);

  // Android / older iOS fallback: direct <audio> stream, then iframe
  const [nativeUseIframeFallbackForId, setNativeUseIframeFallbackForId] = useState<string | null>(null);
  const waitingForIosBridge = isIosNative && !hasIosBridge && !iosBridgeTimedOut;

  const playerRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<any>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);
  const lastLoadedTrackIdRef = useRef<string | null>(null);
  const loadTokenRef = useRef<number>(0);
  const consecutiveErrorsRef = useRef<number>(0);
  const iosTimeRef = useRef<number>(0);
  const iosDurationRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);
  const playbackRateRef = useRef<number>(playbackRate);
  const currentTrackIdRef = useRef<string | null>(currentTrack?.id || null);
  const lastTrackLoadAtRef = useRef<number>(0);
  const lastBackgroundTransitionAtRef = useRef<number>(0);
  const audioBridgeRef = useRef<any>(null);
  const nativeFallbackRef = useRef<string | null>(nativeUseIframeFallbackForId);

  isPlayingRef.current = isPlaying;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  playbackRateRef.current = playbackRate;
  currentTrackIdRef.current = currentTrack?.id || null;
  nativeFallbackRef.current = nativeUseIframeFallbackForId;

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
        console.warn('Error loading native audio stream; trying iframe fallback:', err);
        nativeFallbackRef.current = videoId;
        setNativeUseIframeFallbackForId(videoId);
      }
    },
    [hasIosBridge, setYtPlayerInstance]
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
    if (nativeFallbackRef.current !== currentTrackIdRef.current) {
      playerRef.current = bridge;
      setYtPlayerInstance(bridge);
    }

    const onTimeUpdate = () => {
      const el = audioRef.current;
      if (!el || nativeFallbackRef.current === currentTrackIdRef.current) return;
      const dur = el.duration && isFinite(el.duration) ? el.duration : 0;
      updateCurrentTimeFromPlayer(el.currentTime || 0, dur);
    };
    const onPlaying = () => {
      consecutiveErrorsRef.current = 0;
    };
    const onEnded = () => {
      if (nativeFallbackRef.current === currentTrackIdRef.current) return;
      consecutiveErrorsRef.current = 0;
      handlePlaybackEnded();
    };
    const onError = () => {
      const trackId = currentTrackIdRef.current;
      if (!trackId || !audio.src) return;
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
    hasIosBridge,
    waitingForIosBridge,
    loadNativeAudioForTrack,
    setYtPlayerInstance,
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
    handleFatalTrackError,
  ]);

  // ------------------------------------------------------------------
  // 3. Silent WAV keep-alive ONLY on Web (native iOS/Android keep AVAudioSession active)
  // ------------------------------------------------------------------
  useEffect(() => {
    if (isNative) return;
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

    if (isPlaying) {
      silentAudioRef.current.play().catch(() => {});
    } else if (silentAudioRef.current) {
      silentAudioRef.current.pause();
    }
  }, [isNative, isPlaying]);

  useEffect(() => {
    return () => {
      if (silentAudioRef.current) silentAudioRef.current.pause();
      if (silentUrlRef.current) URL.revokeObjectURL(silentUrlRef.current);
    };
  }, []);

  // Keep playing when backgrounded / screen locked
  useEffect(() => {
    const resumeIfPlaying = () => {
      if (document.visibilityState !== 'visible') {
        lastBackgroundTransitionAtRef.current = Date.now();
      } else {
        lastBackgroundTransitionAtRef.current = Date.now();
      }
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
    };

    document.addEventListener('visibilitychange', resumeIfPlaying);
    window.addEventListener('pagehide', resumeIfPlaying);
    window.addEventListener('blur', resumeIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', resumeIfPlaying);
      window.removeEventListener('pagehide', resumeIfPlaying);
      window.removeEventListener('blur', resumeIfPlaying);
    };
  }, [isNative, hasIosBridge]);

  // Sync track changes
  useEffect(() => {
    if (!currentTrack) {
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

    if (hasIosBridge) {
      if (lastLoadedTrackIdRef.current !== currentTrack.id) {
        lastLoadedTrackIdRef.current = currentTrack.id;
        lastTrackLoadAtRef.current = Date.now();
        iosTimeRef.current = 0;
        iosDurationRef.current = currentTrack.duration || 0;
        sendIosNativePlayerCommand({ cmd: 'load', videoId: currentTrack.id });
      }
      return;
    }

    if (waitingForIosBridge) return;

    if (isNative) {
      if (lastLoadedTrackIdRef.current !== currentTrack.id) {
        loadNativeAudioForTrack(currentTrack.id);
      }
      return;
    }

    if (!playerRef.current) return;
    if (lastLoadedTrackIdRef.current !== currentTrack.id) {
      lastLoadedTrackIdRef.current = currentTrack.id;
      lastTrackLoadAtRef.current = Date.now();
      try {
        if (typeof playerRef.current.loadVideoById === 'function') {
          playerRef.current.loadVideoById(currentTrack.id);
          if (isPlayingRef.current && typeof playerRef.current.playVideo === 'function') {
            playerRef.current.playVideo();
          }
        }
      } catch (e) {
        console.warn('Error auto-playing video on track change:', e);
      }
    }
  }, [currentTrack?.id, isNative, hasIosBridge, waitingForIosBridge, loadNativeAudioForTrack]);

  // Sync play/pause
  useEffect(() => {
    if (hasIosBridge) {
      getIosNativePlayerHandler()?.postMessage({ cmd: isPlaying ? 'play' : 'pause' });
      return;
    }
    if (waitingForIosBridge) return;
    if (isNative && audioRef.current && nativeUseIframeFallbackForId !== currentTrack?.id) {
      if (isPlaying && audioRef.current.src) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }
    if (!playerRef.current) return;
    try {
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // loading
    }
  }, [isPlaying, isNative, hasIosBridge, waitingForIosBridge, nativeUseIframeFallbackForId, currentTrack?.id]);

  // Progress timer for Web iframe
  useEffect(() => {
    if (hasIosBridge) return; // Swift emits live time updates
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        if (playerRef.current && typeof playerRef.current.getCurrentTime === 'function') {
          try {
            const time = playerRef.current.getCurrentTime() || 0;
            const dur = playerRef.current.getDuration() || 0;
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
  }, [isPlaying, hasIosBridge, updateCurrentTimeFromPlayer]);

  const onPlayerReady: YouTubeProps['onReady'] = (event) => {
    playerRef.current = event.target;
    setYtPlayerInstance(event.target);
    try {
      const iframe = event.target.getIframe?.();
      if (iframe) {
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      }
    } catch {
      // ignore
    }
    try {
      if (isMutedRef.current) {
        event.target.mute?.();
      } else {
        event.target.unMute?.();
        event.target.setVolume?.(volumeRef.current);
      }
    } catch {
      // ignore
    }
    if (isPlayingRef.current) {
      try {
        event.target.playVideo();
      } catch {
        // ignore
      }
    }
  };

  const onPlayerStateChange: YouTubeProps['onStateChange'] = (event) => {
    if (event.data === 1) {
      consecutiveErrorsRef.current = 0;
      if (!isPlayingRef.current && Date.now() - lastTrackLoadAtRef.current > 800) {
        togglePlayPause();
      }
    } else if (event.data === 2) {
      const recentlyBackgrounded = Date.now() - lastBackgroundTransitionAtRef.current < 1200;
      if (recentlyBackgrounded && isPlayingRef.current) {
        try {
          event.target.playVideo?.();
        } catch {
          // ignore
        }
        return;
      }
      if (
        isPlayingRef.current &&
        document.visibilityState === 'visible' &&
        Date.now() - lastTrackLoadAtRef.current > 1500
      ) {
        togglePlayPause();
      }
    } else if (event.data === 0) {
      consecutiveErrorsRef.current = 0;
      handlePlaybackEnded();
    } else if (isPlayingRef.current && event.data === 5) {
      try {
        if (typeof event.target.playVideo === 'function') {
          event.target.playVideo();
        }
      } catch {
        // ignore
      }
    }
  };

  const isWebVideoVisible = Boolean(videoSlotRect?.visible && !hasIosBridge && !waitingForIosBridge);

  const shouldRenderWebIframe =
    currentTrack &&
    !hasIosBridge &&
    !waitingForIosBridge &&
    (!isNative || nativeUseIframeFallbackForId === currentTrack.id);

  const opts: YouTubeProps['opts'] = {
    height: '100%',
    width: '100%',
    host: isNative ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com',
    playerVars: {
      autoplay: 1,
      controls: 1,
      disablekb: 0,
      fs: 1,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      playsinline: 1,
      ...(typeof window !== 'undefined' && /^https?:\/\//.test(window.location.origin)
        ? { origin: window.location.origin }
        : {}),
    },
  };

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

      {shouldRenderWebIframe && (
        <div
          className={
            isWebVideoVisible
              ? 'oblivion-yt-wrapper fixed z-[55] overflow-hidden bg-black'
              : 'oblivion-yt-wrapper fixed bottom-0 right-0 pointer-events-none opacity-[0.001] z-[-1] w-[2px] h-[2px] overflow-hidden'
          }
          style={
            isWebVideoVisible && videoSlotRect
              ? {
                  top: `${videoSlotRect.top}px`,
                  left: `${videoSlotRect.left}px`,
                  width: `${videoSlotRect.width}px`,
                  height: `${videoSlotRect.height}px`,
                  borderRadius: `${videoSlotRect.radius ?? 23}px`,
                }
              : undefined
          }
          aria-hidden={!isWebVideoVisible}
        >
          <YouTube
            videoId={currentTrack!.id}
            opts={opts}
            onReady={onPlayerReady}
            onStateChange={onPlayerStateChange}
            onEnd={() => {
              consecutiveErrorsRef.current = 0;
              handlePlaybackEnded();
            }}
            onError={(err) => {
              handleFatalTrackError(`youtube-iframe:${err?.data}`, err);
            }}
          />
        </div>
      )}
    </>
  );
};
