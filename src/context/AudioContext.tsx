import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Track, Playlist, ThemeSettings, AccentColorOption, HistoryItem, Channel } from '../types/player';
import { CURATED_TRACKS } from '../data/curatedTracks';
import { extractYouTubeId, fetchLatestChannelVideo, getYouTubeThumbnail, searchYouTubeOnline } from '../utils/youtube';
import { isCapacitorNative } from '../utils/native';
import { ChannelModal } from '../components/modals/ChannelModal';

export const ACCENT_COLORS: AccentColorOption[] = [
  {
    id: 'violet',
    name: 'Oblivion Violet',
    hex: '#8b5cf6',
    bgClass: 'bg-violet-600',
    borderClass: 'border-violet-500',
    textClass: 'text-violet-400',
    ringClass: 'ring-violet-500',
    glowClass: 'shadow-violet-500/30',
  },
  {
    id: 'cyan',
    name: 'Liquid Cyan',
    hex: '#06b6d4',
    bgClass: 'bg-cyan-500',
    borderClass: 'border-cyan-400',
    textClass: 'text-cyan-400',
    ringClass: 'ring-cyan-400',
    glowClass: 'shadow-cyan-500/30',
  },
  {
    id: 'emerald',
    name: 'Emerald Glass',
    hex: '#10b981',
    bgClass: 'bg-emerald-500',
    borderClass: 'border-emerald-400',
    textClass: 'text-emerald-400',
    ringClass: 'ring-emerald-400',
    glowClass: 'shadow-emerald-500/30',
  },
  {
    id: 'rose',
    name: 'Crimson Glow',
    hex: '#f43f5e',
    bgClass: 'bg-rose-500',
    borderClass: 'border-rose-400',
    textClass: 'text-rose-400',
    ringClass: 'ring-rose-400',
    glowClass: 'shadow-rose-500/30',
  },
  {
    id: 'amber',
    name: 'Amber Solar',
    hex: '#f59e0b',
    bgClass: 'bg-amber-500',
    borderClass: 'border-amber-400',
    textClass: 'text-amber-400',
    ringClass: 'ring-amber-400',
    glowClass: 'shadow-amber-500/30',
  },
];

export interface HomeOverviewData {
  paraVoce: Track[];
  sections: {
    topBrasil?: Track[];
    sertanejo?: Track[];
    popHits?: Track[];
    relax?: Track[];
    podcast?: Track[];
    [key: string]: Track[] | undefined;
  };
}

export interface VideoSlotRect {
  top: number;
  left: number;
  width: number;
  height: number;
  radius?: number;
  visible: boolean;
}

interface AudioContextType {
  // Navigation & UI state
  activeTab: 'home' | 'search' | 'library' | 'settings';
  setActiveTab: (tab: 'home' | 'search' | 'library' | 'settings') => void;
  isFullPlayerOpen: boolean;
  setIsFullPlayerOpen: (open: boolean) => void;
  isVideoModeActive: boolean;
  setIsVideoModeActive: React.Dispatch<React.SetStateAction<boolean>>;
  videoSlotRect: VideoSlotRect | null;
  setVideoSlotRect: React.Dispatch<React.SetStateAction<VideoSlotRect | null>>;

  // Home Recommendations Overview & Dynamic Most-Watched Channel Latest
  homeOverviewData: HomeOverviewData | null;
  isHomeLoaded: boolean;
  setHomeOverviewData: (data: HomeOverviewData) => void;
  fetchHomeOverview: (forceRefresh?: boolean) => Promise<void>;
  recommendedLatest: Track | null;
  isRecommendedLatestLoading: boolean;
  fetchRecommendedLatest: (force?: boolean) => Promise<void>;
  davidHerickLatest: Track | null;
  isDavidHerickLoading: boolean;
  fetchDavidHerickLatest: (force?: boolean) => Promise<void>;

  // Track & Player state
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  isShuffle: boolean;
  repeatMode: 'off' | 'one' | 'all';
  queue: Track[];
  queueIndex: number;
  sleepTimerEndsAt: number | null;
  sleepTimerMinutes: number | null;

  // Actions
  playTrack: (track: Track, newQueue?: Track[]) => void;
  togglePlayPause: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (startIndex: number, endIndex: number) => void;
  clearQueue: () => void;
  dismissPlayer: () => void;
  setSleepTimer: (minutes: number | null) => void;

  // Favorites & Playlists & History
  favorites: Track[];
  toggleFavorite: (track: Track) => void;
  isFavorite: (trackId: string) => boolean;
  playlists: Playlist[];
  createPlaylist: (title: string, description?: string, coverGradient?: string) => Playlist;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  deletePlaylist: (playlistId: string) => void;
  renamePlaylist: (playlistId: string, newTitle: string) => void;
  history: HistoryItem[];
  clearHistory: () => void;

  // Followed Channels & Channel Modal
  followedChannels: Channel[];
  toggleFollowChannel: (channel: { id?: string; name: string; avatar?: string; subscribers?: string }) => void;
  isChannelFollowed: (channelName: string) => boolean;
  selectedChannelName: string | null;
  openChannelModal: (channelName: string) => void;
  closeChannelModal: () => void;

  // Search & URL import
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  removeRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  pasteAndPlayUrl: (url: string) => Promise<Track | null>;

  // Settings & Themes
  themeSettings: ThemeSettings;
  updateThemeSettings: (settings: Partial<ThemeSettings>) => void;
  currentAccent: AccentColorOption;

  // YouTube Engine bridge ref callbacks
  setYtPlayerInstance: (player: any) => void;
  ytPlayerRef: React.MutableRefObject<any>;
  updateCurrentTimeFromPlayer: (time: number, dur?: number) => void;
  handlePlaybackEnded: () => void;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY_FAVORITES = 'oblivion_favorites_v2';
const LOCAL_STORAGE_KEY_PLAYLISTS = 'oblivion_playlists_v2';
const LOCAL_STORAGE_KEY_HISTORY = 'oblivion_history_v2';
const LOCAL_STORAGE_KEY_SETTINGS = 'oblivion_settings_v2';
const LOCAL_STORAGE_KEY_LAST_TRACK = 'oblivion_last_track_v2';
const LOCAL_STORAGE_KEY_RECENT_SEARCHES = 'oblivion_recent_searches_v2';
const LOCAL_STORAGE_KEY_FOLLOWED = 'oblivion_followed_channels_v2';
const LOCAL_STORAGE_KEY_CHANNEL_COUNTS = 'oblivion_channel_counts_v1';
const LOCAL_STORAGE_KEY_HOME_CACHE = 'oblivion_home_overview_cache_v1';
const LOCAL_STORAGE_KEY_RECOMMENDED_LATEST = 'oblivion_recommended_latest_v1';

const GENERIC_CHANNEL_NAMES = new Set([
  'canal do youtube',
  'youtube channel',
  'criador',
  'criador do youtube',
  'artista do youtube',
  'youtube',
  'desconhecido',
]);

function isValidTrackChannelName(name?: string): name is string {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  return !GENERIC_CHANNEL_NAMES.has(trimmed.toLowerCase());
}

interface ChannelStat {
  name: string;
  count: number;
  lastPlayedAt: number;
}

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation State
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'library' | 'settings'>('home');
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState<boolean>(false);
  // PiP / Video mode is enabled by default; user taps "Áudio" to switch to audio-only cover mode
  const [isVideoModeActive, setIsVideoModeActive] = useState<boolean>(true);
  const [videoSlotRect, setVideoSlotRect] = useState<VideoSlotRect | null>(null);

  // Favorites, Playlists, History
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_HISTORY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const historyRef = useRef<HistoryItem[]>(history);
  historyRef.current = history;

  const [favorites, setFavorites] = useState<Track[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_FAVORITES);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_PLAYLISTS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  // Audio Player State
  const [currentTrack, setCurrentTrack] = useState<Track | null>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_LAST_TRACK);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(200);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(200);
  currentTimeRef.current = currentTime;
  durationRef.current = duration;
  const [volume, setVolumeState] = useState<number>(85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRateState] = useState<number>(1.0);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one' | 'all'>('off');

  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);

  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);

  // Home Recommendations Cache (only changes on initial load or explicit Home refresh)
  const initialHomeCacheRef = useRef<{ data: HomeOverviewData; cachedAt: number } | null>(null);
  if (initialHomeCacheRef.current === null) {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_HOME_CACHE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.data?.paraVoce && Array.isArray(parsed.data.paraVoce) && parsed.data.paraVoce.length > 0) {
          initialHomeCacheRef.current = {
            data: parsed.data,
            cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : 0,
          };
        }
      }
    } catch {
      // ignore
    }
  }

  const [homeOverviewData, setHomeOverviewData] = useState<HomeOverviewData | null>(
    () => initialHomeCacheRef.current?.data || null
  );
  const [isHomeLoaded, setIsHomeLoaded] = useState<boolean>(
    () => Boolean(initialHomeCacheRef.current?.data)
  );
  const isHomeLoadedRef = useRef<boolean>(Boolean(initialHomeCacheRef.current?.data));
  isHomeLoadedRef.current = isHomeLoaded;
  const homeCachedAtRef = useRef<number>(initialHomeCacheRef.current?.cachedAt || 0);
  const isFetchingHomeRef = useRef<boolean>(false);

  // Channel playback frequency tracking for personalized "Recentes" recommendation
  const [channelStats, setChannelStats] = useState<Record<string, ChannelStat>>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_CHANNEL_COUNTS);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    const seeded: Record<string, ChannelStat> = {};
    for (const item of historyRef.current) {
      const artist = item?.track?.artist;
      if (!isValidTrackChannelName(artist)) continue;
      const key = artist.trim().toLowerCase();
      const prev = seeded[key];
      seeded[key] = {
        name: prev?.name || artist.trim(),
        count: (prev?.count || 0) + 1,
        lastPlayedAt: Math.max(prev?.lastPlayedAt || 0, item.playedAt || 0),
      };
    }
    return seeded;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_CHANNEL_COUNTS, JSON.stringify(channelStats));
    } catch {
      // ignore
    }
  }, [channelStats]);

  // Latest upload from the user's most watched channel (updates dynamically)
  const [recommendedLatest, setRecommendedLatest] = useState<Track | null>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_RECOMMENDED_LATEST);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.video?.id) return parsed.video as Track;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const recommendedLatestRef = useRef<Track | null>(null);
  recommendedLatestRef.current = recommendedLatest;
  const [isRecommendedLatestLoading, setIsRecommendedLatestLoading] = useState<boolean>(false);
  const lastRecommendedFetchAtRef = useRef<number>(0);
  const lastRecommendedChannelRef = useRef<string>('');
  const topChannelNameRef = useRef<string>('David Herick');
  const followedChannelsRef = useRef<Channel[]>([]);

  const computeTopWatchedChannel = useCallback((): string => {
    const stats = Object.values(channelStats);
    if (stats.length > 0) {
      const sorted = [...stats].sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.lastPlayedAt - a.lastPlayedAt;
      });
      if (sorted[0]?.name) return sorted[0].name;
    }

    // Fallback to frequency directly from history if stats map is empty
    const counts = new Map<string, ChannelStat>();
    for (const h of historyRef.current) {
      if (!isValidTrackChannelName(h?.track?.artist)) continue;
      const key = h.track.artist.trim().toLowerCase();
      const prev = counts.get(key);
      counts.set(key, {
        name: prev?.name || h.track.artist.trim(),
        count: (prev?.count || 0) + 1,
        lastPlayedAt: Math.max(prev?.lastPlayedAt || 0, h.playedAt || 0),
      });
    }
    const histSorted = Array.from(counts.values()).sort((a, b) =>
      b.count !== a.count ? b.count - a.count : b.lastPlayedAt - a.lastPlayedAt
    );
    if (histSorted[0]?.name) return histSorted[0].name;

    if (followedChannelsRef.current[0]?.name) {
      return followedChannelsRef.current[0].name;
    }
    return 'David Herick';
  }, [channelStats]);

  const currentTopChannel = computeTopWatchedChannel();
  topChannelNameRef.current = currentTopChannel;

  const fetchRecommendedLatest = useCallback(async (force = false) => {
    const targetChannel = topChannelNameRef.current || 'David Herick';
    const now = Date.now();
    const channelChanged =
      lastRecommendedChannelRef.current.toLowerCase() !== targetChannel.toLowerCase();

    if (
      !force &&
      !channelChanged &&
      now - lastRecommendedFetchAtRef.current < 30_000 &&
      recommendedLatestRef.current
    ) {
      return;
    }

    lastRecommendedFetchAtRef.current = now;
    lastRecommendedChannelRef.current = targetChannel;
    setIsRecommendedLatestLoading(true);
    try {
      const video = await fetchLatestChannelVideo(targetChannel);
      if (video) {
        setRecommendedLatest(video);
        try {
          localStorage.setItem(
            LOCAL_STORAGE_KEY_RECOMMENDED_LATEST,
            JSON.stringify({ channel: targetChannel, video, cachedAt: Date.now() })
          );
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.warn('Recommended latest fetch notice:', err);
    } finally {
      setIsRecommendedLatestLoading(false);
    }
  }, []);

  // Refresh when the user's top watched channel changes
  useEffect(() => {
    fetchRecommendedLatest(true);
  }, [currentTopChannel, fetchRecommendedLatest]);

  // Keep top channel's latest video updated on app resume / periodic check
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastRecommendedFetchAtRef.current > 60_000) {
          fetchRecommendedLatest(true);
        }
      }
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchRecommendedLatest(true);
      }
    }, 3 * 60 * 1000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchRecommendedLatest]);

  const persistHomeCache = (data: HomeOverviewData) => {
    try {
      const now = Date.now();
      homeCachedAtRef.current = now;
      localStorage.setItem(
        LOCAL_STORAGE_KEY_HOME_CACHE,
        JSON.stringify({ data, cachedAt: now })
      );
    } catch {
      // ignore storage quota errors
    }
  };

  const fetchHomeOverview = useCallback(async (forceRefresh = false) => {
    if (isFetchingHomeRef.current) return;
    if (isHomeLoadedRef.current && !forceRefresh) {
      // Cached home suggestions are already rendered instantaneously.
      // Only refresh in background if cache is older than 10 minutes.
      if (Date.now() - homeCachedAtRef.current < 10 * 60 * 1000) {
        return;
      }
    }
    isFetchingHomeRef.current = true;
    try {
      const currentHistory = historyRef.current;
      const historyArtists = Array.from(new Set(currentHistory.map((h) => h.track.artist).filter(Boolean))).slice(0, 5);
      const historyCategories = Array.from(new Set(currentHistory.map((h) => h.track.category).filter(Boolean))).slice(0, 5);
      const historyTags = Array.from(new Set(currentHistory.flatMap((h) => h.track.tags || []).filter(Boolean))).slice(0, 5);
      const excludeIds = forceRefresh ? currentHistory.slice(0, 12).map((h) => h.track.id) : [];

      if (isCapacitorNative()) {
        const excludeSet = new Set(excludeIds);
        const mainArtist = historyArtists[0] || '';
        const mainCategory = historyCategories[0] || historyTags[0] || 'música';
        const paraVoceQuery = mainArtist
          ? `${mainArtist} musicas parecidas`
          : `${mainCategory} em alta brasil 2026`;

        const sectionQueries: Array<{ key: string; query: string }> = [
          { key: 'topBrasil', query: mainArtist ? `${mainArtist} semelhantes` : 'música em alta brasil 2026' },
          { key: 'terror', query: 'lenda urbana historia de terror creepypasta relatos assustadores' },
          { key: 'humorLives', query: 'orochidois t3ddy live gravada gameplay humor cortes' },
          { key: 'podcast', query: 'podcast brasil true crime entrevista completo' },
          { key: 'relax', query: 'asmr portugues chuva relaxamento sono' },
          { key: 'sertanejo', query: 'sertanejo pagode ao vivo 2026' },
          { key: 'popHits', query: 'pop hits eletronica 2026' },
        ];

        const latestHome: HomeOverviewData = {
          paraVoce: [],
          sections: {},
        };

        const publishIncremental = () => {
          const snapshot: HomeOverviewData = {
            paraVoce: [...latestHome.paraVoce],
            sections: { ...latestHome.sections },
          };
          setHomeOverviewData(snapshot);
          const hasAny =
            snapshot.paraVoce.length > 0 ||
            Object.values(snapshot.sections).some((list) => list.length > 0);
          if (hasAny) {
            setIsHomeLoaded(true);
          }
        };

        const paraVocePromise = searchYouTubeOnline(paraVoceQuery, 16, { fast: true }).then((raw) => {
          const filtered = raw.filter((t) => t.id && !excludeSet.has(t.id));
          latestHome.paraVoce = filtered;
          if (filtered.length > 0) {
            publishIncremental();
          }
        });

        const sectionPromises = sectionQueries.map((s) =>
          searchYouTubeOnline(s.query, 12, { fast: true }).then((tracks) => {
            const filtered = tracks.filter((t) => t.id && !excludeSet.has(t.id));
            latestHome.sections[s.key] = filtered;
            if (filtered.length > 0) {
              publishIncremental();
            }
          })
        );

        await Promise.all([paraVocePromise, ...sectionPromises]);
        if (latestHome.paraVoce.length > 0) {
          persistHomeCache(latestHome);
        }
        return;
      }

      const params = new URLSearchParams();
      if (historyArtists.length > 0) params.append('artists', historyArtists.join(','));
      if (historyCategories.length > 0) params.append('categories', historyCategories.join(','));
      if (historyTags.length > 0) params.append('tags', historyTags.join(','));
      if (excludeIds.length > 0) params.append('exclude', excludeIds.join(','));
      if (forceRefresh) params.append('refresh', '1');

      const res = await fetch(`/api/home-overview?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.paraVoce) {
          setHomeOverviewData(data);
          setIsHomeLoaded(true);
          if (data.paraVoce.length > 0) {
            persistHomeCache(data);
          }
        }
      }
    } catch (err) {
      console.warn('Notice loading home overview:', err);
    } finally {
      isFetchingHomeRef.current = false;
    }
  }, []);

  // Channel Modal & Followed Channels
  const [selectedChannelName, setSelectedChannelName] = useState<string | null>(null);
  const [followedChannels, setFollowedChannels] = useState<Channel[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_FOLLOWED);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  followedChannelsRef.current = followedChannels;

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_FOLLOWED, JSON.stringify(followedChannels));
    } catch (e) {
      // ignore
    }
  }, [followedChannels]);

  const toggleFollowChannel = useCallback((ch: { id?: string; name: string; avatar?: string; subscribers?: string }) => {
    setFollowedChannels((prev) => {
      const exists = prev.some((c) => c.name.toLowerCase() === ch.name.toLowerCase());
      if (exists) {
        return prev.filter((c) => c.name.toLowerCase() !== ch.name.toLowerCase());
      } else {
        return [
          ...prev,
          {
            id: ch.id || ch.name,
            name: ch.name,
            avatar: ch.avatar || '',
            subscribers: ch.subscribers || 'Criador do YouTube',
            followedAt: Date.now(),
          },
        ];
      }
    });
  }, []);

  const isChannelFollowed = useCallback(
    (channelName: string) => {
      if (!channelName) return false;
      return followedChannels.some((c) => c.name.toLowerCase() === channelName.toLowerCase());
    },
    [followedChannels]
  );

  const openChannelModal = useCallback((channelName: string) => {
    if (channelName) setSelectedChannelName(channelName);
  }, []);

  const closeChannelModal = useCallback(() => {
    setSelectedChannelName(null);
  }, []);

  // Search & Recent
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_RECENT_SEARCHES);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Theme & Preferences Settings
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_SETTINGS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {
      mode: 'amoled',
      accentColorId: 'violet',
      hapticFeedback: true,
      animationSpeed: 'normal',
      audioQuality: 'high',
      visualizerEnabled: false,
    };
  });

  const ytPlayerRef = useRef<any>(null);

  // Current accent object
  const currentAccent = ACCENT_COLORS.find((c) => c.id === themeSettings.accentColorId) || ACCENT_COLORS[0];

  // Save state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_FAVORITES, JSON.stringify(favorites));
    } catch (e) {
      console.error(e);
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_PLAYLISTS, JSON.stringify(playlists));
    } catch (e) {
      console.error(e);
    }
  }, [playlists]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_HISTORY, JSON.stringify(history));
    } catch (e) {
      console.error(e);
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_SETTINGS, JSON.stringify(themeSettings));
    } catch (e) {
      console.error(e);
    }
  }, [themeSettings]);

  useEffect(() => {
    try {
      if (currentTrack) {
        localStorage.setItem(LOCAL_STORAGE_KEY_LAST_TRACK, JSON.stringify(currentTrack));
      } else {
        localStorage.removeItem(LOCAL_STORAGE_KEY_LAST_TRACK);
      }
    } catch (e) {
      console.error(e);
    }
  }, [currentTrack]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_RECENT_SEARCHES, JSON.stringify(recentSearches));
    } catch (e) {
      console.error(e);
    }
  }, [recentSearches]);

  // Handle Theme CSS variables, dark class, animation speed & body background
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--color-accent-hex', currentAccent.hex);

    if (themeSettings.mode === 'light') {
      root.classList.remove('dark');
      document.body.style.backgroundColor = '#f2f5fa';
      document.body.classList.add('mode-light');
      document.body.classList.remove('mode-amoled', 'mode-dark');
    } else if (themeSettings.mode === 'dark') {
      root.classList.add('dark');
      document.body.style.backgroundColor = '#0d0f17';
      document.body.classList.add('mode-dark');
      document.body.classList.remove('mode-amoled', 'mode-light');
    } else {
      root.classList.add('dark');
      document.body.style.backgroundColor = '#000000';
      document.body.classList.add('mode-amoled');
      document.body.classList.remove('mode-dark', 'mode-light');
    }

    document.body.classList.remove('anim-snappy', 'anim-reduced');
    if (themeSettings.animationSpeed === 'snappy') {
      document.body.classList.add('anim-snappy');
    } else if (themeSettings.animationSpeed === 'reduced') {
      document.body.classList.add('anim-reduced');
    }
  }, [themeSettings.mode, themeSettings.animationSpeed, currentAccent]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepTimerEndsAt) return;

    const interval = setInterval(() => {
      const remainingMs = sleepTimerEndsAt - Date.now();
      if (remainingMs <= 0) {
        setIsPlaying(false);
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          ytPlayerRef.current.pauseVideo();
        }
        setSleepTimerMinutes(null);
        setSleepTimerEndsAt(null);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimerEndsAt]);

  const setYtPlayerInstance = useCallback((player: any) => {
    ytPlayerRef.current = player;
  }, []);

  const updateCurrentTimeFromPlayer = useCallback((time: number, dur?: number) => {
    setCurrentTime(time);
    if (dur && dur > 0) {
      setDuration(dur);
    }
  }, []);

  const addToHistory = useCallback((track: Track) => {
    const now = Date.now();
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.track.id !== track.id);
      return [{ track, playedAt: now }, ...filtered.slice(0, 49)];
    });
    if (isValidTrackChannelName(track.artist)) {
      const artistClean = track.artist.trim();
      const key = artistClean.toLowerCase();
      setChannelStats((prev) => {
        const existing = prev[key];
        return {
          ...prev,
          [key]: {
            name: artistClean,
            count: (existing?.count || 0) + 1,
            lastPlayedAt: now,
          },
        };
      });
    }
  }, []);

  // Play a specific track
  const playTrack = useCallback((track: Track, newQueue?: Track[]) => {
    setCurrentTrack(track);
    setIsPlaying(true);
    setCurrentTime(0);
    if (track.duration) {
      setDuration(track.duration);
    }

    if (ytPlayerRef.current) {
      try {
        if (typeof ytPlayerRef.current.loadVideoById === 'function') {
          ytPlayerRef.current.loadVideoById(track.id);
          if (typeof ytPlayerRef.current.playVideo === 'function') {
            ytPlayerRef.current.playVideo();
          }
        }
      } catch (e) {
        console.warn('Direct YT play trigger notice:', e);
      }
    }

    if (newQueue && newQueue.length > 0) {
      setQueue(newQueue);
      const idx = newQueue.findIndex((t) => t.id === track.id);
      setQueueIndex(idx >= 0 ? idx : 0);
    } else {
      setQueue((prevQueue) => {
        const idx = prevQueue.findIndex((t) => t.id === track.id);
        if (idx >= 0) {
          setQueueIndex(idx);
          return prevQueue;
        } else {
          setQueueIndex(prevQueue.length);
          return [...prevQueue, track];
        }
      });
    }

    addToHistory(track);
  }, [addToHistory]);

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) return;

    setIsPlaying((prev) => {
      const nextIsPlaying = !prev;
      if (ytPlayerRef.current) {
        try {
          if (nextIsPlaying) {
            if (typeof ytPlayerRef.current.playVideo === 'function') {
              ytPlayerRef.current.playVideo();
            }
          } else {
            if (typeof ytPlayerRef.current.pauseVideo === 'function') {
              ytPlayerRef.current.pauseVideo();
            }
          }
        } catch (err) {
          console.warn('Error toggling play/pause:', err);
        }
      }
      return nextIsPlaying;
    });
  }, [currentTrack]);

  const seek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
      ytPlayerRef.current.seekTo(seconds, true);
    }
  }, []);

  const nextTrack = useCallback(async () => {
    if (queue.length === 0) return;

    let nextIdx = queueIndex + 1;
    if (isShuffle) {
      nextIdx = Math.floor(Math.random() * queue.length);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') {
        nextIdx = 0;
      } else {
        // Dynamic continuous auto-loading queue
        if (currentTrack) {
          try {
            const queryTerm = `${currentTrack.artist} ${currentTrack.category !== 'Geral' ? currentTrack.category : ''}`.trim();
            const related = await searchYouTubeOnline(queryTerm || 'música popular', 10);
            const newTracks = related.filter((r) => !queue.some((q) => q.id === r.id));

            if (newTracks.length > 0) {
              setQueue((prev) => [...prev, ...newTracks]);
              const newIndex = queue.length;
              setQueueIndex(newIndex);
              playTrack(newTracks[0]);
              return;
            }
          } catch (e) {
            console.warn('Auto-queue fetch error:', e);
          }
        }
        nextIdx = 0;
      }
    }

    const nextTrk = queue[nextIdx];
    if (nextTrk) {
      setQueueIndex(nextIdx);
      playTrack(nextTrk);
    }
  }, [queue, queueIndex, isShuffle, repeatMode, currentTrack, playTrack]);

  const previousTrack = useCallback(() => {
    if (queue.length === 0) return;

    if (currentTime > 3) {
      seek(0);
      return;
    }

    let prevIdx = queueIndex - 1;
    if (prevIdx < 0) {
      prevIdx = queue.length - 1;
    }

    const prevTrk = queue[prevIdx];
    if (prevTrk) {
      setQueueIndex(prevIdx);
      playTrack(prevTrk);
    }
  }, [queue, queueIndex, currentTime, playTrack, seek]);

  // System MediaSession Sync for Background Audio Control
  useEffect(() => {
    if (typeof window !== 'undefined' && 'mediaSession' in navigator && currentTrack) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: 'Oblivion',
          artwork: [
            { src: currentTrack.thumbnail, sizes: '96x96', type: 'image/jpeg' },
            { src: currentTrack.thumbnail, sizes: '128x128', type: 'image/jpeg' },
            { src: currentTrack.thumbnail, sizes: '192x192', type: 'image/jpeg' },
            { src: currentTrack.highResThumbnail || currentTrack.thumbnail, sizes: '512x512', type: 'image/jpeg' },
          ],
        });

        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

        navigator.mediaSession.setActionHandler('play', () => {
          if (!isPlaying) togglePlayPause();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          if (isPlaying) togglePlayPause();
        });
        navigator.mediaSession.setActionHandler('previoustrack', () => previousTrack());
        navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime !== undefined) {
            seek(details.seekTime);
          }
        });
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const skip = details.seekOffset || 10;
          seek(Math.max(0, currentTimeRef.current - skip));
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const skip = details.seekOffset || 10;
          seek(Math.min(durationRef.current, currentTimeRef.current + skip));
        });
        navigator.mediaSession.setActionHandler('stop', () => {
          if (isPlaying) togglePlayPause();
        });
      } catch (e) {
        console.warn('MediaSession sync notice:', e);
      }
    }
  }, [currentTrack, isPlaying, togglePlayPause, previousTrack, nextTrack, seek]);

  // Sync MediaSession position state for native lockscreen scrubbers
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'mediaSession' in navigator &&
      'setPositionState' in navigator.mediaSession &&
      currentTrack &&
      duration > 0
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(duration, 1),
          playbackRate: playbackRate || 1.0,
          position: Math.min(Math.max(currentTime, 0), duration),
        });
      } catch (e) {
        // ignore position sync errors during rapid seeks
      }
    }
  }, [currentTrack, currentTime, duration, playbackRate]);

  const handlePlaybackEnded = useCallback(() => {
    if (repeatMode === 'one' && currentTrack) {
      seek(0);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
        ytPlayerRef.current.playVideo();
      }
    } else {
      nextTrack();
    }
  }, [repeatMode, currentTrack, nextTrack, seek]);

  const setVolume = useCallback((vol: number) => {
    setVolumeState(vol);
    setIsMuted(vol === 0);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === 'function') {
      ytPlayerRef.current.setVolume(vol);
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted) {
      setIsMuted(false);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.unMute === 'function') {
        ytPlayerRef.current.unMute();
      }
    } else {
      setIsMuted(true);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.mute === 'function') {
        ytPlayerRef.current.mute();
      }
    }
  }, [isMuted]);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setPlaybackRate === 'function') {
      ytPlayerRef.current.setPlaybackRate(rate);
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue((prev) => {
      if (prev.some((t) => t.id === track.id)) return prev;
      return [...prev, track];
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== index));
    setQueueIndex((prev) => {
      if (index < prev) return prev - 1;
      return prev;
    });
  }, []);

  const reorderQueue = useCallback((startIndex: number, endIndex: number) => {
    setQueue((prev) => {
      const result = Array.from(prev);
      const [removed] = result.splice(startIndex, 1);
      result.splice(endIndex, 0, removed);
      return result;
    });
  }, []);

  const clearQueue = useCallback(() => {
    if (currentTrack) {
      setQueue([currentTrack]);
      setQueueIndex(0);
    } else {
      setQueue([]);
      setQueueIndex(0);
    }
  }, [currentTrack]);

  const dismissPlayer = useCallback(() => {
    setIsPlaying(false);
    setIsFullPlayerOpen(false);
    setVideoSlotRect(null);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
    setCurrentTrack(null);
    setQueue([]);
    setQueueIndex(0);
    setCurrentTime(0);
    setSleepTimerMinutes(null);
    setSleepTimerEndsAt(null);
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY_LAST_TRACK);
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // ignore
      }
    }
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    setSleepTimerMinutes(minutes);
    if (minutes === null || minutes <= 0) {
      setSleepTimerEndsAt(null);
    } else {
      setSleepTimerEndsAt(Date.now() + minutes * 60 * 1000);
    }
  }, []);

  // Favorites
  const toggleFavorite = useCallback((track: Track) => {
    setFavorites((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) {
        return prev.filter((t) => t.id !== track.id);
      } else {
        return [track, ...prev];
      }
    });
  }, []);

  const isFavorite = useCallback(
    (trackId: string) => {
      return favorites.some((t) => t.id === trackId);
    },
    [favorites]
  );

  // Playlists
  const createPlaylist = useCallback(
    (title: string, description = '', coverGradient = 'from-violet-600 to-indigo-950'): Playlist => {
      const newPl: Playlist = {
        id: `pl-${Date.now()}`,
        title,
        description,
        coverGradient,
        tracks: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => [newPl, ...prev]);
      return newPl;
    },
    []
  );

  const addTrackToPlaylist = useCallback((playlistId: string, track: Track) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          if (pl.tracks.some((t) => t.id === track.id)) return pl;
          return {
            ...pl,
            tracks: [...pl.tracks, track],
            updatedAt: Date.now(),
          };
        }
        return pl;
      })
    );
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          return {
            ...pl,
            tracks: pl.tracks.filter((t) => t.id !== trackId),
            updatedAt: Date.now(),
          };
        }
        return pl;
      })
    );
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const renamePlaylist = useCallback((playlistId: string, newTitle: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, title: newTitle, updatedAt: Date.now() } : pl))
    );
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setChannelStats({});
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY_CHANNEL_COUNTS);
    } catch {
      // ignore
    }
  }, []);

  // Recent Searches
  const addRecentSearch = useCallback((query: string) => {
    if (!query.trim()) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((s) => s.toLowerCase() !== query.toLowerCase().trim());
      return [query.trim(), ...filtered.slice(0, 9)];
    });
  }, []);

  const removeRecentSearch = useCallback((query: string) => {
    setRecentSearches((prev) => prev.filter((s) => s !== query));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  // Paste URL & Auto Play
  const pasteAndPlayUrl = useCallback(
    async (urlOrId: string): Promise<Track | null> => {
      const videoId = extractYouTubeId(urlOrId);
      if (!videoId) return null;

      let found = CURATED_TRACKS.find((t) => t.id === videoId);

      if (!found) {
        let title = `Vídeo de Áudio (${videoId})`;
        let artist = 'Canal do YouTube';

        try {
          const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
          const res = await fetch(oembedUrl);
          if (res.ok) {
            const data = await res.json();
            if (data.title) title = data.title;
            if (data.author_name) artist = data.author_name;
          }
        } catch (e) {
          console.warn('oEmbed fetch notice:', e);
        }

        found = {
          id: videoId,
          title,
          artist,
          duration: 240,
          durationFormatted: '04:00',
          thumbnail: getYouTubeThumbnail(videoId, 'hq'),
          highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
          category: 'Link do YouTube',
          tags: ['Personalizado', 'YouTube'],
          addedAt: Date.now(),
        };
      }

      playTrack(found);
      return found;
    },
    [playTrack]
  );

  const updateThemeSettings = useCallback((newPartial: Partial<ThemeSettings>) => {
    setThemeSettings((prev) => ({ ...prev, ...newPartial }));
  }, []);

  return (
    <AudioContext.Provider
      value={{
        activeTab,
        setActiveTab,
        isFullPlayerOpen,
        setIsFullPlayerOpen,
        isVideoModeActive,
        setIsVideoModeActive,
        videoSlotRect,
        setVideoSlotRect,
        homeOverviewData,
        isHomeLoaded,
        setHomeOverviewData,
        fetchHomeOverview,
        recommendedLatest,
        isRecommendedLatestLoading,
        fetchRecommendedLatest,
        davidHerickLatest: recommendedLatest,
        isDavidHerickLoading: isRecommendedLatestLoading,
        fetchDavidHerickLatest: fetchRecommendedLatest,
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        playbackRate,
        isShuffle,
        repeatMode,
        queue,
        queueIndex,
        sleepTimerEndsAt,
        sleepTimerMinutes,
        playTrack,
        togglePlayPause,
        nextTrack,
        previousTrack,
        seek,
        setVolume,
        toggleMute,
        setPlaybackRate,
        toggleShuffle,
        toggleRepeat,
        addToQueue,
        removeFromQueue,
        reorderQueue,
        clearQueue,
        dismissPlayer,
        setSleepTimer,
        favorites,
        toggleFavorite,
        isFavorite,
        playlists,
        createPlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        deletePlaylist,
        renamePlaylist,
        history,
        clearHistory,
        followedChannels,
        toggleFollowChannel,
        isChannelFollowed,
        selectedChannelName,
        openChannelModal,
        closeChannelModal,
        searchQuery,
        setSearchQuery,
        recentSearches,
        addRecentSearch,
        removeRecentSearch,
        clearRecentSearches,
        pasteAndPlayUrl,
        themeSettings,
        updateThemeSettings,
        currentAccent,
        setYtPlayerInstance,
        ytPlayerRef,
        updateCurrentTimeFromPlayer,
        handlePlaybackEnded,
      }}
    >
      {children}
      <ChannelModal
        channelName={selectedChannelName}
        isOpen={!!selectedChannelName}
        onClose={closeChannelModal}
      />
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
};
