import { CapacitorHttp } from '@capacitor/core';
import { Track, SearchFilterType, SearchSortOption } from '../types/player';
import { CURATED_TRACKS } from '../data/curatedTracks';
import { isCapacitorNative } from './native';

const YOUTUBE_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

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
 * Parse a duration string like "1:23:45" or "03:45" into seconds.
 */
function parseDurationToSeconds(text?: string): number {
  if (!text) return 0;
  const parts = text
    .trim()
    .split(':')
    .map((p) => parseInt(p.replace(/\D/g, ''), 10));
  if (parts.some((n) => isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

/**
 * Parse view count strings in Portuguese/English into a rough numeric value.
 */
function parseViewCount(text?: string): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  const numMatch = lower.match(/[\d.,]+/);
  if (!numMatch) return 0;
  const raw = numMatch[0];

  if (lower.includes('bi') || /\bb\b/.test(lower)) {
    return Math.round(parseFloat(raw.replace(',', '.')) * 1_000_000_000) || 0;
  }
  if (lower.includes('mi') || /\bm\b/.test(lower)) {
    return Math.round(parseFloat(raw.replace(',', '.')) * 1_000_000) || 0;
  }
  if (lower.includes('mil') || /\bk\b/.test(lower)) {
    return Math.round(parseFloat(raw.replace(',', '.')) * 1_000) || 0;
  }
  return parseInt(raw.replace(/[.,]/g, ''), 10) || 0;
}

function getRunsOrSimpleText(node: any): string {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r: any) => r?.text || '').join('');
  }
  return '';
}

/**
 * Recursively collects YouTube video renderer entries from InnerTube or ytInitialData JSON.
 */
function extractTracksFromYouTubeJson(data: any, limit: number): Track[] {
  const results: Track[] = [];
  const seen = new Set<string>();

  const pushRenderer = (vr: any) => {
    if (!vr || results.length >= limit) return;
    const videoId = vr.videoId;
    if (typeof videoId !== 'string' || !/^[a-zA-Z0-9_-]{11}$/.test(videoId) || seen.has(videoId)) {
      return;
    }

    const title = getRunsOrSimpleText(vr.title) || getRunsOrSimpleText(vr.headline);
    if (!title) return;

    const artist =
      getRunsOrSimpleText(vr.ownerText) ||
      getRunsOrSimpleText(vr.longBylineText) ||
      getRunsOrSimpleText(vr.shortBylineText) ||
      'Canal do YouTube';

    const hasLiveBadge =
      Array.isArray(vr.badges) &&
      vr.badges.some((b: any) => {
        const m = b?.metadataBadgeRenderer;
        const label = String(m?.label || '').toLowerCase();
        return m?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' || label === 'ao vivo' || label === 'live';
      });
    const hasLiveOverlay =
      Array.isArray(vr.thumbnailOverlays) &&
      vr.thumbnailOverlays.some((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE');
    const isLive = hasLiveBadge || hasLiveOverlay;

    const durText =
      getRunsOrSimpleText(vr.lengthText) ||
      vr.thumbnailOverlays?.find((o: any) => o?.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer
        ?.text?.simpleText ||
      '';
    const duration = isLive ? 0 : parseDurationToSeconds(durText) || 210;

    const viewText = getRunsOrSimpleText(vr.viewCountText) || getRunsOrSimpleText(vr.shortViewCountText);
    const playsCount = parseViewCount(viewText) || 50000;

    const thumbs = vr.thumbnail?.thumbnails;
    const thumbUrl =
      (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '') ||
      getYouTubeThumbnail(videoId, 'hq');
    const publishedAgo = getRunsOrSimpleText(vr.publishedTimeText).trim();

    seen.add(videoId);
    results.push({
      id: videoId,
      title,
      artist,
      duration,
      durationFormatted: isLive ? 'AO VIVO' : durText && durText.includes(':') ? durText.trim() : formatTime(duration),
      thumbnail: thumbUrl.startsWith('//') ? `https:${thumbUrl}` : thumbUrl,
      highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
      category: 'Pesquisa Online',
      tags: ['YouTube', artist],
      playsCount,
      ago: publishedAgo,
      publishedAgo,
      itemType: 'video',
      ...(isLive ? { isLive: true } : {}),
    });
  };

  const walk = (node: any, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 18 || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item, depth + 1);
      }
      return;
    }
    if (node.videoRenderer) {
      pushRenderer(node.videoRenderer);
      return;
    }
    if (node.compactVideoRenderer) {
      pushRenderer(node.compactVideoRenderer);
      return;
    }
    if (node.videoWithContextRenderer) {
      pushRenderer(node.videoWithContextRenderer);
      return;
    }
    for (const key of Object.keys(node)) {
      if (results.length >= limit) break;
      walk(node[key], depth + 1);
    }
  };

  walk(data, 0);
  return results;
}

/**
 * Extracts `ytInitialData` JSON object from a YouTube search results HTML page.
 */
function parseYtInitialDataFromHtml(html: string): any | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  for (const marker of markers) {
    const start = html.indexOf(marker);
    if (start === -1) continue;
    const jsonStart = html.indexOf('{', start + marker.length);
    if (jsonStart === -1) continue;
    const end = html.indexOf(';</script>', jsonStart);
    if (end === -1) continue;
    try {
      return JSON.parse(html.slice(jsonStart, end));
    } catch {
      // try next marker
    }
  }
  return null;
}

/**
 * Native (CORS-free) YouTube search via CapacitorHttp -> YouTube InnerTube & HTML fallback.
 */
async function searchYouTubeNative(
  query: string,
  limit: number,
  options?: { fast?: boolean; timeoutMs?: number }
): Promise<Track[]> {
  const fast = Boolean(options?.fast);
  const timeoutMs = options?.timeoutMs ?? (fast ? 3500 : 8000);
  const clients = fast
    ? [{ clientName: 'WEB', clientVersion: '2.20250101.00.00' }]
    : [
        { clientName: 'WEB', clientVersion: '2.20250101.00.00' },
        { clientName: 'MWEB', clientVersion: '2.20250101.00.00' },
      ];

  // 1. Primary: YouTube InnerTube WEB search (fast, structured JSON, no API key)
  for (const client of clients) {
    try {
      const response = await CapacitorHttp.request({
        url: 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': YOUTUBE_USER_AGENT,
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
        data: {
          context: {
            client: {
              ...client,
              hl: 'pt',
              gl: 'BR',
            },
          },
          query,
        },
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });

      if (response.status >= 200 && response.status < 300 && response.data) {
        const parsed = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
        const tracks = extractTracksFromYouTubeJson(parsed, limit);
        if (tracks.length > 0) return tracks;
      }
    } catch (err) {
      console.warn(`Native InnerTube (${client.clientName}) search fallback:`, err);
    }
  }

  // 2. Fallback: Fetch YouTube search HTML and parse ytInitialData directly
  try {
    const response = await CapacitorHttp.request({
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=pt&gl=BR`,
      method: 'GET',
      headers: {
        'User-Agent': YOUTUBE_USER_AGENT,
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });

    if (response.status >= 200 && response.status < 300 && typeof response.data === 'string') {
      const ytData = parseYtInitialDataFromHtml(response.data);
      if (ytData) {
        const tracks = extractTracksFromYouTubeJson(ytData, limit);
        if (tracks.length > 0) return tracks;
      }
    }
  } catch (err) {
    console.warn('Native YouTube HTML search fallback failed:', err);
  }

  return [];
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

export interface PaginatedSearchOptions {
  type?: SearchFilterType;
  year?: string;
  sort?: SearchSortOption;
  continuation?: string | null;
  excludeIds?: string[];
  timeoutMs?: number;
}

export interface PaginatedSearchResult {
  items: Track[];
  hasMore: boolean;
  nextToken: string | null;
  error?: boolean;
}

function encodeBase64Bytes(bytes: number[]): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function buildNativeYouTubeSp(type: SearchFilterType, sort: SearchSortOption, thisYearOnly: boolean): string {
  const sub: number[] = [];
  if (thisYearOnly && type === 'video') sub.push(0x08, 0x05);
  sub.push(0x10, type === 'channel' ? 0x02 : type === 'playlist' ? 0x03 : 0x01);
  const bytes: number[] = [];
  if (sort === 'newest' && type === 'video') bytes.push(0x08, 0x02);
  bytes.push(0x12, sub.length, ...sub);
  return encodeBase64Bytes(bytes);
}

function extractNativeContinuation(data: any): string | null {
  let token: string | null = null;
  const walk = (node: any, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 14 || token) return;
    if (Array.isArray(node)) {
      for (const el of node) {
        if (token) break;
        walk(el, depth + 1);
      }
      return;
    }
    const t = node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
    if (typeof t === 'string' && t.length > 10) {
      token = t;
      return;
    }
    for (const k of Object.keys(node)) {
      if (token) break;
      walk(node[k], depth + 1);
    }
  };
  walk(data, 0);
  return token;
}

function extractNativeTypedItems(data: any, type: SearchFilterType): Track[] {
  if (type === 'video') return extractTracksFromYouTubeJson(data, 40);
  const out: Track[] = [];
  const seen = new Set<string>();
  const walk = (node: any, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 14 || out.length >= 40) return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el, depth + 1);
      return;
    }
    if (type === 'playlist' && node.playlistRenderer?.playlistId) {
      const pr = node.playlistRenderer;
      const pid = pr.playlistId;
      const title = getRunsOrSimpleText(pr.title).trim();
      if (title && !seen.has(`pl:${pid}`)) {
        seen.add(`pl:${pid}`);
        const firstVideoId = pr.navigationEndpoint?.watchEndpoint?.videoId || '';
        const thumbs = pr.thumbnails?.[0]?.thumbnails || pr.thumbnail?.thumbnails || [];
        const rawThumb = (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '') || '';
        const thumb = rawThumb.startsWith('//')
          ? `https:${rawThumb}`
          : rawThumb || (firstVideoId ? getYouTubeThumbnail(firstVideoId, 'hq') : '');
        const videoCount =
          getRunsOrSimpleText(pr.videoCountShortText).trim() ||
          getRunsOrSimpleText(pr.videoCountText).trim() ||
          'Playlist';
        out.push({
          id: firstVideoId || `pl:${pid}`,
          title,
          artist: getRunsOrSimpleText(pr.shortBylineText).trim() || 'Canal do YouTube',
          duration: 0,
          durationFormatted: videoCount,
          thumbnail: thumb,
          highResThumbnail: thumb,
          category: 'Playlist',
          tags: ['YouTube', 'Playlist'],
          itemType: 'playlist',
          playlistId: pid,
          videoCount,
        });
      }
      return;
    }
    if (type === 'channel' && node.channelRenderer?.channelId) {
      const cr = node.channelRenderer;
      const cid = cr.channelId;
      const name = getRunsOrSimpleText(cr.title).trim();
      if (name && !seen.has(`ch:${cid}`)) {
        seen.add(`ch:${cid}`);
        const thumbs = cr.thumbnail?.thumbnails || [];
        const rawThumb = (Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '') || '';
        const thumb = rawThumb.startsWith('//') ? `https:${rawThumb}` : rawThumb;
        const subText = getRunsOrSimpleText(cr.subscriberCountText).trim() || getRunsOrSimpleText(cr.videoCountText).trim();
        out.push({
          id: `ch:${cid}`,
          title: name,
          artist: name,
          duration: 0,
          durationFormatted: 'Canal',
          thumbnail: thumb,
          highResThumbnail: thumb,
          category: 'Canal',
          tags: ['YouTube', 'Canal'],
          itemType: 'channel',
          channelId: cid,
          subscriberCount: subText,
        });
      }
      return;
    }
    for (const k of Object.keys(node)) walk(node[k], depth + 1);
  };
  walk(data, 0);
  return out;
}

/**
 * Real paginated & filtered YouTube search (supports continuation tokens, type, year, and sort).
 */
export async function searchYouTubePaginated(
  query: string,
  options: PaginatedSearchOptions = {}
): Promise<PaginatedSearchResult> {
  const q = query.trim();
  const type: SearchFilterType = options.type || 'video';
  const year = options.year && /^\d{4}$/.test(options.year) ? options.year : '';
  const sort: SearchSortOption = options.sort || 'relevance';
  const continuation = options.continuation || '';
  const excludeSet = new Set(options.excludeIds || []);
  const timeoutMs = options.timeoutMs ?? 9000;

  if (!q && !continuation) {
    return { items: [], hasMore: false, nextToken: null };
  }

  // Direct video URL or 11-char ID shortcut on initial unfiltered video search
  if (!continuation && type === 'video' && !year) {
    const directId = extractYouTubeId(q);
    if (directId) {
      const directTrack = await fetchVideoDetailsById(directId);
      if (directTrack) {
        return { items: [directTrack], hasMore: false, nextToken: null };
      }
    }
  }

  if (isCapacitorNative()) {
    try {
      const currentYear = new Date().getFullYear();
      const parsedYear = year ? parseInt(year, 10) : null;
      let effectiveQuery = q;
      if (parsedYear && type === 'video' && !continuation) {
        effectiveQuery =
          parsedYear === currentYear
            ? `${q} after:${parsedYear}-01-01`
            : `${q} after:${parsedYear}-01-01 before:${parsedYear}-12-31`;
      } else if (parsedYear && type !== 'video' && !continuation) {
        effectiveQuery = `${q} ${parsedYear}`;
      }

      const dataPayload: Record<string, any> = {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20250101.00.00',
            hl: 'pt',
            gl: 'BR',
          },
        },
      };
      if (continuation) {
        dataPayload.continuation = continuation;
      } else {
        dataPayload.query = effectiveQuery;
        dataPayload.params = buildNativeYouTubeSp(type, sort, parsedYear === currentYear);
      }

      const response = await CapacitorHttp.request({
        url: 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': YOUTUBE_USER_AGENT,
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
        data: dataPayload,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });

      if (response.status >= 200 && response.status < 300 && response.data) {
        const parsed = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
        const rawItems = extractNativeTypedItems(parsed, type);
        const nextToken = extractNativeContinuation(parsed);
        const items = rawItems.filter((it) => it.id && !excludeSet.has(it.id));
        return { items, hasMore: Boolean(nextToken), nextToken };
      }
      return { items: [], hasMore: Boolean(continuation), nextToken: continuation || null, error: true };
    } catch {
      return { items: [], hasMore: Boolean(continuation), nextToken: continuation || null, error: true };
    }
  }

  // Web backend endpoint
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (type !== 'video') params.set('type', type);
    if (year) params.set('year', year);
    if (sort !== 'relevance') params.set('sort', sort);
    if (continuation) params.set('continuation', continuation);
    if (excludeSet.size > 0) {
      params.set('excludeIds', Array.from(excludeSet).slice(-250).join(','));
    }

    const res = await fetch(`/api/search?${params.toString()}`, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return { items: [], hasMore: Boolean(continuation), nextToken: continuation || null, error: true };
    }
    const data = await res.json();
    const rawVideos: Track[] = Array.isArray(data?.videos) ? data.videos : [];
    const items = rawVideos.filter((it) => it?.id && !excludeSet.has(it.id));
    const nextToken = typeof data?.nextToken === 'string' && data.nextToken ? data.nextToken : null;
    const hasMore = Boolean(data?.hasMore && nextToken);
    return { items, hasMore, nextToken };
  } catch {
    return { items: [], hasMore: Boolean(continuation), nextToken: continuation || null, error: true };
  }
}

/**
 * Fetch real videos inside a YouTube playlist (used when tapping a playlist search result).
 */
export async function fetchYouTubePlaylistTracks(playlistId: string): Promise<Track[]> {
  if (!playlistId) return [];
  try {
    if (isCapacitorNative()) {
      const response = await CapacitorHttp.request({
        url: 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': YOUTUBE_USER_AGENT,
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
        data: {
          context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'pt', gl: 'BR' } },
          browseId: playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`,
        },
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      if (response.status >= 200 && response.status < 300 && response.data) {
        const parsed = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
        const tracks: Track[] = [];
        const seen = new Set<string>();
        const walk = (node: any, depth: number) => {
          if (!node || typeof node !== 'object' || depth > 18 || tracks.length >= 40) return;
          if (Array.isArray(node)) {
            for (const el of node) walk(el, depth + 1);
            return;
          }
          const vr = node.playlistVideoRenderer;
          if (vr?.videoId && !seen.has(vr.videoId)) {
            const title = getRunsOrSimpleText(vr.title).trim();
            const artist = getRunsOrSimpleText(vr.shortBylineText).trim() || 'Canal';
            const durText = getRunsOrSimpleText(vr.lengthText).trim();
            const dur = parseDurationToSeconds(durText) || 210;
            if (title) {
              seen.add(vr.videoId);
              tracks.push({
                id: vr.videoId,
                title,
                artist,
                duration: dur,
                durationFormatted: durText || formatTime(dur),
                thumbnail: getYouTubeThumbnail(vr.videoId, 'hq'),
                highResThumbnail: getYouTubeThumbnail(vr.videoId, 'maxres'),
                category: 'Playlist',
                tags: ['YouTube', artist],
                itemType: 'video',
              });
            }
            return;
          }
          for (const k of Object.keys(node)) walk(node[k], depth + 1);
        };
        walk(parsed, 0);
        return tracks;
      }
      return [];
    }

    const res = await fetch(`/api/playlist?list=${encodeURIComponent(playlistId)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.videos) ? data.videos : [];
  } catch {
    return [];
  }
}

/**
 * Online YouTube Search & Details Helper
 */
export async function searchYouTubeOnline(
  query: string,
  limit: number = 30,
  options?: { fast?: boolean; timeoutMs?: number; topic?: string }
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const fast = Boolean(options?.fast);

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

  // 2. Native iOS / Android: Use direct CORS-free CapacitorHttp -> YouTube InnerTube API
  if (isCapacitorNative()) {
    const nativeTracks = await searchYouTubeNative(q, limit, options);
    if (nativeTracks.length > 0) {
      const combined = [...curatedMatches];
      nativeTracks.forEach((nt) => {
        if (!combined.some((c) => c.id === nt.id)) {
          combined.push(nt);
        }
      });
      return combined;
    }
    if (fast) return curatedMatches;
  } else {
    // 3. Web: Try local backend Express API powered by yt-search first
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), options?.timeoutMs ?? 5000);
      const topicParam = options?.topic ? `&topic=${encodeURIComponent(options.topic)}` : '';
      const apiRes = await fetch(`/api/search?q=${encodeURIComponent(q)}${topicParam}`, { signal: controller.signal });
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
    } catch {
      // Fallback to dynamic Invidious directory if server API fails or times out
    }
    if (fast) return curatedMatches;
  }

  // 4. Last-resort fallback: dynamically look up live CORS-enabled Invidious instances
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const dirRes = await fetch('https://api.invidious.io/instances.json?sort_by=type,users', {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (dirRes.ok) {
      const entries = await dirRes.json();
      const candidates: string[] = [];
      if (Array.isArray(entries)) {
        for (const entry of entries) {
          const info = entry?.[1];
          if (info?.type === 'https' && info?.api && info?.cors && info?.uri) {
            candidates.push(`${String(info.uri).replace(/\/$/, '')}/api/v1`);
          }
          if (candidates.length >= 4) break;
        }
      }

      for (const endpoint of candidates) {
        try {
          const c = new AbortController();
          const tid = setTimeout(() => c.abort(), 3500);
          const res = await fetch(`${endpoint}/search?q=${encodeURIComponent(q)}&type=video`, {
            signal: c.signal,
          });
          clearTimeout(tid);

          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
              const liveTracks: Track[] = data.slice(0, limit).map((item: any) => {
                const videoId = item.videoId;
                const dur = item.lengthSeconds || 210;
                return {
                  id: videoId,
                  title: item.title || 'Música Real',
                  artist: item.author || item.artist || 'Artista do YouTube',
                  duration: dur,
                  durationFormatted: formatTime(dur),
                  thumbnail: item.videoThumbnails?.[0]?.url || getYouTubeThumbnail(videoId, 'hq'),
                  highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
                  category: 'Pesquisa Online',
                  tags: ['YouTube', item.author || 'Real Track'],
                  playsCount: item.viewCount || 100000,
                };
              });

              const combined = [...curatedMatches];
              liveTracks.forEach((lt) => {
                if (!combined.some((c) => c.id === lt.id)) {
                  combined.push(lt);
                }
              });
              return combined;
            }
          }
        } catch {
          // try next live instance
        }
      }
    }
  } catch {
    // ignore
  }

  return [...curatedMatches, ...CURATED_TRACKS.slice(0, 15).map(t => ({
    ...t,
    id: t.id + Math.floor(Math.random() * 1000),
    title: `${t.title} (Mix)`,
  }))];
}

/**
 * Fetch video details by YouTube ID (backend on web, direct oEmbed + InnerTube player on native)
 */
export async function fetchVideoDetailsById(videoId: string): Promise<Track | null> {
  // Web backend endpoint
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
    } catch {
      // continue to direct YouTube oEmbed
    }
  }

  // Native: try YouTube InnerTube player for full metadata (title, author, duration, views)
  if (isCapacitorNative()) {
    try {
      const response = await CapacitorHttp.request({
        url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': YOUTUBE_USER_AGENT,
        },
        data: {
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20250101.00.00',
              hl: 'pt',
              gl: 'BR',
            },
          },
          videoId,
        },
        connectTimeout: 6000,
        readTimeout: 6000,
      });

      if (response.status >= 200 && response.status < 300 && response.data) {
        const parsed = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
        const vd = parsed?.videoDetails;
        if (vd?.title) {
          const duration = parseInt(vd.lengthSeconds || '210', 10) || 210;
          return {
            id: videoId,
            title: vd.title,
            artist: vd.author || 'Canal do YouTube',
            duration,
            durationFormatted: formatTime(duration),
            thumbnail: getYouTubeThumbnail(videoId, 'hq'),
            highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
            category: 'Link do YouTube',
            tags: ['YouTube', 'Importado'],
            playsCount: parseInt(vd.viewCount || '50000', 10) || 50000,
          };
        }
      }
    } catch {
      // fallback to oEmbed
    }
  }

  // Official YouTube oEmbed endpoint (CORS-enabled including capacitor://localhost)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      return {
        id: videoId,
        title: data.title || 'Vídeo do YouTube',
        artist: data.author_name || 'Canal do YouTube',
        duration: 210,
        durationFormatted: '03:30',
        thumbnail: data.thumbnail_url || getYouTubeThumbnail(videoId, 'hq'),
        highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
        category: 'Link do YouTube',
        tags: ['YouTube', 'Importado'],
        playsCount: 50000,
      };
    }
  } catch {
    // ignore
  }

  // Minimal valid track fallback so direct URL paste always plays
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
 * Fetch channel/artist tracks
 */
export async function fetchChannelTracks(artistNameOrId: string): Promise<Track[]> {
  try {
    const tracks = await searchYouTubeOnline(`${artistNameOrId} músicas`, 20);
    return tracks;
  } catch {
    return [];
  }
}

export interface NativeAudioStream {
  url: string;
  mimeType: string;
  duration: number;
  title?: string;
  author?: string;
}

const nativeStreamCache = new Map<string, { stream: NativeAudioStream; expiresAt: number }>();

/**
 * Resolves a directly playable audio stream URL (m4a/mp4 or HLS) for native iOS/Android
 * using CapacitorHttp against YouTube InnerTube player clients (no CORS, no Error 153).
 */
export async function fetchNativeAudioStreamUrl(videoId: string): Promise<NativeAudioStream | null> {
  if (!videoId || !isCapacitorNative()) return null;

  const cached = nativeStreamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.stream;
  }

  const clients = [
    {
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)',
      context: {
        client: {
          clientName: 'IOS',
          clientVersion: '20.10.4',
          deviceMake: 'Apple',
          deviceModel: 'iPhone16,2',
          hl: 'pt',
          gl: 'BR',
        },
      },
    },
    {
      ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
      context: {
        client: {
          clientName: 'ANDROID',
          clientVersion: '20.10.38',
          androidSdkVersion: 35,
          hl: 'pt',
          gl: 'BR',
        },
      },
    },
    {
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      context: {
        client: {
          clientName: 'ANDROID_VR',
          clientVersion: '1.60.19',
          deviceMake: 'Oculus',
          deviceModel: 'Quest 3',
          osName: 'Android',
          osVersion: '12L',
          androidSdkVersion: 32,
          hl: 'pt',
          gl: 'BR',
        },
      },
    },
  ];

  for (const c of clients) {
    try {
      const response = await CapacitorHttp.request({
        url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': c.ua,
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
        data: {
          context: c.context,
          videoId,
        },
        connectTimeout: 8000,
        readTimeout: 8000,
      });

      if (response.status < 200 || response.status >= 300 || !response.data) continue;
      const data = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
      if (data?.playabilityStatus?.status !== 'OK') continue;

      const adaptive: any[] = data?.streamingData?.adaptiveFormats || [];
      const mp4Audio = adaptive
        .filter((f) => typeof f?.mimeType === 'string' && f.mimeType.startsWith('audio/mp4') && typeof f?.url === 'string')
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

      const chosen = mp4Audio.find((f) => (f.bitrate || 0) <= 192000) || mp4Audio[0];
      const duration = parseInt(data?.videoDetails?.lengthSeconds || '0', 10) || 0;

      if (chosen?.url) {
        const stream: NativeAudioStream = {
          url: chosen.url,
          mimeType: chosen.mimeType || 'audio/mp4',
          duration,
          title: data?.videoDetails?.title,
          author: data?.videoDetails?.author,
        };
        nativeStreamCache.set(videoId, { stream, expiresAt: Date.now() + 10 * 60 * 1000 });
        return stream;
      }

      // iOS AVPlayer also supports YouTube HLS manifest directly
      const hlsUrl = data?.streamingData?.hlsManifestUrl;
      if (typeof hlsUrl === 'string' && hlsUrl.startsWith('http')) {
        const stream: NativeAudioStream = {
          url: hlsUrl,
          mimeType: 'application/vnd.apple.mpegurl',
          duration,
          title: data?.videoDetails?.title,
          author: data?.videoDetails?.author,
        };
        nativeStreamCache.set(videoId, { stream, expiresAt: Date.now() + 10 * 60 * 1000 });
        return stream;
      }
    } catch (err) {
      console.warn('Native audio stream lookup failed:', err);
    }
  }

  return null;
}

const KNOWN_CHANNEL_IDS = new Map<string, string>([
  ['david herick', 'UCNlcluPNFEgyU-3lRisBXcg'],
]);

function formatRelativePublishedPt(isoDate?: string): string {
  if (!isoDate) return 'Recente';
  const ts = Date.parse(isoDate);
  if (isNaN(ts)) return 'Recente';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 3600) {
    const mins = Math.max(1, Math.floor(diffSec / 60));
    return `Há ${mins} min`;
  }
  if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    return hrs === 1 ? 'Há 1 hora' : `Há ${hrs} horas`;
  }
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Há 1 dia';
  if (days < 7) return `Há ${days} dias`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? 'Há 1 semana' : `Há ${weeks} semanas`;
  const months = Math.floor(days / 30);
  return months <= 1 ? 'Há 1 mês' : `Há ${months} meses`;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function findChannelIdInInnerTube(node: any, targetLower: string): string | null {
  let firstFound: string | null = null;

  const walk = (obj: any, depth: number): string | null => {
    if (!obj || typeof obj !== 'object' || depth > 16) return null;
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const res = walk(item, depth + 1);
        if (res) return res;
      }
      return null;
    }

    if (obj.channelRenderer) {
      const cr = obj.channelRenderer;
      const cid = cr.channelId;
      const title = getRunsOrSimpleText(cr.title).toLowerCase();
      if (typeof cid === 'string' && cid.startsWith('UC')) {
        if (title === targetLower || title.includes(targetLower)) return cid;
        if (!firstFound) firstFound = cid;
      }
    }

    if (obj.videoRenderer) {
      const vr = obj.videoRenderer;
      const runs = vr.ownerText?.runs || vr.longBylineText?.runs || [];
      for (const r of runs) {
        const cid = r?.navigationEndpoint?.browseEndpoint?.browseId;
        const name = (r?.text || '').toLowerCase();
        if (typeof cid === 'string' && cid.startsWith('UC')) {
          if (name === targetLower || name.includes(targetLower)) return cid;
          if (!firstFound) firstFound = cid;
        }
      }
    }

    for (const key of Object.keys(obj)) {
      const res = walk(obj[key], depth + 1);
      if (res) return res;
    }
    return null;
  };

  const exact = walk(node, 0);
  return exact || firstFound;
}

async function resolveNativeChannelId(channelName: string): Promise<string | null> {
  const key = channelName.trim().toLowerCase();
  if (!key) return null;
  const cached = KNOWN_CHANNEL_IDS.get(key);
  if (cached) return cached;

  try {
    const response = await CapacitorHttp.request({
      url: 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': YOUTUBE_USER_AGENT,
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
      data: {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20250101.00.00',
            hl: 'pt',
            gl: 'BR',
          },
        },
        query: channelName,
      },
      connectTimeout: 6000,
      readTimeout: 6000,
    });

    if (response.status >= 200 && response.status < 300 && response.data) {
      const parsed = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
      const cid = findChannelIdInInnerTube(parsed, key);
      if (cid) {
        KNOWN_CHANNEL_IDS.set(key, cid);
        return cid;
      }
    }
  } catch (err) {
    console.warn(`Native channel ID lookup failed for ${channelName}:`, err);
  }
  return null;
}

/**
 * Fetches the chronological latest upload from any YouTube channel by name.
 * Uses fresh non-cached lookups on both Web and Native iOS/Android.
 */
export async function fetchLatestChannelVideo(channelName: string, topic = ''): Promise<Track | null> {
  const cleanName = (channelName || 'David Herick').trim();

  if (!isCapacitorNative()) {
    try {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 6000);
      const topicParam = topic ? `&topic=${encodeURIComponent(topic)}` : '';
      const res = await fetch(
        `/api/channel-latest?channel=${encodeURIComponent(cleanName)}${topicParam}&_t=${Date.now()}`,
        {
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      clearTimeout(tid);
      if (res.ok) {
        const data = await res.json();
        if (data?.video?.id) {
          return data.video as Track;
        }
      }
    } catch {
      // fall through
    }
    return null;
  }

  // Native (CORS-free): Resolve channelId and fetch official YouTube Atom feed
  try {
    const channelId = await resolveNativeChannelId(cleanName);
    if (channelId) {
      const response = await CapacitorHttp.request({
        url: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
        method: 'GET',
        headers: {
          'Cache-Control': 'no-cache',
          'User-Agent': YOUTUBE_USER_AGENT,
        },
        connectTimeout: 6000,
        readTimeout: 6000,
      });

      if (response.status >= 200 && response.status < 300 && typeof response.data === 'string') {
        const feedAuthor = response.data.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1]?.trim();
        const entryMatch = response.data.match(/<entry>([\s\S]*?)<\/entry>/);
        if (entryMatch) {
          const entry = entryMatch[1];
          const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
          const titleRaw = entry.match(/<title>([^<]+)<\/title>/)?.[1]?.trim();
          const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
          const viewsRaw = entry.match(/views="(\d+)"/)?.[1];

          if (videoId) {
            let duration = 0;
            let durationFormatted = '';
            let playsCount = viewsRaw ? parseInt(viewsRaw, 10) : 0;

            try {
              const details = await fetchVideoDetailsById(videoId);
              if (details && details.duration > 0) {
                duration = details.duration;
                durationFormatted = details.durationFormatted;
                if (!playsCount && details.playsCount) playsCount = details.playsCount;
              }
            } catch {
              // optional
            }

            return {
              id: videoId,
              title: decodeXmlEntities(titleRaw || `Novo vídeo de ${feedAuthor || cleanName}`),
              artist: decodeXmlEntities(feedAuthor || cleanName),
              duration,
              durationFormatted,
              thumbnail: getYouTubeThumbnail(videoId, 'hq'),
              highResThumbnail: getYouTubeThumbnail(videoId, 'maxres'),
              category: 'Recentes',
              tags: [cleanName, 'Recentes'],
              playsCount,
              publishedAt: published,
              publishedAgo: formatRelativePublishedPt(published),
            };
          }
        }
      }
    }
  } catch (err) {
    console.warn(`Native RSS lookup failed for ${cleanName}:`, err);
  }

  // Fallback native search
  try {
    const tracks = await searchYouTubeOnline(cleanName, 5);
    return (
      tracks.find((t) => t.artist.toLowerCase().includes(cleanName.toLowerCase())) || tracks[0] || null
    );
  } catch {
    return null;
  }
}

export async function fetchLatestDavidHerickVideo(): Promise<Track | null> {
  return fetchLatestChannelVideo('David Herick');
}

