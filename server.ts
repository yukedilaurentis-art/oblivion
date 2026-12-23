import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import ytSearchModule, { type VideoSearchResult } from "yt-search";

const ytSearch =
  typeof ytSearchModule === "function"
    ? ytSearchModule
    : (ytSearchModule as unknown as { default: typeof ytSearchModule }).default;

interface VideoItem {
  id: string;
  title: string;
  artist: string;
  duration: number;
  durationFormatted: string;
  thumbnail: string;
  highResThumbnail: string;
  category: string;
  tags: string[];
  playsCount: number;
  ago?: string;
  publishedAgo?: string;
  isLive?: boolean;
  itemType?: "video" | "playlist" | "channel";
  channelId?: string;
  playlistId?: string;
  videoCount?: string;
  subscriberCount?: string;
}

const BLOCKED_TERMS = [
  "aposta", "cassino", "tigrinho", "betano", "bet365", "proibidao",
  "suno", "udio", "gerado por ia", "ia gerado", "ai generated",
  "racismo", "homofobia", "transfobia", "intolerancia",
];

const PT_WORDS = [
  "como", "novo", "novos", "nova", "novas", "meu", "minha", "para", "com",
  "mais", "melhor", "melhores", "todas", "todos", "tudo", "guia", "dicas",
  "brasil", "brasileiro", "portugues", "ptbr", "pt-br", "episodio", "parte",
  "onde", "qual", "quando", "aqui", "agora", "musica", "musicas", "trilha",
  "jogando", "analise", "resumo", "tutorial", "completo", "completa", "atualizacao",
];

const EN_ONLY_WORDS = [
  "the ", "how to", "best ", "tips ", "tricks", "review", "episode ", "part ",
  "official", "trailer", "why ", "what ", "when ", "where ", "with ", "my ",
  "guide to", "worth it", "honest", "reacting", "playing ", "ranking",
];

const PT_ACCENT_REGEX = /[ãõçáéíóúâêôà]/i;

function norm(s: string): string {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function isBlocked(text: string): boolean {
  const n = norm(text);
  return BLOCKED_TERMS.some((b) => n.includes(b));
}

function scorePortuguese(title: string, author: string): number {
  const raw = `${title} ${author}`;
  const n = norm(raw);
  let score = 0;
  if (PT_ACCENT_REGEX.test(title)) score += 4;
  if (PT_ACCENT_REGEX.test(author)) score += 2;
  if (/\b(pt-?br|brasil|br|portugues)\b/.test(n)) score += 5;
  for (const w of PT_WORDS) if (n.includes(w)) score += 2;
  for (const w of EN_ONLY_WORDS) if (n.includes(w)) score -= 2.5;
  return score;
}

function isEnglishQuery(query: string): boolean {
  const n = norm(query);
  if (PT_ACCENT_REGEX.test(query)) return false;
  let ptHits = 0;
  let enHits = 0;
  for (const w of PT_WORDS) if (n.includes(w)) ptHits++;
  for (const w of EN_ONLY_WORDS) if (n.includes(w.trim())) enHits++;
  return ptHits === 0 && enHits >= 1;
}

function matchesTopic(text: string, topic: string): boolean {
  const cleanTopic = norm(topic).trim();
  if (!cleanTopic) return true;
  const n = norm(text);
  const tokens = cleanTopic.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return n.includes(cleanTopic);
  return tokens.some((t) => n.includes(t));
}

function parseDurationToSeconds(label: string): number {
  if (!label) return 240;
  const parts = label.split(":").map((p) => parseInt(p, 10));
  if (parts.some((n) => isNaN(n))) return 240;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 240;
}

function parseAgoRank(ago?: string): number {
  const n = norm(ago || "");
  if (!n) return 999999;
  const numMatch = n.match(/(\d+)/);
  const value = numMatch ? parseInt(numMatch[1], 10) : 1;
  if (n.includes("min") || n.includes("seg") || n.includes("sec")) return value;
  if (n.includes("hour") || n.includes("hora") || /\bh\b/.test(n)) return value * 60;
  if (n.includes("day") || n.includes("dia")) return value * 60 * 24;
  if (n.includes("week") || n.includes("semana")) return value * 60 * 24 * 7;
  if (n.includes("month") || n.includes("mes")) return value * 60 * 24 * 30;
  if (n.includes("year") || n.includes("ano")) return value * 60 * 24 * 365;
  return 999999;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dedupeVideos(videos: VideoItem[]): VideoItem[] {
  const seen = new Set<string>();
  const out: VideoItem[] = [];
  for (const v of videos) {
    if (!v.id || seen.has(v.id)) continue;
    seen.add(v.id);
    out.push(v);
  }
  return out;
}

interface RawYTVideo {
  videoId: string;
  title: string;
  author: string;
  duration: number;
  durationFormatted: string;
  thumbnail: string;
  ago: string;
  views?: number;
  isLive?: boolean;
}

interface RawYTPageResult {
  items: VideoItem[];
  nextToken: string | null;
  failed?: boolean;
}

type SearchItemType = "video" | "playlist" | "channel";
type SearchSortType = "relevance" | "newest" | "oldest";

function getRunsText(node: any): string {
  if (!node) return "";
  if (typeof node.simpleText === "string") return node.simpleText;
  if (Array.isArray(node.runs)) return node.runs.map((r: any) => r?.text || "").join("");
  return "";
}

function buildYouTubeSp(type: SearchItemType, sort: SearchSortType, thisYearOnly: boolean): string {
  const sub: number[] = [];
  if (thisYearOnly && type === "video") sub.push(0x08, 0x05); // upload_date: this year
  sub.push(0x10, type === "channel" ? 0x02 : type === "playlist" ? 0x03 : 0x01);
  const bytes: number[] = [];
  if (sort === "newest" && type === "video") bytes.push(0x08, 0x02); // upload date (newest)
  bytes.push(0x12, sub.length, ...sub);
  return Buffer.from(bytes).toString("base64");
}

function estimatePublishedYear(ago?: string): number | null {
  const n = norm(ago || "");
  if (!n) return null;
  const nowYear = new Date().getFullYear();
  if (
    n.includes("min") ||
    n.includes("seg") ||
    n.includes("sec") ||
    n.includes("hour") ||
    n.includes("hora") ||
    n.includes("day") ||
    n.includes("dia") ||
    n.includes("week") ||
    n.includes("semana") ||
    n.includes("agora") ||
    n.includes("just now") ||
    n.includes("hoje") ||
    n.includes("today")
  ) {
    return nowYear;
  }
  const numMatch = n.match(/(\d+)/);
  const val = numMatch ? parseInt(numMatch[1], 10) : 1;
  if (n.includes("month") || n.includes("mes")) {
    const d = new Date();
    d.setMonth(d.getMonth() - val);
    return d.getFullYear();
  }
  if (n.includes("year") || n.includes("ano")) {
    return nowYear - val;
  }
  return null;
}

function normalizeThumb(url?: string, fallbackId?: string): string {
  if (url && typeof url === "string") {
    return url.startsWith("//") ? `https:${url}` : url;
  }
  return fallbackId ? `https://i.ytimg.com/vi/${fallbackId}/hqdefault.jpg` : "";
}

function extractContinuationTokenFromContainers(data: any): string | null {
  let token: string | null = null;
  const walk = (node: any, depth: number) => {
    if (!node || typeof node !== "object" || depth > 14 || token) return;
    if (Array.isArray(node)) {
      for (const el of node) {
        if (token) break;
        walk(el, depth + 1);
      }
      return;
    }
    const cir = node.continuationItemRenderer;
    const t = cir?.continuationEndpoint?.continuationCommand?.token;
    if (typeof t === "string" && t.length > 10) {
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

function extractSearchItemsFromData(data: any, targetType: SearchItemType): VideoItem[] {
  const items: VideoItem[] = [];
  const seen = new Set<string>();

  const pushVideo = (vr: any) => {
    if (!vr?.videoId || seen.has(vr.videoId)) return;
    const title = getRunsText(vr.title).trim();
    const author =
      getRunsText(vr.ownerText).trim() ||
      getRunsText(vr.longBylineText).trim() ||
      getRunsText(vr.shortBylineText).trim() ||
      "Canal";
    const lengthStr = getRunsText(vr.lengthText).trim();
    const ago = getRunsText(vr.publishedTimeText).trim();
    const hasLiveBadge =
      Array.isArray(vr.badges) &&
      vr.badges.some((b: any) => {
        const m = b?.metadataBadgeRenderer;
        const label = String(m?.label || "").toLowerCase();
        return m?.style === "BADGE_STYLE_TYPE_LIVE_NOW" || label === "ao vivo" || label === "live";
      });
    const hasLiveOverlay =
      Array.isArray(vr.thumbnailOverlays) &&
      vr.thumbnailOverlays.some((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style === "LIVE");
    const isLive = hasLiveBadge || hasLiveOverlay;
    if (!title || (!lengthStr && !isLive)) return;
    if (isBlocked(`${title} ${author}`)) return;
    seen.add(vr.videoId);
    items.push({
      id: vr.videoId,
      title,
      artist: author,
      duration: isLive ? 0 : parseDurationToSeconds(lengthStr),
      durationFormatted: isLive ? "AO VIVO" : lengthStr,
      thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
      highResThumbnail: `https://i.ytimg.com/vi/${vr.videoId}/maxresdefault.jpg`,
      category: "Pesquisa",
      tags: ["YouTube", author],
      playsCount: 50000,
      ago,
      publishedAgo: ago,
      itemType: "video",
      ...(isLive ? { isLive: true } : {}),
    });
  };

  const pushPlaylist = (pr: any) => {
    const playlistId = pr?.playlistId;
    if (!playlistId || typeof playlistId !== "string" || seen.has(`pl:${playlistId}`)) return;
    const title = getRunsText(pr.title).trim();
    if (!title) return;
    const author =
      getRunsText(pr.shortBylineText).trim() ||
      getRunsText(pr.longBylineText).trim() ||
      "Canal do YouTube";
    if (isBlocked(`${title} ${author}`)) return;
    const firstVideoId =
      pr.navigationEndpoint?.watchEndpoint?.videoId ||
      pr.videos?.[0]?.childVideoRenderer?.videoId ||
      "";
    const thumbs =
      pr.thumbnails?.[0]?.thumbnails ||
      pr.thumbnail?.thumbnails ||
      [];
    const lastThumb = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : "";
    const thumb = normalizeThumb(lastThumb, firstVideoId || undefined);
    const videoCount =
      getRunsText(pr.videoCountShortText).trim() ||
      getRunsText(pr.videoCountText).trim() ||
      (pr.videoCount ? `${pr.videoCount} vídeos` : "");
    seen.add(`pl:${playlistId}`);
    items.push({
      id: firstVideoId || `pl:${playlistId}`,
      title,
      artist: author,
      duration: 0,
      durationFormatted: videoCount || "Playlist",
      thumbnail: thumb,
      highResThumbnail: thumb,
      category: "Playlist",
      tags: ["YouTube", "Playlist"],
      playsCount: 0,
      ago: "",
      publishedAgo: "",
      itemType: "playlist",
      playlistId,
      videoCount,
    });
  };

  const pushChannel = (cr: any) => {
    const channelId = cr?.channelId;
    if (!channelId || typeof channelId !== "string" || seen.has(`ch:${channelId}`)) return;
    const name = getRunsText(cr.title).trim();
    if (!name) return;
    if (isBlocked(name)) return;
    const thumbs = cr.thumbnail?.thumbnails || [];
    const lastThumb = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : "";
    const thumb = normalizeThumb(lastThumb);
    const subText =
      getRunsText(cr.subscriberCountText).trim() ||
      getRunsText(cr.videoCountText).trim() ||
      "";
    const subLabel =
      subText && !subText.startsWith("@")
        ? subText
        : getRunsText(cr.videoCountText).trim() || subText;
    seen.add(`ch:${channelId}`);
    items.push({
      id: `ch:${channelId}`,
      title: name,
      artist: name,
      duration: 0,
      durationFormatted: "Canal",
      thumbnail: thumb,
      highResThumbnail: thumb,
      category: "Canal",
      tags: ["YouTube", "Canal"],
      playsCount: 0,
      ago: "",
      publishedAgo: "",
      itemType: "channel",
      channelId,
      subscriberCount: subLabel,
    });
  };

  const walk = (node: any, depth: number) => {
    if (!node || typeof node !== "object" || depth > 14) return;
    if (Array.isArray(node)) {
      for (const el of node) walk(el, depth + 1);
      return;
    }
    if (node.videoRenderer && targetType === "video") {
      pushVideo(node.videoRenderer);
      return;
    }
    if (node.playlistRenderer && targetType === "playlist") {
      pushPlaylist(node.playlistRenderer);
      return;
    }
    if (node.channelRenderer && targetType === "channel") {
      pushChannel(node.channelRenderer);
      return;
    }
    if (node.lockupViewModel && targetType === "playlist") {
      const lvm = node.lockupViewModel;
      const pid = lvm.contentId;
      const meta = lvm.metadata?.lockupMetadataViewModel;
      const title = meta?.title?.content || "";
      if (pid && title && !seen.has(`pl:${pid}`) && !isBlocked(title)) {
        const metaRows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
        const author = metaRows?.[0]?.metadataParts?.[0]?.text?.content || "Canal do YouTube";
        const thumbs = lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources || [];
        const thumb = normalizeThumb(thumbs?.[thumbs.length - 1]?.url);
        const videoCount =
          lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays?.[0]?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text ||
          "";
        seen.add(`pl:${pid}`);
        items.push({
          id: `pl:${pid}`,
          title,
          artist: author,
          duration: 0,
          durationFormatted: videoCount || "Playlist",
          thumbnail: thumb,
          highResThumbnail: thumb,
          category: "Playlist",
          tags: ["YouTube", "Playlist"],
          playsCount: 0,
          ago: "",
          publishedAgo: "",
          itemType: "playlist",
          playlistId: pid,
          videoCount,
        });
      }
      return;
    }
    for (const k of Object.keys(node)) {
      walk(node[k], depth + 1);
    }
  };

  walk(data, 0);
  return items;
}

async function fetchYouTubeSearchPage(params: {
  query: string;
  lang: "pt" | "en";
  type: SearchItemType;
  year?: string;
  sort: SearchSortType;
  continuation?: string;
  timeoutMs?: number;
}): Promise<RawYTPageResult> {
  const { query, lang, type, year, sort, continuation, timeoutMs = 8500 } = params;
  const hl = lang === "pt" ? "pt-BR" : "en";
  const gl = lang === "pt" ? "BR" : "US";
  const acceptLang = lang === "pt" ? "pt-BR,pt;q=0.9" : "en-US,en;q=0.9";
  const currentYear = new Date().getFullYear();
  const parsedYear = year && /^\d{4}$/.test(year) ? parseInt(year, 10) : null;

  let effectiveQuery = query;
  if (parsedYear && type === "video" && !continuation) {
    if (parsedYear === currentYear) {
      effectiveQuery = `${query} after:${parsedYear}-01-01`;
    } else {
      effectiveQuery = `${query} after:${parsedYear}-01-01 before:${parsedYear}-12-31`;
    }
  } else if (parsedYear && type !== "video" && !continuation) {
    effectiveQuery = `${query} ${parsedYear}`;
  }

  const sp = buildYouTubeSp(type, sort, parsedYear === currentYear);

  const postBody: Record<string, any> = {
    context: {
      client: {
        clientName: "WEB",
        clientVersion: "2.20250101.00.00",
        hl,
        gl,
      },
    },
  };
  if (continuation) {
    postBody.continuation = continuation;
  } else {
    postBody.query = effectiveQuery;
    postBody.params = sp;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": acceptLang,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      },
      body: JSON.stringify(postBody),
    });

    if (res.ok) {
      const data = await res.json();
      const rawItems = extractSearchItemsFromData(data, type);
      const nextToken = extractContinuationTokenFromContainers(data);
      const filtered = parsedYear && type === "video"
        ? rawItems.filter((item) => {
            const est = estimatePublishedYear(item.ago);
            return est === null || Math.abs(est - parsedYear) <= (parsedYear === currentYear ? 0 : 1);
          })
        : rawItems;
      return { items: filtered, nextToken };
    }
  } catch {
    if (continuation) {
      return { items: [], nextToken: continuation, failed: true };
    }
  } finally {
    clearTimeout(timer);
  }

  // Fallback to HTML scrape on initial page only
  if (continuation) {
    return { items: [], nextToken: continuation, failed: true };
  }

  const htmlController = new AbortController();
  const htmlTimer = setTimeout(() => htmlController.abort(), timeoutMs);
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(effectiveQuery)}&sp=${encodeURIComponent(sp)}&hl=${hl}&gl=${gl}&persist_hl=1&persist_gl=1`;
    const res = await fetch(url, {
      signal: htmlController.signal,
      headers: {
        "Accept-Language": acceptLang,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Cookie: `PREF=hl=${hl}&gl=${gl}`,
      },
    });
    if (!res.ok) return { items: [], nextToken: null, failed: true };
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return { items: [], nextToken: null, failed: true };
    const data = JSON.parse(match[1]);
    const rawItems = extractSearchItemsFromData(data, type);
    const nextToken = extractContinuationTokenFromContainers(data);
    const filtered = parsedYear && type === "video"
      ? rawItems.filter((item) => {
          const est = estimatePublishedYear(item.ago);
          return est === null || Math.abs(est - parsedYear) <= (parsedYear === currentYear ? 0 : 1);
        })
      : rawItems;
    return { items: filtered, nextToken };
  } catch {
    return { items: [], nextToken: null, failed: true };
  } finally {
    clearTimeout(htmlTimer);
  }
}

async function fetchYouTubeDirect(query: string, lang: "pt" | "en" = "pt", timeoutMs = 7500): Promise<RawYTVideo[]> {
  const hl = lang === "pt" ? "pt-BR" : "en";
  const gl = lang === "pt" ? "BR" : "US";
  const acceptLang = lang === "pt" ? "pt-BR,pt;q=0.9" : "en-US,en;q=0.9";
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&persist_hl=1&persist_gl=1`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "Accept-Language": acceptLang,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Cookie: `PREF=hl=${hl}&gl=${gl}`,
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return [];
    const data = JSON.parse(match[1]);
    const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

    const videos: RawYTVideo[] = [];
    for (const sec of contents) {
      for (const item of sec.itemSectionRenderer?.contents || []) {
        const vr = item.videoRenderer;
        if (!vr?.videoId) continue;
        const title = (vr.title?.runs || []).map((r: any) => r.text).join("").trim();
        const author = vr.ownerText?.runs?.[0]?.text || "Canal";
        const lengthStr = vr.lengthText?.simpleText || "";
        const ago = vr.publishedTimeText?.simpleText || "";
        const hasLiveBadge =
          Array.isArray(vr.badges) &&
          vr.badges.some((b: any) => {
            const m = b?.metadataBadgeRenderer;
            const label = String(m?.label || "").toLowerCase();
            return m?.style === "BADGE_STYLE_TYPE_LIVE_NOW" || label === "ao vivo" || label === "live";
          });
        const hasLiveOverlay =
          Array.isArray(vr.thumbnailOverlays) &&
          vr.thumbnailOverlays.some((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style === "LIVE");
        const isLive = hasLiveBadge || hasLiveOverlay;
        if (!title || (!lengthStr && !isLive)) continue;
        videos.push({
          videoId: vr.videoId,
          title,
          author,
          duration: isLive ? 0 : parseDurationToSeconds(lengthStr),
          durationFormatted: isLive ? "AO VIVO" : lengthStr,
          thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
          ago,
          views: 50000,
          isLive,
        });
      }
    }
    return videos;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchYouTubeLocalized(query: string, lang: "pt" | "en" = "pt", timeoutMs = 7500): Promise<RawYTVideo[]> {
  const direct = await fetchYouTubeDirect(query, lang, timeoutMs);
  if (direct.length > 0) return direct;
  try {
    const res = await new Promise<{ videos: VideoSearchResult[] }>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ videos: [] });
        }
      }, timeoutMs);
      ytSearch({ query, hl: lang === "pt" ? "pt" : "en", gl: lang === "pt" ? "BR" : "US" } as any)
        .then((r) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ videos: r?.videos || [] });
          }
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ videos: [] });
          }
        });
    });
    return (res.videos || []).map((v) => ({
      videoId: v.videoId,
      title: v.title,
      author: v.author?.name || "Canal",
      duration: v.seconds || 240,
      durationFormatted: v.timestamp || "04:00",
      thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      ago: v.ago || "",
      views: v.views || 50000,
    }));
  } catch {
    return [];
  }
}

function buildTopicSections(topic: string) {
  const base = topic.trim();
  if (!base) {
    return [
      { key: "forYou", title: "Para você", query: "em alta brasil videos" },
      { key: "novidades", title: "Novidades", query: "novidades brasil videos recentes" },
      { key: "guias", title: "Guias & Dicas", query: "dicas tutoriais brasil" },
      { key: "musica", title: "Músicas & Trilhas", query: "musicas playlists brasil" },
    ];
  }
  return [
    { key: "forYou", title: "Para você", query: `${base} brasil` },
    { key: "emAlta", title: "Em Alta", query: `${base} novidades atualizacao pt br` },
    { key: "dicas", title: "Dicas & Guias", query: `${base} dicas guia portugues` },
    { key: "melhores", title: "Destaques", query: `${base} melhores videos brasil` },
    { key: "trilha", title: "Trilhas & Áudios", query: `${base} musica trilha sonora` },
  ];
}

function mapVideos(rawVideos: RawYTVideo[], category: string, preferPt: boolean, topic: string): VideoItem[] {
  const filtered = rawVideos.filter((v) => {
    if (!v.videoId || !v.title) return false;
    if (isBlocked(`${v.title} ${v.author}`)) return false;
    if (topic && !matchesTopic(`${v.title} ${v.author}`, topic)) return false;
    return true;
  });

  const toItem = (v: RawYTVideo): VideoItem => ({
    id: v.videoId,
    title: v.title,
    artist: v.author,
    duration: v.duration,
    durationFormatted: v.durationFormatted,
    thumbnail: v.thumbnail,
    highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
    category,
    tags: ["YouTube", v.author],
    playsCount: v.views || 50000,
    ago: v.ago,
    publishedAgo: v.ago || "Recente",
    ...(v.isLive ? { isLive: true } : {}),
  });

  if (preferPt) {
    const scored = filtered.map((v) => ({ video: v, score: scorePortuguese(v.title, v.author) }));
    const pt = scored.filter((i) => i.score >= 1).sort((a, b) => b.score - a.score);
    const neutral = scored.filter((i) => i.score === 0);
    const others = scored.filter((i) => i.score < 0).sort((a, b) => b.score - a.score);
    const combined =
      pt.length >= 6
        ? pt
        : pt.length + neutral.length >= 6
        ? [...pt, ...neutral]
        : [...pt, ...neutral, ...others];
    return dedupeVideos(combined.map(({ video }) => toItem(video)));
  }

  return dedupeVideos(filtered.map(toItem));
}

const poolCache = new Map<string, { sections: { key: string; title: string; videos: VideoItem[] }[]; ts: number }>();
const channelCache = new Map<string, { video: VideoItem | null; ts: number }>();
const TTL_MS = 10 * 60 * 1000;

async function fetchPoolForTopic(topic: string) {
  const defs = buildTopicSections(topic);
  const results = await Promise.all(
    defs.map(async (sec) => {
      const preferPt = sec.key !== "trilha";
      const raw = await searchYouTubeLocalized(sec.query, preferPt ? "pt" : "en", 7500);
      let videos = mapVideos(raw, sec.title, preferPt, topic).slice(0, 24);
      if (videos.length < 4) {
        videos = dedupeVideos([...videos, ...mapVideos(raw, sec.title, preferPt, "")]).slice(0, 24);
      }
      return { key: sec.key, title: sec.title, videos };
    })
  );
  if (results.some((s) => s.videos.length > 0)) {
    poolCache.set(norm(topic), { sections: results, ts: Date.now() });
  }
  return results;
}

const queryCache = new Map<string, { videos: VideoItem[]; ts: number }>();

const STOP_WORDS = new Set([
  "para", "como", "mais", "melhor", "melhores", "tudo", "todos", "todas", "isso", "essa",
  "esse", "aqui", "agora", "sobre", "entre", "depois", "antes", "muito", "muitos", "pouco",
  "parte", "episodio", "video", "videos", "canal", "oficial", "live", "cortes", "shorts",
  "with", "from", "that", "this", "what", "when", "where", "your", "have", "will", "just",
  "best", "official", "music", "audio", "full", "part", "novo", "nova", "novos", "novas",
  "brasil", "ptbr", "portugues", "2024", "2025", "2026", "free", "hd", "4k", "ft", "feat",
]);

function extractInterestKeywords(
  history: { title?: string }[],
  favorites: { title?: string }[]
): string[] {
  const counts = new Map<string, number>();
  const feed = (items: { title?: string }[], weight: number) => {
    for (const item of items) {
      const words = norm(item?.title || "")
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
      for (const w of words) {
        counts.set(w, (counts.get(w) || 0) + weight);
      }
    }
  };
  feed(favorites, 2);
  feed(history, 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);
}

async function cachedSearchVideos(
  query: string,
  lang: "pt" | "en",
  category: string,
  preferPt: boolean,
  forceRefresh = false
): Promise<VideoItem[]> {
  const cleanQ = query.trim();
  if (!cleanQ || isBlocked(cleanQ)) return [];
  const cacheKey = `${lang}:${norm(cleanQ)}`;
  const cached = queryCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < TTL_MS && cached.videos.length > 0) {
    return cached.videos.map((v) => ({ ...v, category }));
  }
  const raw = await searchYouTubeLocalized(cleanQ, lang, 7000);
  const videos = mapVideos(raw, category, preferPt, "").slice(0, 20);
  if (videos.length > 0) {
    queryCache.set(cacheKey, { videos, ts: Date.now() });
  }
  return videos;
}

function dedupeAcross(candidates: VideoItem[], usedIds: Set<string>, limit: number): VideoItem[] {
  const out: VideoItem[] = [];
  for (const v of candidates) {
    if (!v?.id || usedIds.has(v.id)) continue;
    usedIds.add(v.id);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  const PORT = Number(process.env.PORT) || 3000;

  // Baseline security headers (avoid X-Frame-Options so iframe preview works)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // Lightweight in-memory rate limit for public /api/* proxy endpoints
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const RATE_WINDOW_MS = 60_000;
  const RATE_MAX_REQUESTS = 90;
  const rateCleanup = setInterval(() => {
    const now = Date.now();
    for (const [ip, bucket] of rateBuckets) {
      if (bucket.resetAt <= now) rateBuckets.delete(ip);
    }
  }, RATE_WINDOW_MS);
  rateCleanup.unref?.();

  app.use("/api", (req, res, next) => {
    if (req.path === "/health") return next();
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const current = rateBuckets.get(ip);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return next();
    }
    if (current.count >= RATE_MAX_REQUESTS) {
      return res.status(429).json({ error: "Muitas requisições. Aguarde um instante." });
    }
    current.count += 1;
    return next();
  });

  app.use(express.json({ limit: "256kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // AltStore source.json with explicit JSON Content-Type and CORS headers
  app.options("/source.json", (_req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.sendStatus(204);
  });

  app.get("/source.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    const devSourcePath = path.join(process.cwd(), "public", "source.json");
    const prodSourcePath = path.join(process.cwd(), "dist", "source.json");
    const targetPath = fs.existsSync(devSourcePath) ? devSourcePath : prodSourcePath;
    if (fs.existsSync(targetPath)) {
      return res.sendFile(targetPath);
    }
    return res.status(404).json({ error: "source.json not found" });
  });

  // Multi-signal personalized recommendations engine
  app.post("/api/recommendations", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const body = req.body || {};
      const contentTopic = String(body.contentTopic || "").trim().slice(0, 80);
      const recentSearches: string[] = Array.isArray(body.recentSearches)
        ? body.recentSearches.map((s: any) => String(s || "").trim()).filter((s: string) => s.length >= 2 && !isBlocked(s)).slice(0, 6)
        : [];
      const followedChannels: string[] = Array.isArray(body.followedChannels)
        ? body.followedChannels.map((s: any) => String(s || "").trim()).filter(Boolean).slice(0, 8)
        : [];
      const history: { id?: string; title?: string; artist?: string }[] = Array.isArray(body.history)
        ? body.history.slice(0, 25)
        : [];
      const favorites: { id?: string; title?: string; artist?: string }[] = Array.isArray(body.favorites)
        ? body.favorites.slice(0, 25)
        : [];
      const channelCounts: Record<string, number> =
        body.channelCounts && typeof body.channelCounts === "object" ? body.channelCounts : {};
      const forceRefresh = Boolean(body.refresh);

      // Rank user channels from subscriptions + watch frequency + history
      const channelWeight = new Map<string, number>();
      for (const ch of followedChannels) {
        channelWeight.set(ch, (channelWeight.get(ch) || 0) + 10);
      }
      for (const [name, count] of Object.entries(channelCounts)) {
        if (!name) continue;
        channelWeight.set(name, (channelWeight.get(name) || 0) + Number(count || 0) * 2);
      }
      for (const item of history) {
        if (item?.artist) channelWeight.set(item.artist, (channelWeight.get(item.artist) || 0) + 1);
      }
      for (const item of favorites) {
        if (item?.artist) channelWeight.set(item.artist, (channelWeight.get(item.artist) || 0) + 2);
      }

      const topChannels = Array.from(channelWeight.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name)
        .filter((name) => name.length >= 2 && !/canal do youtube/i.test(name));

      const knownChannelsNorm = new Set(topChannels.map((c) => norm(c)));
      const watchedIds = new Set(
        [...history, ...favorites].map((t) => String(t?.id || "")).filter(Boolean)
      );
      const interestKeywords = extractInterestKeywords(history, favorites);

      // 1. "Dos seus canais": merges subscribed/top-watched channels + similar creators & shared interests
      const pickedChannels = shuffleArray(topChannels.slice(0, 4)).slice(0, 2);
      const fromChannelsTask = (async () => {
        const directLists = pickedChannels.length > 0
          ? await Promise.all(
              pickedChannels.map((ch) =>
                cachedSearchVideos(`${ch}`, "pt", "Dos seus canais", true, forceRefresh)
              )
            )
          : [];

        const simSeed = pickedChannels[0] || topChannels[0] || "";
        const simKw = interestKeywords[0] || contentTopic || "";
        const simQuery = simSeed
          ? simKw
            ? `canais parecidos com ${simSeed} ${simKw}`
            : `videos parecidos com ${simSeed} brasil`
          : simKw
          ? `${simKw} canais brasil`
          : "canais criadores brasil recomendados";

        const similarVideos = await cachedSearchVideos(simQuery, "pt", "Dos seus canais", true, forceRefresh);
        const directVideos = shuffleArray(dedupeVideos(directLists.flat()));
        const discoveredSimilar = shuffleArray(
          similarVideos.filter((v) => !knownChannelsNorm.has(norm(v.artist)))
        );
        const remainingSimilar = shuffleArray(
          similarVideos.filter((v) => knownChannelsNorm.has(norm(v.artist)))
        );

        // Interleave direct subscribed videos + similar creators cleanly under "Dos seus canais"
        const merged: VideoItem[] = [];
        const maxLen = Math.max(directVideos.length, discoveredSimilar.length);
        for (let i = 0; i < maxLen; i++) {
          if (i < directVideos.length) merged.push(directVideos[i]);
          if (i < discoveredSimilar.length) merged.push(discoveredSimilar[i]);
        }
        merged.push(...remainingSimilar);
        return {
          key: "fromChannels",
          title: "Dos seus canais",
          videos: dedupeVideos(merged),
        };
      })();

      // 2. Personalized signal tasks (contribute to "Para você" and extra shelves)
      const extraSignalTasks: Promise<{ key: string; title: string; videos: VideoItem[] }>[] = [];

      const pickedSearches = shuffleArray(recentSearches.slice(0, 4)).slice(0, 2);
      if (pickedSearches.length > 0) {
        extraSignalTasks.push(
          Promise.all(
            pickedSearches.map((q) => {
              const en = isEnglishQuery(q);
              return cachedSearchVideos(
                en ? q : `${q} brasil`,
                en ? "en" : "pt",
                "Baseado nas suas pesquisas",
                !en,
                forceRefresh
              );
            })
          ).then((lists) => ({
            key: "fromSearches",
            title: "Baseado nas suas pesquisas",
            videos: shuffleArray(dedupeVideos(lists.flat())),
          }))
        );
      }

      const pickedKeywords = shuffleArray(interestKeywords).slice(0, 2);
      if (pickedKeywords.length > 0) {
        extraSignalTasks.push(
          cachedSearchVideos(
            `${pickedKeywords.join(" ")} brasil`,
            "pt",
            "Do seu interesse",
            true,
            forceRefresh
          ).then((videos) => ({
            key: "fromHistory",
            title: "Do seu interesse",
            videos: shuffleArray(videos),
          }))
        );
      }

      if (contentTopic) {
        const topicVariants = [
          `${contentTopic} brasil`,
          `${contentTopic} dicas guia pt br`,
          `${contentTopic} melhores momentos`,
        ];
        const chosenTopicQ = topicVariants[Math.floor(Math.random() * topicVariants.length)];
        extraSignalTasks.push(
          cachedSearchVideos(chosenTopicQ, "pt", contentTopic, true, forceRefresh).then((videos) => ({
            key: "topicGuide",
            title: contentTopic,
            videos: shuffleArray(videos),
          }))
        );
      }

      // 3. Varied discovery categories below main topics
      const variedCategories = [
        { key: "sonoRelax", title: "Sono e relaxamento", query: "sono relaxamento chuva lofi dormir brasil" },
        { key: "psicologia", title: "Psicologia", query: "psicologia comportamento humano mente brasil" },
        { key: "curiosidades", title: "Curiosidades", query: "curiosidades fatos interessantes ciencia brasil" },
        { key: "cortesLives", title: "Cortes de lives", query: "cortes de lives podcast brasil" },
        { key: "humor", title: "Humor", query: "humor comedia stand up brasil" },
      ];

      const categoryTasks = variedCategories.map((cat) =>
        cachedSearchVideos(cat.query, "pt", cat.title, true, forceRefresh).then((videos) => ({
          key: cat.key,
          title: cat.title,
          videos: shuffleArray(videos),
        }))
      );

      // 4. Initial "Outros" pool
      const outrosQueries = [
        "podcasts historias brasil",
        "documentarios interessantes brasil",
        "musicas playlists brasil",
      ];
      const outrosPick = outrosQueries[Math.floor(Math.random() * outrosQueries.length)];
      const outrosTask = cachedSearchVideos(outrosPick, "pt", "Outros", true, forceRefresh).then((videos) => ({
        key: "outros",
        title: "Outros",
        videos: shuffleArray(videos),
      }));

      const liveQuery = contentTopic ? `${contentTopic} ao vivo brasil` : "ao vivo brasil";
      const liveTask = cachedSearchVideos(liveQuery, "pt", "Ao vivo", true, forceRefresh).then((videos) => ({
        key: "live",
        title: "Ao vivo",
        videos: shuffleArray(videos.filter((v) => v.isLive === true)),
      }));

      const [fromChannelsSec, signalSecs, catSecs, outrosSec, liveSec] = await Promise.all([
        fromChannelsTask,
        Promise.all(extraSignalTasks),
        Promise.all(categoryTasks),
        outrosTask,
        liveTask,
      ]);

      const usedIds = new Set<string>();

      // Build unified "Para você" mixing all personalized signals + light variety
      const forYouPool: VideoItem[] = [];
      for (const sec of signalSecs) {
        const fresh = sec.videos.filter((v) => !watchedIds.has(v.id));
        forYouPool.push(...(fresh.length > 0 ? fresh : sec.videos).slice(0, 4));
      }
      {
        const freshCh = fromChannelsSec.videos.filter((v) => !watchedIds.has(v.id));
        forYouPool.push(...(freshCh.length > 0 ? freshCh : fromChannelsSec.videos).slice(0, 4));
      }
      for (const cat of shuffleArray(catSecs).slice(0, 3)) {
        const freshCat = cat.videos.filter((v) => !watchedIds.has(v.id));
        forYouPool.push(...(freshCat.length > 0 ? freshCat : cat.videos).slice(0, 2));
      }

      const forYou = dedupeAcross(shuffleArray(forYouPool), usedIds, 14);
      const fromChannels = dedupeAcross(fromChannelsSec.videos, usedIds, 14);

      const sections: { key: string; title: string; videos: VideoItem[] }[] = [];
      if (forYou.length > 0) {
        sections.push({ key: "forYou", title: "Para você", videos: forYou });
      }
      if (fromChannels.length > 0) {
        sections.push({ key: "fromChannels", title: "Dos seus canais", videos: fromChannels });
      }

      // Personalized extra shelves (contentTopic / searches / recurring history)
      for (const sec of signalSecs) {
        const videos = dedupeAcross(sec.videos, usedIds, 12);
        if (videos.length > 0) {
          sections.push({ key: sec.key, title: sec.title, videos });
        }
      }

      // Varied categories shuffled subtly so feed feels alive
      for (const cat of shuffleArray(catSecs)) {
        const videos = dedupeAcross(cat.videos, usedIds, 12);
        if (videos.length > 0) {
          sections.push({ key: cat.key, title: cat.title, videos });
        }
      }

      const outros = dedupeAcross(outrosSec.videos, usedIds, 12);
      const liveVideos = dedupeVideos(liveSec.videos).slice(0, 14);
      if (liveVideos.length > 0) {
        sections.push({ key: "live", title: "Ao vivo", videos: liveVideos });
      }
      res.json({ sections, outros });
    } catch (err) {
      console.error("Error in /api/recommendations:", err);
      res.json({ sections: [], outros: [] });
    }
  });

  // Continuous loading endpoint for the "Outros" section
  app.post("/api/recommendations-more", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const body = req.body || {};
      const page = Math.max(0, Number(body.page || 0));
      const contentTopic = String(body.contentTopic || "").trim().slice(0, 80);
      const excludeIds = new Set<string>(
        Array.isArray(body.excludeIds) ? body.excludeIds.map((id: any) => String(id || "")) : []
      );
      const recentSearches: string[] = Array.isArray(body.recentSearches)
        ? body.recentSearches.map((s: any) => String(s || "").trim()).filter((s: string) => s.length >= 2 && !isBlocked(s))
        : [];

      const extraQueries = [
        "tecnologia ciencia inovacao brasil",
        "historia misterios documentario brasil",
        "filosofia reflexao desenvolvimento pessoal brasil",
        "musica acustica instrumental relaxante",
        "cultura cinema series analise brasil",
        "biografias casos reais podcast brasil",
        "culinaria viagens aventuras brasil",
        "artes criatividade design brasil",
        "astronomia universo curiosidades brasil",
        "games entretenimento reviews brasil",
        "financas produtividade habitos brasil",
        "terror relatos historias brasil",
      ];
      if (contentTopic) extraQueries.unshift(`${contentTopic} brasil`);
      if (recentSearches[0]) extraQueries.unshift(`${recentSearches[0]} relacionado`);

      const startIdx = (page * 2) % extraQueries.length;
      const chosen = [
        extraQueries[startIdx],
        extraQueries[(startIdx + 1) % extraQueries.length],
      ];

      const lists = await Promise.all(
        chosen.map((q) => cachedSearchVideos(q, "pt", "Outros", true, false))
      );
      const pool = shuffleArray(dedupeVideos(lists.flat()));
      const videos = pool.filter((v) => !excludeIds.has(v.id)).slice(0, 10);
      res.json({ videos });
    } catch (err) {
      console.error("Error in /api/recommendations-more:", err);
      res.json({ videos: [] });
    }
  });

  // Legacy localized home sections endpoint kept compatible
  app.get("/api/home-sections", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const topic = String(req.query.topic || "").trim();
      const key = norm(topic);
      const cached = poolCache.get(key);
      let sections = cached?.sections;

      if (!sections || sections.every((s) => s.videos.length === 0)) {
        sections = await fetchPoolForTopic(topic);
      } else if (Date.now() - cached.ts > TTL_MS || req.query.refresh === "1") {
        fetchPoolForTopic(topic).catch(() => {});
      }

      res.json({
        sections: sections.map((sec) => ({
          key: sec.key,
          title: sec.title,
          videos: shuffleArray(sec.videos).slice(0, 12),
        })),
      });
    } catch {
      res.json({ sections: [] });
    }
  });

  // Localized paginated & filtered search endpoint
  app.get("/api/search", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const q = String(req.query.q || "").trim();
      const continuation = String(req.query.continuation || "").trim();
      const rawType = String(req.query.type || "video").trim();
      const type: SearchItemType =
        rawType === "playlist" || rawType === "channel" ? rawType : "video";
      const rawYear = String(req.query.year || "").trim();
      const year = /^\d{4}$/.test(rawYear) ? rawYear : "";
      const rawSort = String(req.query.sort || "relevance").trim();
      const sort: SearchSortType =
        rawSort === "newest" || rawSort === "oldest" ? rawSort : "relevance";
      const excludeParam = String(req.query.excludeIds || "").trim();
      const excludeIds = new Set(
        excludeParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 400)
      );

      if ((!q && !continuation) || (q && isBlocked(q))) {
        return res.json({ videos: [], hasMore: false, nextToken: null });
      }

      const searchInEnglish = isEnglishQuery(q);
      const lang: "pt" | "en" = searchInEnglish ? "en" : "pt";

      const pageRes = await fetchYouTubeSearchPage({
        query: q,
        lang,
        type,
        year,
        sort,
        continuation: continuation || undefined,
        timeoutMs: 8500,
      });

      if (pageRes.failed && pageRes.items.length === 0) {
        if (!continuation && type === "video" && !year && sort === "relevance") {
          // Last-resort yt-search fallback for initial plain search
          const raw = await searchYouTubeLocalized(q, lang, 7500);
          const fallbackItems = mapVideos(raw, "Pesquisa", !searchInEnglish, "").map((v) => ({
            ...v,
            publishedAgo: v.ago || "",
            itemType: "video" as const,
          }));
          return res.json({
            videos: fallbackItems.filter((v) => !excludeIds.has(v.id)),
            hasMore: false,
            nextToken: null,
          });
        }
        return res.status(502).json({
          error: "Falha na busca",
          videos: [],
          hasMore: Boolean(continuation),
          nextToken: continuation || null,
        });
      }

      let items = dedupeVideos(pageRes.items).filter((v) => !excludeIds.has(v.id));

      if (type === "video") {
        if (sort === "newest") {
          items = [...items].sort((a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago));
        } else if (sort === "oldest") {
          items = [...items].sort((a, b) => parseAgoRank(b.ago) - parseAgoRank(a.ago));
        } else if (!searchInEnglish && !continuation) {
          // Keep strong PT relevance without reordering heavily on subsequent pages
          const scored = items.map((v) => ({ v, score: scorePortuguese(v.title, v.artist) }));
          const pt = scored.filter((x) => x.score >= 1).sort((a, b) => b.score - a.score);
          const rest = scored.filter((x) => x.score < 1);
          items = [...pt, ...rest].map((x) => x.v);
        }
      }

      res.json({
        videos: items,
        hasMore: Boolean(pageRes.nextToken),
        nextToken: pageRes.nextToken,
      });
    } catch (err) {
      console.error("Error in /api/search:", err);
      res.status(500).json({ error: "Falha na busca", videos: [], hasMore: false, nextToken: null });
    }
  });

  // Real YouTube playlist tracks endpoint for playlist search results
  app.get("/api/playlist", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const listId = String(req.query.list || "").trim();
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(listId)) {
        return res.status(400).json({ videos: [] });
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const ytRes = await fetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "Accept-Language": "pt-BR,pt;q=0.9",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          },
          body: JSON.stringify({
            context: {
              client: { clientName: "WEB", clientVersion: "2.20250101.00.00", hl: "pt-BR", gl: "BR" },
            },
            browseId: listId.startsWith("VL") ? listId : `VL${listId}`,
          }),
        });
        if (!ytRes.ok) return res.json({ videos: [] });
        const data = await ytRes.json();
        const videos: VideoItem[] = [];
        const seen = new Set<string>();
        const walk = (node: any, depth: number) => {
          if (!node || typeof node !== "object" || depth > 18 || videos.length >= 40) return;
          if (Array.isArray(node)) {
            for (const el of node) walk(el, depth + 1);
            return;
          }
          const vr = node.playlistVideoRenderer;
          if (vr?.videoId && !seen.has(vr.videoId)) {
            const title = getRunsText(vr.title).trim();
            const author = getRunsText(vr.shortBylineText).trim() || "Canal";
            const lengthStr = getRunsText(vr.lengthText).trim();
            if (title && !isBlocked(`${title} ${author}`)) {
              seen.add(vr.videoId);
              videos.push({
                id: vr.videoId,
                title,
                artist: author,
                duration: parseDurationToSeconds(lengthStr),
                durationFormatted: lengthStr || "04:00",
                thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
                highResThumbnail: `https://i.ytimg.com/vi/${vr.videoId}/maxresdefault.jpg`,
                category: "Playlist",
                tags: ["YouTube", author],
                playsCount: 0,
                ago: "",
                publishedAgo: "",
                itemType: "video",
              });
            }
            return;
          }
          for (const k of Object.keys(node)) walk(node[k], depth + 1);
        };
        walk(data, 0);
        return res.json({ videos });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return res.json({ videos: [] });
    }
  });

  // Legacy /api/home route kept compatible
  app.get("/api/home", async (req, res) => {
    try {
      const category = (req.query.category as string || "Trending").trim();
      const seed = parseInt(req.query.seed as string || "0", 10);
      const queryMap: Record<string, string[]> = {
        Trending: ["musicas em alta brasil 2026", "top hits brasil", "pop internacional 2026", "top brasil 50"],
        "Pop & Synth": ["synthwave 80s hits", "pop internacional 2026", "electropop hits"],
        Relaxamento: ["musica para relaxar e dormir", "lofi hip hop radio", "ambient sleep music"],
        "Histórias & Pods": ["historias para dormir podcast", "podcast cortes", "audiolivro resumo"],
        Sertanejo: ["sertanejo 2026 as mais tocadas", "sertanejo universitario ao vivo"],
        Funk: ["funk 2026 mais tocados", "funk mtg tiktok"],
      };
      const queries = queryMap[category] || [category + " musicas"];
      const selectedQuery = queries[seed % queries.length];
      const raw = await searchYouTubeLocalized(selectedQuery, "pt", 7000);
      const videos = shuffleArray(mapVideos(raw, category, true, "")).slice(0, 20);
      res.json({ videos });
    } catch (err) {
      console.error("Error in /api/home:", err);
      res.status(500).json({ error: "Failed to fetch recommendations", videos: [] });
    }
  });

  // Legacy /api/home-overview route backed by localized pool
  app.get("/api/home-overview", async (req, res) => {
    try {
      const topic = String(req.query.topic || "").trim();
      const sections = await fetchPoolForTopic(topic);
      const sectionData: Record<string, VideoItem[]> = {};
      for (const s of sections) {
        sectionData[s.key] = shuffleArray(s.videos).slice(0, 12);
      }
      res.json({
        paraVoce: shuffleArray(sections[0]?.videos || []).slice(0, 12),
        sections: sectionData,
      });
    } catch (error) {
      console.error("Erro nas recomendações /api/home-overview:", error);
      res.status(500).json({ error: "Falha ao carregar recomendações" });
    }
  });

  // Single video details endpoint
  app.get("/api/video/:id", async (req, res) => {
    try {
      const videoId = String(req.params.id || "").trim();
      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return res.status(400).json({ error: "Invalid video ID" });
      }
      const r = await ytSearch(videoId);
      const video = r.videos?.[0];
      if (video) {
        return res.json({
          id: video.videoId,
          title: video.title,
          artist: video.author?.name || "YouTube Channel",
          duration: video.seconds || 210,
          durationFormatted: video.timestamp || "03:30",
          thumbnail: video.thumbnail || `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`,
          highResThumbnail: `https://i.ytimg.com/vi/${video.videoId}/maxresdefault.jpg`,
          category: "YouTube Video",
          tags: ["YouTube", "Direto"],
          playsCount: video.views || 100000,
        });
      }
      res.status(404).json({ error: "Video not found" });
    } catch (err) {
      console.error("Error in /api/video:", err);
      res.status(500).json({ error: "Failed to fetch video details" });
    }
  });

  // Latest video from user's most-watched channel (supports ?channel= and ?name= + ?topic=)
  app.get("/api/channel-latest", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const channel = String(req.query.channel || req.query.name || "").trim();
      const topic = String(req.query.topic || "").trim();
      if (!channel || isBlocked(channel)) return res.json({ video: null });

      const cacheKey = `${norm(channel)}::${norm(topic)}`;
      const cached = channelCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < TTL_MS) return res.json({ video: cached.video });

      const raw = await searchYouTubeLocalized(topic ? `${channel} ${topic}` : channel, "pt", 7000);
      const candidates = raw.filter((v) => v.videoId && !isBlocked(`${v.title} ${v.author}`));
      const exact = candidates.filter((v) => norm(v.author).includes(norm(channel)));
      const source = exact.length > 0 ? exact : candidates;
      source.sort((a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago));

      const best = source[0];
      const video: VideoItem | null = best
        ? {
            id: best.videoId,
            title: best.title,
            artist: best.author,
            duration: best.duration,
            durationFormatted: best.durationFormatted,
            thumbnail: best.thumbnail,
            highResThumbnail: `https://i.ytimg.com/vi/${best.videoId}/maxresdefault.jpg`,
            category: "Recente",
            tags: [best.author, "Recente"],
            playsCount: best.views || 50000,
            ago: best.ago,
            publishedAgo: best.ago || "Recente",
          }
        : null;

      channelCache.set(cacheKey, { video, ts: Date.now() });
      return res.json({ video });
    } catch (err) {
      console.error("Error in /api/channel-latest:", err);
      return res.json({ video: null });
    }
  });

  // Channel details & videos endpoint (recent to oldest)
  app.get("/api/channel", async (req, res) => {
    try {
      const channelName = (req.query.name as string || "").trim();
      if (!channelName) {
        return res.json({ channel: null, videos: [] });
      }

      const raw = await searchYouTubeLocalized(channelName + " canal", "pt", 7000);
      const sortedVideos = [...raw]
        .filter((v) => !isBlocked(`${v.title} ${v.author}`))
        .sort((a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago));

      const videos: VideoItem[] = sortedVideos.map((v) => ({
        id: v.videoId,
        title: v.title,
        artist: v.author || channelName,
        duration: v.duration || 210,
        durationFormatted: v.durationFormatted || "03:30",
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        category: "Canal",
        tags: [channelName],
        playsCount: v.views || 100000,
        ago: v.ago || "Recente",
        publishedAgo: v.ago || "Recente",
      }));

      const firstVideo = sortedVideos[0];
      const channelData = {
        id: channelName,
        name: firstVideo?.author || channelName,
        avatar: firstVideo ? `https://i.ytimg.com/vi/${firstVideo.videoId}/hqdefault.jpg` : "",
        subscribers: "Canal • YouTube",
      };

      res.json({ channel: channelData, videos });
    } catch (err) {
      console.error("Error in /api/channel:", err);
      res.status(500).json({ error: "Failed to fetch channel", videos: [] });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    fetchPoolForTopic("").catch(() => {});
  });
}

startServer();
