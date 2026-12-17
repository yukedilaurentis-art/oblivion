import React, { useEffect, useRef } from 'react';
import YouTube, { YouTubeProps } from 'react-youtube';
import { useAudio } from '../../context/AudioContext';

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
  const lastLoadedTrackIdRef = useRef<string | null>(null);

  // Silent audio keep-alive for mobile background playback persistence
  useEffect(() => {
    if (!silentAudioRef.current) {
      const audio = new Audio();
      // 1-second silent WAV loop
      audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      audio.loop = true;
      audio.volume = 0.01;
      silentAudioRef.current = audio;
    }

    if (isPlaying) {
      silentAudioRef.current.play().catch(() => {
        // user interaction needed if autoplay blocked
      });
    } else {
      if (silentAudioRef.current) {
        silentAudioRef.current.pause();
      }
    }
  }, [isPlaying]);

  // Maintain playback when tab is backgrounded or screen locked
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (isPlaying && playerRef.current) {
        try {
          if (typeof playerRef.current.playVideo === 'function') {
            playerRef.current.playVideo();
          }
        } catch (e) {
          // ignore
        }
        if (silentAudioRef.current) {
          silentAudioRef.current.play().catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handleVisibilityChange);
    };
  }, [isPlaying]);

  // Sync current track changes to force immediate play
  useEffect(() => {
    if (!playerRef.current || !currentTrack) return;
    if (lastLoadedTrackIdRef.current !== currentTrack.id) {
      lastLoadedTrackIdRef.current = currentTrack.id;
      try {
        if (typeof playerRef.current.loadVideoById === 'function') {
          playerRef.current.loadVideoById(currentTrack.id);
          if (isPlaying && typeof playerRef.current.playVideo === 'function') {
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
    } catch (e) {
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
          } catch (e) {
            // ignore
          }
        }
      }, 300);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, updateCurrentTimeFromPlayer]);

  const onPlayerReady: YouTubeProps['onReady'] = (event) => {
    playerRef.current = event.target;
    setYtPlayerInstance(event.target);
    if (isPlaying) {
      try {
        event.target.playVideo();
      } catch (e) {}
    }
  };

  const onPlayerStateChange: YouTubeProps['onStateChange'] = (event) => {
    // YT.PlayerState: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
    if (event.data === 0) {
      handlePlaybackEnded();
    } else if (isPlaying && (event.data === 5 || event.data === -1 || event.data === 2)) {
      try {
        if (typeof event.target.playVideo === 'function') {
          event.target.playVideo();
        }
      } catch (e) {}
    }
  };

  const opts: YouTubeProps['opts'] = {
    height: '1',
    width: '1',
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
      className="fixed pointer-events-none opacity-0 left-[-9999px] top-[-9999px] z-[-1] w-1 h-1 overflow-hidden"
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
