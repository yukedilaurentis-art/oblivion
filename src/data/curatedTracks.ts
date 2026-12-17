import { Track } from '../types/player';

export interface CuratedSection {
  id: string;
  title: string;
  subtitle: string;
  tracks: Track[];
}

export const CURATED_TRACKS: Track[] = [];

export const TRENDING_TRACKS: Track[] = [];
export const RELAXATION_TRACKS: Track[] = [];
export const STORIES_TRACKS: Track[] = [];

export const CATEGORIES = [
  'Todos',
  'Tendências',
  'Pop & Eletrônica',
  'Sertanejo & Pagode',
  'Relax & Lofi',
  'Histórias & Podcasts',
];
