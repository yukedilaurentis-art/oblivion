export interface Track {
  id: string; // YouTube video ID
  title: string;
  artist: string; // Channel name
  duration: number; // In seconds
  durationFormatted: string;
  thumbnail: string;
  highResThumbnail?: string;
  category: string;
  tags?: string[];
  playsCount?: number;
  addedAt?: number;
  publishedAt?: string;
  publishedAgo?: string;
  ago?: string;
  url?: string;
  lyrics?: string[];
  isLive?: boolean;
  itemType?: 'video' | 'playlist' | 'channel';
  channelId?: string;
  playlistId?: string;
  videoCount?: string;
  subscriberCount?: string;
}

export type SearchFilterType = 'video' | 'playlist' | 'channel';
export type SearchSortOption = 'relevance' | 'newest' | 'oldest';

export interface SearchFilters {
  year: string; // '' means all years
  type: SearchFilterType;
  sort: SearchSortOption;
}

export type PlaybackRate = 0.75 | 1 | 1.25 | 1.5 | 2;
export type RepeatMode = 'off' | 'track' | 'queue' | 'one' | 'all';
export type PlayerMode = 'audio' | 'video';
export type SleepTimerOption = 'off' | '15' | '30' | '45' | '60' | 'track';

export interface Playlist {
  id: string;
  title: string;
  description: string;
  coverGradient: string;
  coverImage?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export type ThemeMode = 'amoled_black' | 'amoled' | 'light' | 'dark';
export type AppTheme = 'amoled-pure' | 'oled' | 'light';
export type AccentColor = 'roxo' | 'rosa' | 'azul' | 'dourado' | 'verde' | 'vermelho';

export interface AccentColorOption {
  id: string;
  name: string;
  hex: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  ringClass: string;
  glowClass: string;
}

export interface ThemeSettings {
  mode: ThemeMode;
  accentColorId: string;
  hapticFeedback: boolean;
  animationSpeed: 'normal' | 'snappy' | 'reduced';
  audioQuality: 'high' | 'standard' | 'saver';
  visualizerEnabled: boolean;
  defaultMode?: PlayerMode;
  autoPlayNext?: boolean;
  strictFilter?: boolean;
  contentTopic?: string;
}

export interface ImagePosition {
  x: number;
  y: number;
  zoom: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  photoURL: string;
  bannerURL: string;
  avatarPosition: ImagePosition;
  bannerPosition: ImagePosition;
  memberSince: number;
}

export interface HomeSection {
  key: string;
  title: string;
  videos: Track[];
}

export interface HistoryItem {
  track: Track;
  playedAt: number;
}

export interface Channel {
  id: string;
  name: string;
  avatar?: string;
  subscribers?: string;
  followedAt?: number;
}
