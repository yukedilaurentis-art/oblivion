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
  url?: string;
  lyrics?: string[];
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  coverGradient: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export type ThemeMode = 'dark' | 'amoled' | 'light';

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
