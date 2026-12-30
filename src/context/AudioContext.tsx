import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  Track,
  Playlist,
  ThemeSettings,
  AccentColorOption,
  HistoryItem,
  Channel,
  UserProfile,
} from '../types/player';
import { CURATED_TRACKS } from '../data/curatedTracks';
import { extractYouTubeId, fetchLatestChannelVideo, getYouTubeThumbnail, searchYouTubeOnline } from '../utils/youtube';
import { isCapacitorNative } from '../utils/native';
import { ChannelModal } from '../components/modals/ChannelModal';
import {
  auth,
  subscribeToAuth,
  signInWithGoogle,
  consumeGoogleRedirectResult,
  mapGoogleAuthError,
  signInWithUsername,
  signUpWithUsername,
  completeGoogleUsernameSetup,
  hasPasswordProvider,
  hasGoogleProvider,
  signOutAccount,
  loadOrCreateUserProfile,
  fetchUserLibraryData,
  upsertFavoriteTrack,
  deleteFavoriteTrack,
  upsertHistoryTrack,
  clearRemoteHistory,
  upsertPlaylistRemote,
  deletePlaylistRemote,
  subscribeToUserPlaylists,
  saveUserPrefsRemote,
} from '../services/firebase';

export const ACCENT_COLORS: AccentColorOption[] = [
  {
    id: 'roxo',
    name: 'Roxo',
    hex: '#9333ea',
    bgClass: 'bg-purple-600',
    borderClass: 'border-purple-500',
    textClass: 'text-purple-400',
    ringClass: 'ring-purple-500',
    glowClass: 'shadow-purple-500/30',
  },
  {
    id: 'rosa',
    name: 'Rosa',
    hex: '#db2777',
    bgClass: 'bg-pink-600',
    borderClass: 'border-pink-500',
    textClass: 'text-pink-400',
    ringClass: 'ring-pink-500',
    glowClass: 'shadow-pink-500/30',
  },
  {
    id: 'azul',
    name: 'Azul',
    hex: '#2563eb',
    bgClass: 'bg-blue-600',
    borderClass: 'border-blue-500',
    textClass: 'text-blue-400',
    ringClass: 'ring-blue-500',
    glowClass: 'shadow-blue-500/30',
  },
  {
    id: 'dourado',
    name: 'Dourado',
    hex: '#d97706',
    bgClass: 'bg-amber-600',
    borderClass: 'border-amber-500',
    textClass: 'text-amber-400',
    ringClass: 'ring-amber-500',
    glowClass: 'shadow-amber-500/30',
  },
  {
    id: 'verde',
    name: 'Verde',
    hex: '#059669',
    bgClass: 'bg-emerald-600',
    borderClass: 'border-emerald-500',
    textClass: 'text-emerald-400',
    ringClass: 'ring-emerald-500',
    glowClass: 'shadow-emerald-500/30',
  },
  {
    id: 'vermelho',
    name: 'Vermelho',
    hex: '#dc2626',
    bgClass: 'bg-red-600',
    borderClass: 'border-red-500',
    textClass: 'text-red-400',
    ringClass: 'ring-red-500',
    glowClass: 'shadow-red-500/30',
  },
];

const LEGACY_ACCENT_MAP: Record<string, string> = {
  violet: 'roxo',
  rose: 'rosa',
  cyan: 'azul',
  amber: 'dourado',
  emerald: 'verde',
};

function normalizeAccentId(raw?: string): string {
  if (!raw) return 'roxo';
  const mapped = LEGACY_ACCENT_MAP[raw] || raw;
  return ACCENT_COLORS.some((c) => c.id === mapped) ? mapped : 'roxo';
}

function normalizeThemeMode(raw?: string): ThemeSettings['mode'] {
  if (raw === 'light') return 'light';
  if (raw === 'amoled_black' || raw === 'dark') return 'amoled_black';
  return 'amoled';
}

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
  clipPath?: string;
  visible: boolean;
}

interface AudioContextType {
  // Auth & Profile state
  firebaseUser: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  hasPassword: boolean;
  hasGoogle: boolean;
  needsGoogleUsername: boolean;
  refreshAuthProviders: () => void;
  loginGoogle: () => Promise<void>;
  loginWithUsername: (username: string, password: string) => Promise<void>;
  registerWithUsername: (displayName: string, username: string, password: string) => Promise<void>;
  finishGoogleUsername: (displayName: string, username: string) => Promise<void>;
  logoutGoogle: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
  isProfileScreenOpen: boolean;
  setIsProfileScreenOpen: (open: boolean) => void;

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
  playTrack: (track: Track, newQueue?: Track[], options?: { openFullPlayer?: boolean }) => void;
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
  createPlaylist: (title: string, description?: string, coverGradient?: string, coverImage?: string) => Playlist;
  updatePlaylist: (playlistId: string, updates: Partial<Pick<Playlist, 'title' | 'description' | 'coverGradient' | 'coverImage'>>) => void;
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
  playGestureHandlerRef: React.MutableRefObject<((videoId: string, isSameTrack: boolean) => boolean) | null>;
  isAutoplayMuted: boolean;
  setIsAutoplayMuted: (muted: boolean) => void;
  unmuteAutoplay: () => void;
  updateCurrentTimeFromPlayer: (time: number, dur?: number) => void;
  handlePlaybackEnded: () => void;
}

interface PlaybackTimeContextType {
  currentTime: number;
  duration: number;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);
const PlaybackTimeContext = createContext<PlaybackTimeContextType>({ currentTime: 0, duration: 200 });

const LOCAL_STORAGE_KEY_SETTINGS = 'oblivion_settings_v2';
const LOCAL_STORAGE_KEY_LAST_TRACK = 'oblivion_last_track_v2';
const LOCAL_STORAGE_KEY_FOLLOWED = 'oblivion_followed_channels_v2';
const LOCAL_STORAGE_KEY_CHANNEL_COUNTS = 'oblivion_channel_counts_v1';
const LOCAL_STORAGE_KEY_HOME_CACHE = 'oblivion_home_overview_cache_v1';
const LOCAL_STORAGE_KEY_RECOMMENDED_LATEST = 'oblivion_recommended_latest_v1';

const userStorageKey = (base: string, uid: string) => `oblivion_${base}_${uid}`;

function dedupeTracks(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function dedupeHistory(list: HistoryItem[]): HistoryItem[] {
  const seen = new Map<string, HistoryItem>();
  for (const item of list) {
    if (!item?.track?.id) continue;
    const prev = seen.get(item.track.id);
    if (!prev || (item.playedAt || 0) > (prev.playedAt || 0)) {
      seen.set(item.track.id, item);
    }
  }
  return Array.from(seen.values()).sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0));
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_SETTINGS: ThemeSettings = {
  mode: 'amoled',
  accentColorId: 'roxo',
  hapticFeedback: true,
  animationSpeed: 'normal',
  audioQuality: 'high',
  visualizerEnabled: false,
  defaultMode: 'video',
  autoPlayNext: true,
  strictFilter: false,
  contentTopic: '',
};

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
  // Firebase Auth & Profile State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isProfileScreenOpen, setIsProfileScreenOpen] = useState<boolean>(false);
  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [hasGoogle, setHasGoogle] = useState<boolean>(false);
  const [needsGoogleUsername, setNeedsGoogleUsername] = useState<boolean>(false);

  const activeUid = firebaseUser?.uid || 'guest';
  const activeUidRef = useRef<string>(activeUid);
  activeUidRef.current = activeUid;
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;

  // Navigation State
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'library' | 'settings'>('home');
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState<boolean>(false);
  const [isVideoModeActive, setIsVideoModeActive] = useState<boolean>(true);
  const [videoSlotRect, setVideoSlotRect] = useState<VideoSlotRect | null>(null);

  // Favorites, Playlists, History (initially guest-scoped)
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    dedupeHistory(readJson<HistoryItem[]>(userStorageKey('history', 'guest'), []))
  );
  const historyRef = useRef<HistoryItem[]>(history);
  historyRef.current = history;

  const [favorites, setFavorites] = useState<Track[]>(() =>
    dedupeTracks(readJson<Track[]>(userStorageKey('favorites', 'guest'), []))
  );

  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    readJson<Playlist[]>(userStorageKey('playlists', 'guest'), [])
  );

  // Search & Recent (uid-scoped)
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readJson<string[]>(userStorageKey('recent_searches', 'guest'), [])
  );

  // Theme & Preferences Settings
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    const saved = readJson<Partial<ThemeSettings> | null>(LOCAL_STORAGE_KEY_SETTINGS, null);
    if (saved) {
      return {
        ...DEFAULT_SETTINGS,
        ...saved,
        mode: normalizeThemeMode(saved.mode),
        accentColorId: normalizeAccentId(saved.accentColorId),
        contentTopic: typeof saved.contentTopic === 'string' ? saved.contentTopic : '',
      };
    }
    return DEFAULT_SETTINGS;
  });
  const themeSettingsRef = useRef<ThemeSettings>(themeSettings);
  themeSettingsRef.current = themeSettings;

  // Load uid-isolated data when auth state changes
  useEffect(() => {
    let unsubPlaylists: (() => void) | null = null;

    const cleanupPlaylistSub = () => {
      if (unsubPlaylists) {
        unsubPlaylists();
        unsubPlaylists = null;
      }
    };

    const unsub = subscribeToAuth(async (user) => {
      cleanupPlaylistSub();
      setFirebaseUser(user);
      setHasPassword(hasPasswordProvider(user));
      setHasGoogle(hasGoogleProvider(user));
      const uid = user?.uid || 'guest';

      if (!user) {
        setUserProfile(null);
        setNeedsGoogleUsername(false);
        setIsProfileScreenOpen(false);
        setFavorites(dedupeTracks(readJson<Track[]>(userStorageKey('favorites', 'guest'), [])));
        setHistory(dedupeHistory(readJson<HistoryItem[]>(userStorageKey('history', 'guest'), [])));
        setPlaylists(readJson<Playlist[]>(userStorageKey('playlists', 'guest'), []));
        setRecentSearches(readJson<string[]>(userStorageKey('recent_searches', 'guest'), []));
        setAuthReady(true);
        return;
      }

      // Immediately isolate local view to this uid (starts completely empty for new accounts)
      const localPlaylists = readJson<Playlist[]>(userStorageKey('playlists', uid), []);
      setFavorites(dedupeTracks(readJson<Track[]>(userStorageKey('favorites', uid), [])));
      setHistory(dedupeHistory(readJson<HistoryItem[]>(userStorageKey('history', uid), [])));
      setPlaylists(localPlaylists);
      setRecentSearches(readJson<string[]>(userStorageKey('recent_searches', uid), []));

      try {
        const profile = await loadOrCreateUserProfile(uid);
        if (activeUidRef.current === uid) {
          setUserProfile(profile);
          setNeedsGoogleUsername(!profile.username?.trim());
        }
        const remote = await fetchUserLibraryData(uid);
        if (activeUidRef.current === uid) {
          setFavorites(dedupeTracks(remote.favorites));
          setHistory(dedupeHistory(remote.history));

          // Merge same-UID playlists by latest updatedAt so unsynced covers/edits aren't lost
          const mergedMap = new Map<string, Playlist>();
          remote.playlists.forEach((pl) => mergedMap.set(pl.id, pl));
          localPlaylists.forEach((localPl) => {
            const remotePl = mergedMap.get(localPl.id);
            if (!remotePl || (localPl.updatedAt || 0) > (remotePl.updatedAt || 0)) {
              mergedMap.set(localPl.id, localPl);
              upsertPlaylistRemote(uid, localPl).catch((err) =>
                console.warn('Playlist sync push warning:', err)
              );
            }
          });
          const mergedPlaylists = Array.from(mergedMap.values()).sort(
            (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
          );
          setPlaylists(mergedPlaylists);

          if (remote.prefs) {
            setThemeSettings((prev) => ({
              ...prev,
              ...remote.prefs,
              mode: normalizeThemeMode(remote.prefs?.mode || prev.mode),
              accentColorId: normalizeAccentId(remote.prefs?.accentColorId || prev.accentColorId),
              contentTopic:
                typeof remote.prefs?.contentTopic === 'string'
                  ? remote.prefs.contentTopic
                  : prev.contentTopic || '',
            }));
          } else {
            // First sign-in with no saved prefs yet: persist current local preferences to account
            saveUserPrefsRemote(uid, themeSettingsRef.current, followedChannelsRef.current).catch(() => {});
          }
          if (remote.followedChannels) {
            setFollowedChannels(remote.followedChannels);
          }

          // Keep playlists & covers synced live across devices for this account
          unsubPlaylists = subscribeToUserPlaylists(uid, (livePlaylists) => {
            if (activeUidRef.current === uid) {
              setPlaylists(livePlaylists);
            }
          });
        }
      } catch (err) {
        console.warn('Profile/library sync warning:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => {
      cleanupPlaylistSub();
      unsub();
    };
  }, []);

  const refreshAuthProviders = useCallback(() => {
    const user = auth.currentUser;
    setFirebaseUser(user);
    setHasPassword(hasPasswordProvider(user));
    setHasGoogle(hasGoogleProvider(user));
  }, []);

  useEffect(() => {
    consumeGoogleRedirectResult().catch((err) => {
      if (err instanceof Error && err.message) {
        setAuthError(err.message);
      }
    });
  }, []);

  const loginGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = mapGoogleAuthError(err);
      if (msg) setAuthError(msg);
    }
  }, []);

  const loginWithUsername = useCallback(async (username: string, password: string) => {
    setAuthError(null);
    await signInWithUsername(username, password);
  }, []);

  const registerWithUsername = useCallback(
    async (displayName: string, username: string, password: string) => {
      setAuthError(null);
      const profile = await signUpWithUsername(displayName, username, password);
      setUserProfile(profile);
      setNeedsGoogleUsername(false);
      refreshAuthProviders();
    },
    [refreshAuthProviders]
  );

  const finishGoogleUsername = useCallback(async (displayName: string, username: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Você precisa estar conectado.');
    const saved = await completeGoogleUsernameSetup(uid, displayName, username);
    setUserProfile(saved);
    setNeedsGoogleUsername(false);
  }, []);

  const logoutGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutAccount();
      setNeedsGoogleUsername(false);
      setIsProfileScreenOpen(false);
    } catch {
      setAuthError('Erro ao sair da conta.');
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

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
  const currentTrackRef = useRef<Track | null>(currentTrack);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(200);
  currentTrackRef.current = currentTrack;
  isPlayingRef.current = isPlaying;
  currentTimeRef.current = currentTime;
  durationRef.current = duration;
  const [volume, setVolumeState] = useState<number>(85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isAutoplayMuted, setIsAutoplayMuted] = useState<boolean>(false);
  const playGestureHandlerRef = useRef<((videoId: string, isSameTrack: boolean) => boolean) | null>(null);
  const [playbackRate, setPlaybackRateState] = useState<number>(1.0);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'one' | 'all'>('off');

  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);

  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);

  // Home Recommendations Cache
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

  // Channel playback frequency tracking for personalized "Recente" recommendation
  const [channelStats, setChannelStats] = useState<Record<string, ChannelStat>>(() =>
    readJson<Record<string, ChannelStat>>(LOCAL_STORAGE_KEY_CHANNEL_COUNTS, {})
  );

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_CHANNEL_COUNTS, JSON.stringify(channelStats));
    } catch {
      // ignore
    }
  }, [channelStats]);

  // Latest upload from the user's most watched channel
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
  const topChannelNameRef = useRef<string>('');
  const followedChannelsRef = useRef<Channel[]>([]);

  const computeTopWatchedChannel = useCallback((): string => {
    const stats = Object.values(channelStats);
    if (stats.length > 0) {
      const sorted = [...stats].sort((a, b) =>
        b.count !== a.count ? b.count - a.count : b.lastPlayedAt - a.lastPlayedAt
      );
      if (sorted[0]?.name) return sorted[0].name;
    }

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
    return '';
  }, [channelStats]);

  const currentTopChannel = computeTopWatchedChannel();
  topChannelNameRef.current = currentTopChannel;

  const fetchRecommendedLatest = useCallback(async (force = false) => {
    const targetChannel = topChannelNameRef.current;
    if (!targetChannel) return;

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
      const topic = (themeSettingsRef.current.contentTopic || '').trim();
      const video = await fetchLatestChannelVideo(targetChannel, topic);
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

  useEffect(() => {
    if (currentTopChannel && !recommendedLatestRef.current) {
      fetchRecommendedLatest(false);
    }
  }, [currentTopChannel, themeSettings.contentTopic, fetchRecommendedLatest]);

  const persistHomeCache = (data: HomeOverviewData) => {
    try {
      const now = Date.now();
      homeCachedAtRef.current = now;
      localStorage.setItem(
        LOCAL_STORAGE_KEY_HOME_CACHE,
        JSON.stringify({ data, cachedAt: now })
      );
    } catch {
      // ignore
    }
  };

  const fetchHomeOverview = useCallback(async (forceRefresh = false) => {
    if (isFetchingHomeRef.current) return;
    if (isHomeLoadedRef.current && !forceRefresh) {
      if (Date.now() - homeCachedAtRef.current < 10 * 60 * 1000) {
        return;
      }
    }
    isFetchingHomeRef.current = true;
    try {
      const topic = (themeSettingsRef.current.contentTopic || '').trim();
      const params = new URLSearchParams();
      if (topic) params.append('topic', topic);
      if (forceRefresh) params.append('refresh', '1');

      if (isCapacitorNative()) {
        const q = topic ? `${topic} brasil` : 'em alta brasil videos';
        const paraVoce = await searchYouTubeOnline(q, 16, { fast: true, topic });
        const payload: HomeOverviewData = { paraVoce, sections: { forYou: paraVoce } };
        setHomeOverviewData(payload);
        setIsHomeLoaded(true);
        if (paraVoce.length > 0) persistHomeCache(payload);
        return;
      }

      const res = await fetch(`/api/home-sections?${params.toString()}&t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        const sectionsArr: Array<{ key: string; title: string; videos: Track[] }> = data?.sections || [];
        const sectionMap: Record<string, Track[]> = {};
        for (const s of sectionsArr) {
          sectionMap[s.key] = s.videos || [];
        }
        const payload: HomeOverviewData = {
          paraVoce: sectionMap.forYou || [],
          sections: sectionMap,
        };
        setHomeOverviewData(payload);
        setIsHomeLoaded(true);
        if (payload.paraVoce.length > 0) persistHomeCache(payload);
      }
    } catch (err) {
      console.warn('Notice loading home overview:', err);
    } finally {
      isFetchingHomeRef.current = false;
    }
  }, []);

  // Channel Modal & Followed Channels
  const [selectedChannelName, setSelectedChannelName] = useState<string | null>(null);
  const [followedChannels, setFollowedChannels] = useState<Channel[]>(() =>
    readJson<Channel[]>(LOCAL_STORAGE_KEY_FOLLOWED, [])
  );
  followedChannelsRef.current = followedChannels;

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_FOLLOWED, JSON.stringify(followedChannels));
    } catch {
      // ignore
    }
  }, [followedChannels]);

  const toggleFollowChannel = useCallback((ch: { id?: string; name: string; avatar?: string; subscribers?: string }) => {
    setFollowedChannels((prev) => {
      const exists = prev.some((c) => c.name.toLowerCase() === ch.name.toLowerCase());
      const next = exists
        ? prev.filter((c) => c.name.toLowerCase() !== ch.name.toLowerCase())
        : [
            ...prev,
            {
              id: ch.id || ch.name,
              name: ch.name,
              avatar: ch.avatar || '',
              subscribers: ch.subscribers || 'Criador do YouTube',
              followedAt: Date.now(),
            },
          ];
      const uid = firebaseUserRef.current?.uid;
      if (uid) {
        saveUserPrefsRemote(uid, themeSettingsRef.current, next).catch(() => {});
      }
      return next;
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

  const ytPlayerRef = useRef<any>(null);

  // Current accent object
  const currentAccent = ACCENT_COLORS.find((c) => c.id === normalizeAccentId(themeSettings.accentColorId)) || ACCENT_COLORS[0];

  // Persist uid-isolated state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(userStorageKey('favorites', activeUid), JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites, activeUid]);

  useEffect(() => {
    try {
      localStorage.setItem(userStorageKey('playlists', activeUid), JSON.stringify(playlists));
    } catch {
      // ignore
    }
  }, [playlists, activeUid]);

  useEffect(() => {
    try {
      localStorage.setItem(userStorageKey('history', activeUid), JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history, activeUid]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_SETTINGS, JSON.stringify(themeSettings));
    } catch {
      // ignore
    }
  }, [themeSettings]);

  useEffect(() => {
    try {
      if (currentTrack) {
        localStorage.setItem(LOCAL_STORAGE_KEY_LAST_TRACK, JSON.stringify(currentTrack));
      } else {
        localStorage.removeItem(LOCAL_STORAGE_KEY_LAST_TRACK);
      }
    } catch {
      // ignore
    }
  }, [currentTrack]);

  useEffect(() => {
    try {
      localStorage.setItem(userStorageKey('recent_searches', activeUid), JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches, activeUid]);

  // Handle Theme CSS variables, data-theme, data-accent, dark class, animation speed & body background
  useEffect(() => {
    const root = document.documentElement;
    const accentId = normalizeAccentId(themeSettings.accentColorId);
    root.setAttribute('data-accent', accentId);
    root.style.setProperty('--color-accent-hex', currentAccent.hex);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (themeSettings.mode === 'light') {
      root.setAttribute('data-theme', 'light');
      root.classList.remove('dark');
      root.classList.add('light');
      root.style.removeProperty('--bg-primary');
      root.style.backgroundColor = '#f4f6fa';
      document.body.style.backgroundColor = '#f4f6fa';
      document.body.classList.add('mode-light');
      document.body.classList.remove('mode-amoled', 'mode-amoled-pure', 'mode-dark');
      if (metaTheme) metaTheme.setAttribute('content', '#f4f6fa');
    } else if (themeSettings.mode === 'amoled_black' || themeSettings.mode === 'dark') {
      root.setAttribute('data-theme', 'amoled-pure');
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.setProperty('--bg-primary', '#000000');
      root.style.backgroundColor = '#000000';
      document.body.style.backgroundColor = '#000000';
      document.body.classList.add('mode-amoled-pure');
      document.body.classList.remove('mode-amoled', 'mode-dark', 'mode-light');
      if (metaTheme) metaTheme.setAttribute('content', '#000000');
    } else {
      root.setAttribute('data-theme', 'oled');
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.removeProperty('--bg-primary');
      root.style.backgroundColor = '#000000';
      document.body.style.backgroundColor = '#000000';
      document.body.classList.add('mode-amoled');
      document.body.classList.remove('mode-amoled-pure', 'mode-dark', 'mode-light');
      if (metaTheme) metaTheme.setAttribute('content', '#000000');
    }

    document.body.classList.remove('anim-snappy', 'anim-reduced');
    if (themeSettings.animationSpeed === 'snappy') {
      document.body.classList.add('anim-snappy');
    } else if (themeSettings.animationSpeed === 'reduced') {
      document.body.classList.add('anim-reduced');
    }
  }, [themeSettings.mode, themeSettings.animationSpeed, themeSettings.accentColorId, currentAccent]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepTimerEndsAt) return;

    const interval = setInterval(() => {
      const remainingMs = sleepTimerEndsAt - Date.now();
      if (remainingMs <= 0) {
        setIsPlaying(false);
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try {
            ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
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

  const lastMediaPosUpdateRef = useRef<number>(0);

  const updateCurrentTimeFromPlayer = useCallback((time: number, dur?: number) => {
    currentTimeRef.current = time;
    setCurrentTime((prev) => (Math.abs(prev - time) >= 0.15 ? time : prev));
    if (dur && dur > 0) {
      durationRef.current = dur;
      setDuration((prev) => (Math.abs(prev - dur) >= 0.5 ? dur : prev));
    }
  }, []);

  const addToHistory = useCallback((track: Track) => {
    const now = Date.now();
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.track.id !== track.id);
      return [{ track, playedAt: now }, ...filtered.slice(0, 49)];
    });
    const uid = firebaseUserRef.current?.uid;
    if (uid) {
      upsertHistoryTrack(uid, track, now).catch(() => {});
    }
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

  // Play a specific track (opens full player by default on user tap and starts playback inside same gesture)
  const playTrack = useCallback((
    track: Track,
    newQueue?: Track[],
    options?: { openFullPlayer?: boolean }
  ) => {
    const shouldOpenFull = options?.openFullPlayer !== false;
    const isSameTrack = currentTrackRef.current?.id === track.id;

    // 1. Trigger playback synchronously inside the user's tap gesture (avoids needing a second tap!)
    let handledByGesture = false;
    if (playGestureHandlerRef.current) {
      try {
        handledByGesture = playGestureHandlerRef.current(track.id, isSameTrack);
      } catch {
        handledByGesture = false;
      }
    }

    if (isSameTrack) {
      if (!isPlayingRef.current) {
        setIsPlaying(true);
        if (!handledByGesture && ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
          try {
            ytPlayerRef.current.unMute?.();
            ytPlayerRef.current.playVideo();
          } catch {
            // ignore
          }
        }
      }
      if (shouldOpenFull) {
        setIsFullPlayerOpen(true);
      }
      return;
    }

    setCurrentTrack(track);
    setIsPlaying(true);
    setCurrentTime(0);
    if (track.duration) {
      setDuration(track.duration);
    }
    if (shouldOpenFull) {
      setIsFullPlayerOpen(true);
    }

    if (!handledByGesture && ytPlayerRef.current) {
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
        }
        setQueueIndex(prevQueue.length);
        return [...prevQueue, track];
      });
    }

    addToHistory(track);
  }, [addToHistory]);

  const unmuteAutoplay = useCallback(() => {
    setIsAutoplayMuted(false);
    setIsMuted(false);
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.unMute?.();
        ytPlayerRef.current.setVolume?.(volume > 0 ? volume : 85);
        if (isPlayingRef.current) {
          ytPlayerRef.current.playVideo?.();
        }
      } catch {
        // ignore
      }
    }
  }, [volume]);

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
          } else if (typeof ytPlayerRef.current.pauseVideo === 'function') {
            ytPlayerRef.current.pauseVideo();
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
      try {
        ytPlayerRef.current.seekTo(seconds, true);
      } catch {
        // ignore if player is initializing or destroyed
      }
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
      } else if (currentTrack && themeSettingsRef.current.autoPlayNext !== false) {
        try {
          const topic = (themeSettingsRef.current.contentTopic || '').trim();
          const queryTerm = `${currentTrack.artist} ${currentTrack.category !== 'Geral' ? currentTrack.category : ''}`.trim();
          const related = await searchYouTubeOnline(queryTerm || topic || 'música popular', 10, { topic });
          const newTracks = related.filter((r) => !queue.some((q) => q.id === r.id));

          if (newTracks.length > 0) {
            setQueue((prev) => [...prev, ...newTracks]);
            setQueueIndex(queue.length);
            playTrack(newTracks[0], undefined, { openFullPlayer: false });
            return;
          }
        } catch (e) {
          console.warn('Auto-queue fetch error:', e);
        }
        nextIdx = 0;
      } else {
        nextIdx = 0;
      }
    }

    const nextTrk = queue[nextIdx];
    if (nextTrk) {
      setQueueIndex(nextIdx);
      playTrack(nextTrk, undefined, { openFullPlayer: false });
    }
  }, [queue, queueIndex, isShuffle, repeatMode, currentTrack, playTrack]);

  const previousTrack = useCallback(() => {
    if (queue.length === 0) return;

    if (currentTimeRef.current > 3) {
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
      playTrack(prevTrk, undefined, { openFullPlayer: false });
    }
  }, [queue, queueIndex, playTrack, seek]);

  // System MediaSession Sync for Background Audio & PiP Control
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!currentTrack) {
      try {
        ms.metadata = null;
        ms.playbackState = 'none';
      } catch {
        // ignore
      }
      return;
    }

    try {
      if (typeof MediaMetadata !== 'undefined') {
        const thumb = currentTrack.thumbnail;
        const hiRes = currentTrack.highResThumbnail || thumb;
        const artwork = thumb
          ? [
              { src: thumb, sizes: '96x96', type: 'image/jpeg' },
              { src: thumb, sizes: '128x128', type: 'image/jpeg' },
              { src: thumb, sizes: '192x192', type: 'image/jpeg' },
              { src: hiRes, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [];
        ms.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist || 'Oblivion',
          album: 'Oblivion',
          artwork,
        });
      }

      ms.playbackState = isPlaying ? 'playing' : 'paused';

      ms.setActionHandler('play', () => {
        if (!isPlayingRef.current) togglePlayPause();
      });
      ms.setActionHandler('pause', () => {
        if (isPlayingRef.current) togglePlayPause();
      });
      ms.setActionHandler('previoustrack', () => previousTrack());
      ms.setActionHandler('nexttrack', () => nextTrack());
      ms.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && isFinite(details.seekTime)) {
          seek(Math.max(0, details.seekTime));
        }
      });
      ms.setActionHandler('seekbackward', (details) => {
        const skip = details.seekOffset || 10;
        seek(Math.max(0, currentTimeRef.current - skip));
      });
      ms.setActionHandler('seekforward', (details) => {
        const skip = details.seekOffset || 10;
        seek(Math.min(Math.max(durationRef.current, 0), currentTimeRef.current + skip));
      });
      ms.setActionHandler('stop', () => {
        if (isPlayingRef.current) togglePlayPause();
      });
      try {
        ms.setActionHandler('enterpictureinpicture' as MediaSessionAction, () => {
          window.dispatchEvent(new CustomEvent('oblivion-request-pip'));
        });
      } catch {
        // enterpictureinpicture MediaSession action not supported on all browsers
      }
    } catch (e) {
      console.warn('MediaSession sync notice:', e);
    }
  }, [currentTrack, isPlaying, togglePlayPause, previousTrack, nextTrack, seek]);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'mediaSession' in navigator &&
      'setPositionState' in navigator.mediaSession &&
      currentTrack &&
      duration > 0
    ) {
      const now = Date.now();
      // Throttle MediaSession position sync to ~1Hz to avoid excessive IPC overhead during playback
      if (now - lastMediaPosUpdateRef.current < 950 && currentTime > 1) return;
      lastMediaPosUpdateRef.current = now;
      try {
        const safeDuration = Math.max(duration, 1);
        navigator.mediaSession.setPositionState({
          duration: safeDuration,
          playbackRate: playbackRate || 1.0,
          position: Math.min(Math.max(currentTime, 0), safeDuration),
        });
      } catch {
        // ignore
      }
    }
  }, [currentTrack, currentTime, duration, playbackRate]);

  const handlePlaybackEnded = useCallback(() => {
    if (repeatMode === 'one' && currentTrack) {
      seek(0);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
        try {
          ytPlayerRef.current.playVideo();
        } catch {
          // ignore if player is initializing or destroyed
        }
      }
    } else {
      nextTrack();
    }
  }, [repeatMode, currentTrack, nextTrack, seek]);

  const setVolume = useCallback((vol: number) => {
    setVolumeState(vol);
    setIsMuted(vol === 0);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === 'function') {
      try {
        ytPlayerRef.current.setVolume(vol);
      } catch {
        // ignore if player is initializing or destroyed
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (isMuted) {
      setIsMuted(false);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.unMute === 'function') {
        try {
          ytPlayerRef.current.unMute();
        } catch {
          // ignore
        }
      }
    } else {
      setIsMuted(true);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.mute === 'function') {
        try {
          ytPlayerRef.current.mute();
        } catch {
          // ignore
        }
      }
    }
  }, [isMuted]);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setPlaybackRate === 'function') {
      try {
        ytPlayerRef.current.setPlaybackRate(rate);
      } catch {
        // ignore if player is initializing or destroyed
      }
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
    setQueueIndex((prev) => (index < prev ? prev - 1 : prev));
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
    setIsAutoplayMuted(false);
    if (ytPlayerRef.current) {
      try {
        if (typeof ytPlayerRef.current.stopVideo === 'function') {
          ytPlayerRef.current.stopVideo();
        }
        if (typeof ytPlayerRef.current.pauseVideo === 'function') {
          ytPlayerRef.current.pauseVideo();
        }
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

  // Favorites (deduplicated + uid-isolated Firestore sync)
  const toggleFavorite = useCallback((track: Track) => {
    const uid = firebaseUserRef.current?.uid;
    setFavorites((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) {
        if (uid) deleteFavoriteTrack(uid, track.id).catch(() => {});
        return prev.filter((t) => t.id !== track.id);
      }
      if (uid) upsertFavoriteTrack(uid, track).catch(() => {});
      return dedupeTracks([{ ...track, addedAt: Date.now() }, ...prev]);
    });
  }, []);

  const isFavorite = useCallback(
    (trackId: string) => favorites.some((t) => t.id === trackId),
    [favorites]
  );

  // Playlists (uid-isolated Firestore sync)
  const createPlaylist = useCallback(
    (
      title: string,
      description = '',
      coverGradient = 'from-violet-600 to-indigo-950',
      coverImage = ''
    ): Playlist => {
      const now = Date.now();
      const newPl: Playlist = {
        id: `pl-${now}`,
        title,
        description,
        coverGradient,
        coverImage: coverImage || '',
        tracks: [],
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [newPl, ...prev]);
      const uid = firebaseUserRef.current?.uid;
      if (uid) {
        upsertPlaylistRemote(uid, newPl).catch((err) =>
          console.warn('Playlist create sync warning:', err)
        );
      }
      return newPl;
    },
    []
  );

  const updatePlaylist = useCallback(
    (
      playlistId: string,
      updates: Partial<Pick<Playlist, 'title' | 'description' | 'coverGradient' | 'coverImage'>>
    ) => {
      const uid = firebaseUserRef.current?.uid;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id === playlistId) {
            const updated: Playlist = { ...pl, ...updates, updatedAt: Date.now() };
            if (uid) {
              upsertPlaylistRemote(uid, updated).catch((err) =>
                console.warn('Playlist update sync warning:', err)
              );
            }
            return updated;
          }
          return pl;
        })
      );
    },
    []
  );

  const addTrackToPlaylist = useCallback((playlistId: string, track: Track) => {
    const uid = firebaseUserRef.current?.uid;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          if (pl.tracks.some((t) => t.id === track.id)) return pl;
          const updated = { ...pl, tracks: [...pl.tracks, track], updatedAt: Date.now() };
          if (uid) {
            upsertPlaylistRemote(uid, updated).catch((err) =>
              console.warn('Playlist track add sync warning:', err)
            );
          }
          return updated;
        }
        return pl;
      })
    );
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    const uid = firebaseUserRef.current?.uid;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          const updated = {
            ...pl,
            tracks: pl.tracks.filter((t) => t.id !== trackId),
            updatedAt: Date.now(),
          };
          if (uid) {
            upsertPlaylistRemote(uid, updated).catch((err) =>
              console.warn('Playlist track remove sync warning:', err)
            );
          }
          return updated;
        }
        return pl;
      })
    );
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    const uid = firebaseUserRef.current?.uid;
    if (uid) {
      deletePlaylistRemote(uid, playlistId).catch((err) =>
        console.warn('Playlist delete sync warning:', err)
      );
    }
  }, []);

  const renamePlaylist = useCallback((playlistId: string, newTitle: string) => {
    const uid = firebaseUserRef.current?.uid;
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          const updated = { ...pl, title: newTitle, updatedAt: Date.now() };
          if (uid) {
            upsertPlaylistRemote(uid, updated).catch((err) =>
              console.warn('Playlist rename sync warning:', err)
            );
          }
          return updated;
        }
        return pl;
      })
    );
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setChannelStats({});
    const uid = firebaseUserRef.current?.uid;
    if (uid) clearRemoteHistory(uid).catch(() => {});
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY_CHANNEL_COUNTS);
    } catch {
      // ignore
    }
  }, []);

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

  const pasteAndPlayUrl = useCallback(
    async (urlOrId: string): Promise<Track | null> => {
      const videoId = extractYouTubeId(urlOrId);
      if (!videoId) return null;

      let found = CURATED_TRACKS.find((t) => t.id === videoId);

      if (!found) {
        let title = `Vídeo (${videoId})`;
        let artist = 'Canal do YouTube';

        try {
          const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
          const res = await fetch(oembedUrl);
          if (res.ok) {
            const data = await res.json();
            if (data.title) title = data.title;
            if (data.author_name) artist = data.author_name;
          }
        } catch {
          // ignore
        }

        found = {
          id: videoId,
          title,
          artist,
          duration: 240,
          durationFormatted: '04:00',
          thumbnail: getYouTubeThumbnail(videoId, 'hq'),
          highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
          category: 'YouTube',
          tags: ['YouTube'],
          addedAt: Date.now(),
        };
      }

      playTrack(found);
      return found;
    },
    [playTrack]
  );

  const updateThemeSettings = useCallback((newPartial: Partial<ThemeSettings>) => {
    setThemeSettings((prev) => {
      const merged: ThemeSettings = {
        ...prev,
        ...newPartial,
        mode: newPartial.mode ? normalizeThemeMode(newPartial.mode) : normalizeThemeMode(prev.mode),
        accentColorId: newPartial.accentColorId
          ? normalizeAccentId(newPartial.accentColorId)
          : prev.accentColorId,
      };
      const uid = firebaseUserRef.current?.uid;
      if (uid) {
        saveUserPrefsRemote(uid, merged, followedChannelsRef.current).catch(() => {});
      }
      return merged;
    });
  }, []);

  const audioContextValue = useMemo<AudioContextType>(
    () => ({
      firebaseUser,
      authReady,
      userProfile,
      setUserProfile,
      hasPassword,
      hasGoogle,
      needsGoogleUsername,
      refreshAuthProviders,
      loginGoogle,
      loginWithUsername,
      registerWithUsername,
      finishGoogleUsername,
      logoutGoogle,
      authError,
      clearAuthError,
      isProfileScreenOpen,
      setIsProfileScreenOpen,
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
      updatePlaylist,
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
      playGestureHandlerRef,
      isAutoplayMuted,
      setIsAutoplayMuted,
      unmuteAutoplay,
      updateCurrentTimeFromPlayer,
      handlePlaybackEnded,
    }),
    [
      firebaseUser,
      authReady,
      userProfile,
      hasPassword,
      hasGoogle,
      needsGoogleUsername,
      refreshAuthProviders,
      loginGoogle,
      loginWithUsername,
      registerWithUsername,
      finishGoogleUsername,
      logoutGoogle,
      authError,
      clearAuthError,
      isProfileScreenOpen,
      activeTab,
      isFullPlayerOpen,
      isVideoModeActive,
      videoSlotRect,
      homeOverviewData,
      isHomeLoaded,
      fetchHomeOverview,
      recommendedLatest,
      isRecommendedLatestLoading,
      fetchRecommendedLatest,
      currentTrack,
      isPlaying,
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
      updatePlaylist,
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
      recentSearches,
      addRecentSearch,
      removeRecentSearch,
      clearRecentSearches,
      pasteAndPlayUrl,
      themeSettings,
      updateThemeSettings,
      currentAccent,
      setYtPlayerInstance,
      isAutoplayMuted,
      unmuteAutoplay,
      updateCurrentTimeFromPlayer,
      handlePlaybackEnded,
    ]
  );

  const playbackTimeValue = useMemo<PlaybackTimeContextType>(
    () => ({ currentTime, duration }),
    [currentTime, duration]
  );

  return (
    <AudioContext.Provider value={audioContextValue}>
      <PlaybackTimeContext.Provider value={playbackTimeValue}>
        {children}
      </PlaybackTimeContext.Provider>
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

export const usePlaybackTime = () => useContext(PlaybackTimeContext);
