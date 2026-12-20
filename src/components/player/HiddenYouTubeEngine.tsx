import React, { useEffect, useRef } from 'react';
import YouTube, { YouTubeProps } from 'react-youtube';
import { useAudio } from '../../context/AudioContext';

/**
 * Generates a real 2-second silent PCM WAV Blob URL so iOS Safari / WebKit
 * keeps an active AVAudioSession rather than discarding a 0-byte header.
 */
function createSilentWavBlobUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * 2; // 2 seconds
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit
  writeString(36, 'data');
  view.setUint32(40, numSamples, true);

  // Fill 8-bit PCM silence (128 = zero amplitude)
  const samples = new Uint8Array(buffer, 44);
  samples.fill(128);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export const HiddenYouTubeEngine: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    setYtPlayerInstance,
    updateCurrentTimeFromPlayer,
    handlePlaybackEnded,
  } = useAudio();

  const playerRef = useRef<any>(null);
  const timerRef = useRef<any>(null);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);
  const lastLoadedTrackIdRef = useRef<string | null>(null);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;

  // Real silent audio keep-alive for mobile background playback persistence
  useEffect(() => {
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
      silentAudioRef.current.play().catch(() => {
        // user interaction needed if autoplay blocked
      });
    } else if (silentAudioRef.current) {
      silentAudioRef.current.pause();
    }
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (silentAudioRef.current) {
        silentAudioRef.current.pause();
      }
      if (silentUrlRef.current) {
        URL.revokeObjectURL(silentUrlRef.current);
      }
    };
  }, []);

  // Maintain playback when tab is backgrounded or screen locked
  useEffect(() => {
    const resumeIfPlaying = () => {
      if (!isPlayingRef.current) return;
      if (silentAudioRef.current) {
        silentAudioRef.current.play().catch(() => {});
      }
      const attemptPlay = () => {
        if (isPlayingRef.current && playerRef.current && typeof playerRef.current.playVideo === 'function') {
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
  }, []);

  // Sync current track changes to force immediate play
  useEffect(() => {
    if (!playerRef.current || !currentTrack) return;
    if (lastLoadedTrackIdRef.current !== currentTrack.id) {
      lastLoadedTrackIdRef.current = currentTrack.id;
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
  }, [currentTrack?.id, isPlaying]);

  // Sync play/pause commands to ref instance
  useEffect(() => {
    if (!playerRef.current) return;
    try {
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // player instance loading
    }
  }, [isPlaying]);

  // Tick timer to sync progress time to AudioContext
  useEffect(() => {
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
  }, [isPlaying, updateCurrentTimeFromPlayer]);

  const onPlayerReady: YouTubeProps['onReady'] = (event) => {
    playerRef.current = event.target;
    setYtPlayerInstance(event.target);
    if (isPlayingRef.current) {
      try {
        event.target.playVideo();
      } catch {
        // ignore
      }
    }
  };

  const onPlayerStateChange: YouTubeProps['onStateChange'] = (event) => {
    // YT.PlayerState: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
    if (event.data === 0) {
      handlePlaybackEnded();
    } else if (isPlayingRef.current && (event.data === 5 || event.data === -1 || event.data === 2)) {
      try {
        if (typeof event.target.playVideo === 'function') {
          event.target.playVideo();
        }
      } catch {
        // ignore
      }
    }
  };

  const opts: YouTubeProps['opts'] = {
    height: '112',
    width: '200',
    playerVars: {
      autoplay: 1,
      controls: 0,
      disablekb: 1,
      fs: 0,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      playsinline: 1,
    },
  };

  if (!currentTrack) return null;

  return (
    <div
      className="fixed bottom-0 right-0 pointer-events-none opacity-[0.001] z-[-1] w-[200px] h-[112px] overflow-hidden"
      aria-hidden="true"
    >
      <YouTube
        videoId={currentTrack.id}
        opts={opts}
        onReady={onPlayerReady}
        onStateChange={onPlayerStateChange}
        onEnd={handlePlaybackEnded}
        onError={(err) => {
          console.warn('YouTube error, proceeding to next track:', err);
          handlePlaybackEnded();
        }}
      />
    </div>
  );
};
