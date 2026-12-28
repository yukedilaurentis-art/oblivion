import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Play, User as UserIcon } from 'lucide-react';
import { extractYouTubeId } from '../../utils/youtube';

export type ThumbnailSize = 'small' | 'medium' | 'large';

export interface SmartThumbnailProps {
  src?: string;
  highResSrc?: string;
  videoId?: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: 'lazy' | 'eager';
  priority?: boolean;
  size?: ThumbnailSize;
  draggable?: boolean;
  variant?: 'video' | 'avatar' | 'square';
  fallbackLabel?: string;
}

// -----------------------------------------------------------------------------
// Global in-memory thumbnail cache, negative cache & in-flight deduplication
// Eliminates repeated 404/120x90 waterfall probes across scrolls, tabs & mounts
// -----------------------------------------------------------------------------
const MAX_CACHE_ENTRIES = 600;
const TRANSIENT_FAIL_TTL_MS = 60_000;
const resolvedUrlCache = new Map<string, string>(); // cacheKey -> verified fast URL
const failedUrlCache = new Map<string, number>(); // url -> expiresAt timestamp (Infinity for confirmed 120x90 placeholder)
const inFlightProbeCache = new Map<string, Promise<string | null>>();

const PREFETCH_MAX_CONCURRENT = 4;
let activePrefetchCount = 0;
const prefetchQueue: Array<{ cacheKey: string; urls: string[] }> = [];
const queuedPrefetchKeys = new Set<string>();

function isFailed(url: string): boolean {
  const expiresAt = failedUrlCache.get(url);
  if (expiresAt === undefined) return false;
  if (expiresAt !== Infinity && Date.now() > expiresAt) {
    failedUrlCache.delete(url);
    return false;
  }
  return true;
}

function setResolved(cacheKey: string, url: string) {
  if (resolvedUrlCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = resolvedUrlCache.keys().next().value;
    if (firstKey) resolvedUrlCache.delete(firstKey);
  }
  resolvedUrlCache.set(cacheKey, url);
}

function markFailed(url: string, permanent = false) {
  if (failedUrlCache.size >= MAX_CACHE_ENTRIES * 2) {
    const first = failedUrlCache.keys().next().value;
    if (first) failedUrlCache.delete(first);
  }
  failedUrlCache.set(url, permanent ? Infinity : Date.now() + TRANSIENT_FAIL_TTL_MS);
}

function normalizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
}

function resolveYouTubeId(src?: string, highResSrc?: string, videoId?: string): string | null {
  if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId.trim())) {
    return videoId.trim();
  }
  for (const candidate of [src, highResSrc]) {
    if (!candidate) continue;
    const viMatch = candidate.match(/\/vi(?:_webp)?\/([a-zA-Z0-9_-]{11})\//);
    if (viMatch?.[1]) return viMatch[1];
    const extracted = extractYouTubeId(candidate);
    if (extracted) return extracted;
  }
  return null;
}

function isLowGuaranteedYtRes(url: string): boolean {
  return /\/(?:maxresdefault|sddefault)\.(?:jpg|webp)/i.test(url);
}

function buildCacheKey(src?: string, highResSrc?: string, videoId?: string, size: ThumbnailSize = 'medium'): string {
  const ytId = resolveYouTubeId(src, highResSrc, videoId);
  if (ytId) return `yt:${ytId}:${size}`;
  return `url:${normalizeUrl(src) || normalizeUrl(highResSrc)}`;
}

/**
 * Builds an ordered list of deduplicated candidate URLs tuned to the rendered size:
 * - small  (<=160px): prefers mqdefault (320x180, 16:9, tiny & universally fast) -> hqdefault -> src
 * - medium (cards):   prefers fast non-maxres src or hqdefault (480x360, guaranteed) -> mqdefault -> img.youtube.com
 * - large  (player):  prefers cached/hqdefault instant base -> maxresdefault / sddefault (probed cleanly)
 */
function buildCandidates(
  src?: string,
  highResSrc?: string,
  videoId?: string,
  size: ThumbnailSize = 'medium'
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (raw?: string) => {
    const normalized = normalizeUrl(raw);
    if (!normalized || seen.has(normalized) || isFailed(normalized)) return;
    seen.add(normalized);
    out.push(normalized);
  };

  const ytId = resolveYouTubeId(src, highResSrc, videoId);
  const normSrc = normalizeUrl(src);
  const normHigh = normalizeUrl(highResSrc);

  if (ytId) {
    if (size === 'small') {
      push(`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`);
      push(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
      if (normSrc && !isLowGuaranteedYtRes(normSrc)) push(normSrc);
      push(`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`);
      push(`https://img.youtube.com/vi/${ytId}/default.jpg`);
    } else if (size === 'large') {
      if (normHigh) push(normHigh);
      push(`https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`);
      push(`https://i.ytimg.com/vi/${ytId}/sddefault.jpg`);
      push(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
      if (normSrc) push(normSrc);
      push(`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`);
      push(`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`);
    } else {
      // medium cards: avoid slow 404/120x90 maxresdefault probes on every scroll card!
      if (normSrc && !isLowGuaranteedYtRes(normSrc)) push(normSrc);
      push(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
      push(`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`);
      push(`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`);
      push(`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`);
      push(`https://img.youtube.com/vi/${ytId}/default.jpg`);
    }
  } else {
    push(normHigh);
    push(normSrc);
  }

  return out;
}

function getFastBaseUrl(src?: string, highResSrc?: string, videoId?: string): string | null {
  const ytId = resolveYouTubeId(src, highResSrc, videoId);
  if (!ytId) return null;
  const cachedMed = resolvedUrlCache.get(`yt:${ytId}:medium`) || resolvedUrlCache.get(`yt:${ytId}:small`);
  if (cachedMed && !isFailed(cachedMed)) return cachedMed;
  const hq = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  if (!isFailed(hq)) return hq;
  const mq = `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
  if (!isFailed(mq)) return mq;
  return null;
}

function isLikelyYouTubePlaceholder(img: HTMLImageElement, url: string): boolean {
  if (img.naturalWidth === 120 && img.naturalHeight === 90) {
    if (/\/(maxresdefault|sddefault|hqdefault|mqdefault)\.(jpg|webp)/i.test(url)) {
      return true;
    }
  }
  return img.naturalWidth === 0 || img.naturalHeight === 0;
}

/**
 * Deduplicated single-URL probe using browser Image() cache so concurrent mounts
 * and background prefetches share the exact same HTTP request.
 */
function probeImageUrl(url: string): Promise<string | null> {
  if (isFailed(url)) return Promise.resolve(null);
  const existing = inFlightProbeCache.get(url);
  if (existing) return existing;

  const promise = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (isLikelyYouTubePlaceholder(img, url)) {
        markFailed(url, true);
        resolve(null);
      } else {
        resolve(url);
      }
      inFlightProbeCache.delete(url);
    };
    img.onerror = () => {
      markFailed(url, false);
      inFlightProbeCache.delete(url);
      resolve(null);
    };
    img.src = url;
  });

  inFlightProbeCache.set(url, promise);
  return promise;
}

function drainPrefetchQueue() {
  while (activePrefetchCount < PREFETCH_MAX_CONCURRENT && prefetchQueue.length > 0) {
    const job = prefetchQueue.shift();
    if (!job) break;
    queuedPrefetchKeys.delete(job.cacheKey);

    if (resolvedUrlCache.has(job.cacheKey)) continue;
    const firstValid = job.urls.find((u) => !isFailed(u));
    if (!firstValid) continue;

    activePrefetchCount += 1;
    void probeImageUrl(firstValid)
      .then((okUrl) => {
        if (okUrl) {
          setResolved(job.cacheKey, okUrl);
        } else {
          const nextUrls = job.urls.filter((u) => u !== firstValid && !isFailed(u));
          if (nextUrls.length > 0 && !queuedPrefetchKeys.has(job.cacheKey)) {
            queuedPrefetchKeys.add(job.cacheKey);
            prefetchQueue.push({ cacheKey: job.cacheKey, urls: nextUrls });
          }
        }
      })
      .finally(() => {
        activePrefetchCount = Math.max(0, activePrefetchCount - 1);
        drainPrefetchQueue();
      });
  }
}

export function prefetchThumbnails(
  items: Array<{ id?: string; thumbnail?: string; highResThumbnail?: string }>,
  size: ThumbnailSize = 'medium'
) {
  if (typeof window === 'undefined' || !Array.isArray(items) || items.length === 0) return;

  for (const item of items) {
    const cacheKey = buildCacheKey(item.thumbnail, item.highResThumbnail, item.id, size);
    if (resolvedUrlCache.has(cacheKey) || queuedPrefetchKeys.has(cacheKey)) continue;
    const urls = buildCandidates(item.thumbnail, item.highResThumbnail, item.id, size);
    if (urls.length === 0) continue;
    queuedPrefetchKeys.add(cacheKey);
    prefetchQueue.push({ cacheKey, urls });
  }

  drainPrefetchQueue();
}

const SmartThumbnailInner: React.FC<SmartThumbnailProps> = ({
  src,
  highResSrc,
  videoId,
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = '',
  loading = 'lazy',
  priority = false,
  size = 'medium',
  draggable = false,
  variant = 'video',
  fallbackLabel,
}) => {
  const cacheKey = useMemo(
    () => buildCacheKey(src, highResSrc, videoId, size),
    [src, highResSrc, videoId, size]
  );

  const cachedUrl = resolvedUrlCache.get(cacheKey) || null;

  const candidates = useMemo(() => {
    const base = buildCandidates(src, highResSrc, videoId, size);
    if (cachedUrl && !isFailed(cachedUrl)) {
      return [cachedUrl, ...base.filter((u) => u !== cachedUrl)];
    }
    return base;
  }, [src, highResSrc, videoId, size, cachedUrl]);

  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<boolean>(() => Boolean(cachedUrl));
  const [failed, setFailed] = useState<boolean>(candidates.length === 0);
  const [retryToken, setRetryToken] = useState(0);
  const [fastBaseFailed, setFastBaseFailed] = useState(false);
  const [largeUpgradeUrl, setLargeUpgradeUrl] = useState<string | null>(() =>
    size === 'large' && cachedUrl ? cachedUrl : null
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const retriedUrlsRef = useRef<Set<string>>(new Set());
  const retryTimerRef = useRef<number | null>(null);
  const prevCacheKeyRef = useRef<string>(cacheKey);

  // Instant base image for large player stage so high-res maxresdefault never blocks first paint
  const fastBaseUrl = useMemo(
    () => (size === 'large' && !cachedUrl ? getFastBaseUrl(src, highResSrc, videoId) : null),
    [size, cachedUrl, src, highResSrc, videoId]
  );

  // Probe high-res in background ONLY when rendering a large stage without cached maxres
  useEffect(() => {
    if (size !== 'large' || cachedUrl) {
      setLargeUpgradeUrl(size === 'large' && cachedUrl ? cachedUrl : null);
      return;
    }
    const ytId = resolveYouTubeId(src, highResSrc, videoId);
    const highCandidates = [
      normalizeUrl(highResSrc),
      ytId ? `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg` : '',
      ytId ? `https://i.ytimg.com/vi/${ytId}/sddefault.jpg` : '',
    ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx && !isFailed(u));

    if (highCandidates.length === 0) return;

    let cancelled = false;
    const tryNext = async () => {
      for (const candidate of highCandidates) {
        const ok = await probeImageUrl(candidate);
        if (cancelled) return;
        if (ok) {
          setResolved(cacheKey, ok);
          setLargeUpgradeUrl(ok);
          return;
        }
      }
    };
    void tryNext();
    return () => {
      cancelled = true;
    };
  }, [size, cachedUrl, src, highResSrc, videoId, cacheKey]);

  // Reset only when the actual image identity (cacheKey) changes
  useEffect(() => {
    if (prevCacheKeyRef.current === cacheKey) return;
    prevCacheKeyRef.current = cacheKey;

    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retriedUrlsRef.current.clear();
    const hit = resolvedUrlCache.get(cacheKey);
    setIndex(0);
    setLoaded(Boolean(hit));
    setFailed(candidates.length === 0);
    setRetryToken(0);
    setFastBaseFailed(false);
    setLargeUpgradeUrl(size === 'large' && hit ? hit : null);

    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [cacheKey, candidates.length, size]);

  // Also clean up pending timer on unmount
  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  const activeFastBase = !fastBaseFailed ? fastBaseUrl : null;
  const currentUrl =
    size === 'large'
      ? largeUpgradeUrl || activeFastBase || candidates[index]
      : candidates[index];

  // If browser already has the image decoded in cache, reveal immediately with zero flicker
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img || !currentUrl) return;
    if (img.complete && img.naturalWidth > 0 && !isLikelyYouTubePlaceholder(img, currentUrl)) {
      setResolved(cacheKey, currentUrl);
      setLoaded(true);
      setFailed(false);
    }
  }, [currentUrl, cacheKey]);

  const advance = (failedUrl?: string, permanent = false) => {
    if (failedUrl) {
      markFailed(failedUrl, permanent);
      if (size === 'large' && failedUrl === fastBaseUrl) {
        setFastBaseFailed(true);
      }
      if (size === 'large' && failedUrl === largeUpgradeUrl) {
        setLargeUpgradeUrl(null);
      }
    }
    setLoaded(false);
    if (index + 1 < candidates.length) {
      setIndex((prev) => prev + 1);
    } else if (!activeFastBase || failedUrl === activeFastBase) {
      setFailed(true);
    }
  };

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (currentUrl && isLikelyYouTubePlaceholder(img, currentUrl)) {
      advance(currentUrl, true);
      return;
    }
    if (currentUrl) {
      setResolved(cacheKey, currentUrl);
    }
    setLoaded(true);
    setFailed(false);
  };

  const handleError = () => {
    if (!currentUrl) {
      setFailed(true);
      return;
    }
    const isYtStatic = /(?:ytimg|youtube)\.com\/vi/i.test(currentUrl);
    if (!isYtStatic && !retriedUrlsRef.current.has(currentUrl)) {
      retriedUrlsRef.current.add(currentUrl);
      retryTimerRef.current = window.setTimeout(() => {
        setRetryToken((n) => n + 1);
      }, 600);
      return;
    }
    advance(currentUrl, false);
  };

  const effectiveLoading: 'eager' | 'lazy' = priority || loading === 'eager' ? 'eager' : 'lazy';
  const fetchPriorityAttr = priority ? 'high' : 'auto';
  const initial = (fallbackLabel || alt || '').trim().charAt(0).toUpperCase();

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${
        variant === 'avatar' ? 'bg-zinc-800/70' : 'bg-zinc-900/75'
      } ${containerClassName}`}
    >
      {/* Shimmer only while fetching uncached image */}
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="smart-thumb-shimmer absolute inset-0 bg-white/[0.04] dark:bg-white/[0.05] overflow-hidden"
        />
      )}

      {!failed && currentUrl ? (
        <img
          ref={imgRef}
          src={retryToken > 0 ? `${currentUrl}${currentUrl.includes('?') ? '&' : '?'}r=${retryToken}` : currentUrl}
          alt={alt}
          loading={effectiveLoading}
          decoding={priority ? 'sync' : 'async'}
          draggable={draggable}
          referrerPolicy="no-referrer"
          {...({ fetchpriority: fetchPriorityAttr } as Record<string, string>)}
          onLoad={handleLoad}
          onError={handleError}
          className={`${className} transition-opacity duration-150 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-white/[0.07] via-white/[0.03] to-black/30 text-zinc-400"
        >
          {variant === 'avatar' ? (
            initial ? (
              <span className="text-sm font-bold text-white/80">{initial}</span>
            ) : (
              <UserIcon className="w-1/2 h-1/2 max-w-[24px] max-h-[24px] opacity-70" />
            )
          ) : (
            <div className="w-8 h-8 rounded-full border border-white/15 bg-white/[0.06] flex items-center justify-center">
              <Play className="w-3.5 h-3.5 text-white/60 fill-current ml-0.5" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SmartThumbnail = React.memo(SmartThumbnailInner);
