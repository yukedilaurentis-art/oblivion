import { Track } from '../types/player';
import { CURATED_TRACKS } from '../data/curatedTracks';
import { isCapacitorNative } from './native';

/**
 * Extracts a YouTube Video ID from various URL formats or returns the string if already an ID.
 */
export function extractYouTubeId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();

  // If already an 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // Handle standard youtube URLs
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

/**
 * Format seconds to MM:SS or HH:MM:SS
 */
export function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const formattedMins = mins < 10 ? `0${mins}` : `${mins}`;
  const formattedSecs = secs < 10 ? `0${secs}` : `${secs}`;

  if (hrs > 0) {
    const formattedHrs = hrs < 10 ? `0${hrs}` : `${hrs}`;
    return `${formattedHrs}:${formattedMins}:${formattedSecs}`;
  }

  return `${formattedMins}:${formattedSecs}`;
}

/**
 * Get YouTube Thumbnail URLs
 */
export function getYouTubeThumbnail(videoId: string, quality: 'default' | 'hq' | 'maxres' = 'maxres'): string {
  if (quality === 'maxres') {
    return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
  }
  if (quality === 'hq') {
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }
  return `https://img.youtube.com/vi/${videoId}/default.jpg`;
}

/**
 * Online YouTube Search & Details Helper using public Invidious & Piped APIs
 */
export async function searchYouTubeOnline(query: string, limit: number = 30): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  // 1. Check if the query is a YouTube URL or direct Video ID
  const directId = extractYouTubeId(q);
  if (directId) {
    const directTrack = await fetchVideoDetailsById(directId);
    if (directTrack) {
      return [directTrack];
    }
  }

  const qLower = q.toLowerCase();

  // Filter curated matches
  const curatedMatches = CURATED_TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(qLower) ||
      t.artist.toLowerCase().includes(qLower) ||
      t.category.toLowerCase().includes(qLower) ||
      t.tags?.some((tag) => tag.toLowerCase().includes(qLower))
  );

  // First try local backend Express API powered by yt-search (web only)
  if (!isCapacitorNative()) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const apiRes = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data && Array.isArray(data.videos) && data.videos.length > 0) {
          const serverTracks: Track[] = data.videos.slice(0, limit);
          const combined = [...curatedMatches];
          serverTracks.forEach((st) => {
            if (!combined.some((c) => c.id === st.id)) {
              combined.push(st);
            }
          });
          return combined;
        }
      }
    } catch (err) {
      // Fallback to Invidious / Piped if server API fails or times out
    }
  }

  const invidiousInstances = [
    'https://inv.tux.pizza/api/v1',
    'https://invidious.nerdvpn.de/api/v1',
    'https://yewtu.be/api/v1',
    'https://invidious.drgns.space/api/v1',
    'https://invidious.jing.rocks/api/v1',
    'https://invidious.fdn.fr/api/v1',
    'https://yt.drgnz.club/api/v1',
  ];

  const pipedInstances = [
    'https://pipedapi.kavin.rocks',
    'https://api.piped.privacydev.net',
    'https://pipedapi.mha.fi',
    'https://piped-api.garudalinux.org',
    'https://pipedapi.us.projectsegfau.lt',
    'https://api.piped.projectsegfau.lt',
  ];

  let items: any[] = [];

  // Try Invidious search first
  for (const endpoint of invidiousInstances) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(`${endpoint}/search?q=${encodeURIComponent(q)}&type=video`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          items = data.map((item) => ({
            id: item.videoId,
            title: item.title,
            artist: item.author || item.artist || 'Artista',
            authorId: item.authorId || item.authorUrl?.split('/').pop(),
            duration: item.lengthSeconds || 210,
            views: item.viewCount || 100000,
            thumbnail: item.videoThumbnails?.[0]?.url || getYouTubeThumbnail(item.videoId, 'hq'),
          }));
          break;
        }
      }
    } catch (e) {
      // try next invidious instance
    }
  }

  // Fallback to Piped API if Invidious returned empty
  if (items.length === 0) {
    for (const endpoint of pipedInstances) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);

        const res = await fetch(`${endpoint}/search?q=${encodeURIComponent(q)}&filter=music_songs`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.items) && data.items.length > 0) {
            items = data.items.map((item) => {
              const videoId = extractYouTubeId(item.url) || item.url.replace('/watch?v=', '');
              return {
                id: videoId,
                title: item.title || 'Música Online',
                artist: item.uploaderName || item.channelTitle || item.artist || 'Artista',
                authorId: item.uploaderUrl?.split('/').pop(),
                duration: item.duration > 0 ? item.duration : 210,
                views: item.views || 100000,
                thumbnail: item.thumbnail || getYouTubeThumbnail(videoId, 'hq'),
              };
            });
            break;
          }
        }
      } catch (e) {
        // try next piped
      }
    }
  }

  // Fallback Piped video filter
  if (items.length === 0) {
    for (const endpoint of pipedInstances) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);

        const res = await fetch(`${endpoint}/search?q=${encodeURIComponent(q)}&filter=videos`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.items) && data.items.length > 0) {
            items = data.items.map((item) => {
              const videoId = extractYouTubeId(item.url) || item.url.replace('/watch?v=', '');
              return {
                id: videoId,
                title: item.title || 'Música Online',
                artist: item.uploaderName || item.channelTitle || item.artist || 'Artista',
                authorId: item.uploaderUrl?.split('/').pop(),
                duration: item.duration > 0 ? item.duration : 210,
                views: item.views || 100000,
                thumbnail: item.thumbnail || getYouTubeThumbnail(videoId, 'hq'),
              };
            });
            break;
          }
        }
      } catch (e) {
        // try next
      }
    }
  }

  if (items.length > 0) {
    const liveTracks: Track[] = items.slice(0, limit).map((item) => {
      const videoId = item.id;
      return {
        id: videoId,
        title: item.title || 'Música Real',
        artist: item.artist || 'Artista do YouTube',
        duration: item.duration || 210,
        durationFormatted: formatTime(item.duration || 210),
        thumbnail: item.thumbnail || getYouTubeThumbnail(videoId, 'hq'),
        highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
        category: 'Pesquisa Online',
        tags: ['YouTube', 'Real Track', item.artist],
        playsCount: item.views || 100000,
      };
    });

    // Deduplicate
    const combined = [...curatedMatches];
    liveTracks.forEach((lt) => {
      if (!combined.some((c) => c.id === lt.id)) {
        combined.push(lt);
      }
    });
    return combined;
  }

  return curatedMatches;
}

/**
 * Fetch video details by YouTube ID via Invidious/Piped API
 */
export async function fetchVideoDetailsById(videoId: string): Promise<Track | null> {
  // Try backend server endpoint (web only)
  if (!isCapacitorNative()) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const apiRes = await fetch(`/api/video/${videoId}`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data && data.id) {
          return data;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  const invidiousEndpoints = [
    `https://inv.tux.pizza/api/v1/videos/${videoId}`,
    `https://invidious.nerdvpn.de/api/v1/videos/${videoId}`,
    `https://yewtu.be/api/v1/videos/${videoId}`,
  ];

  for (const endpoint of invidiousEndpoints) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(endpoint, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const duration = data.lengthSeconds || 210;
        return {
          id: videoId,
          title: data.title || 'Música do YouTube',
          artist: data.author || 'Canal do YouTube',
          duration,
          durationFormatted: formatTime(duration),
          thumbnail: getYouTubeThumbnail(videoId, 'hq'),
          highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
          category: 'Link do YouTube',
          tags: ['YouTube', 'Importado'],
          playsCount: data.viewCount || 50000,
        };
      }
    } catch (e) {
      // try next endpoint
    }
  }

  // Fallback track construction if API calls timeout
  return {
    id: videoId,
    title: `Vídeo do YouTube (${videoId})`,
    artist: 'Canal do YouTube',
    duration: 210,
    durationFormatted: '03:30',
    thumbnail: getYouTubeThumbnail(videoId, 'hq'),
    highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
    category: 'Link do YouTube',
    tags: ['YouTube', 'Importado'],
    playsCount: 100000,
  };
}

/**
 * Fetch real category tracks on demand (Relaxamento, Histórias, Tendências)
 */
export async function fetchLiveCategoryTracks(query: string, limit: number = 10): Promise<Track[]> {
  try {
    const results = await searchYouTubeOnline(query, limit);
    if (results.length > 0) {
      return results;
    }
  } catch (err) {
    console.warn('Category fetch error:', err);
  }
  return [];
}

/**
 * Fetch channel/artist tracks using Invidious/Piped channel API
 */
export async function fetchChannelTracks(artistNameOrId: string): Promise<Track[]> {
  try {
    const tracks = await searchYouTubeOnline(`${artistNameOrId} músicas`, 20);
    return tracks;
  } catch (e) {
    return [];
  }
}

