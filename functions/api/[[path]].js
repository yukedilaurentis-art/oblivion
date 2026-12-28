// Cloudflare Pages Function: substitui as rotas /api/* do server.ts (Express)
// no Cloudflare Pages, onde o servidor Node nao roda.
// Mesmos caminhos e formatos JSON que o frontend ja espera.
// Sem dependencias: so fetch para a API interna do YouTube (InnerTube),
// com fallback de parsing do ytInitialData da pagina de resultados.
// O server.ts continua existindo para Render/dev local.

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
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const TTL_MS = 10 * 60 * 1000;

function norm(s) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function isBlocked(text) {
  const n = norm(text);
  return BLOCKED_TERMS.some((b) => n.includes(b));
}

function scorePortuguese(title, author) {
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

function isEnglishQuery(query) {
  const n = norm(query);
  if (PT_ACCENT_REGEX.test(query)) return false;
  let ptHits = 0;
  let enHits = 0;
  for (const w of PT_WORDS) if (n.includes(w)) ptHits++;
  for (const w of EN_ONLY_WORDS) if (n.includes(w.trim())) enHits++;
  return ptHits === 0 && enHits >= 1;
}

function matchesTopic(text, topic) {
  const cleanTopic = norm(topic).trim();
  if (!cleanTopic) return true;
  const n = norm(text);
  const tokens = cleanTopic.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return n.includes(cleanTopic);
  return tokens.some((t) => n.includes(t));
}

function parseDurationToSeconds(label) {
  if (!label) return 240;
  const parts = label.split(":").map((p) => parseInt(p, 10));
  if (parts.some((n) => isNaN(n))) return 240;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 240;
}

function formatSeconds(total) {
  const s = Math.max(0, Math.floor(total || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function parseAgoRank(ago) {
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

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dedupeVideos(videos) {
  const seen = new Set();
  const out = [];
  for (const v of videos) {
    if (!v.id || seen.has(v.id)) continue;
    seen.add(v.id);
    out.push(v);
  }
  return out;
}

function getRunsText(node) {
  if (!node) return "";
  if (typeof node.simpleText === "string") return node.simpleText;
  if (Array.isArray(node.runs)) return node.runs.map((r) => r?.text || "").join("");
  return "";
}

function buildYouTubeSp(type, sort, thisYearOnly) {
  const sub = [];
  if (thisYearOnly && type === "video") sub.push(0x08, 0x05);
  sub.push(0x10, type === "channel" ? 0x02 : type === "playlist" ? 0x03 : 0x01);
  const bytes = [];
  if (sort === "newest" && type === "video") bytes.push(0x08, 0x02);
  bytes.push(0x12, sub.length, ...sub);
  return btoa(String.fromCharCode(...bytes));
}

function estimatePublishedYear(ago) {
  const n = norm(ago || "");
  if (!n) return null;
  const nowYear = new Date().getFullYear();
  if (
    n.includes("min") || n.includes("seg") || n.includes("sec") ||
    n.includes("hour") || n.includes("hora") || n.includes("day") ||
    n.includes("dia") || n.includes("week") || n.includes("semana") ||
    n.includes("agora") || n.includes("just now") || n.includes("hoje") ||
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
  if (n.includes("year") || n.includes("ano")) return nowYear - val;
  return null;
}

function normalizeThumb(url, fallbackId) {
  if (url && typeof url === "string") {
    return url.startsWith("//") ? `https:${url}` : url;
  }
  return fallbackId ? `https://i.ytimg.com/vi/${fallbackId}/hqdefault.jpg` : "";
}

// ---------- extracao dos itens da resposta InnerTube ----------

function makePusher(targetType, items, seen) {
  const pushVideo = (vr) => {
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
      vr.badges.some((b) => {
        const m = b?.metadataBadgeRenderer;
        const label = String(m?.label || "").toLowerCase();
        return m?.style === "BADGE_STYLE_TYPE_LIVE_NOW" || label === "ao vivo" || label === "live";
      });
    const hasLiveOverlay =
      Array.isArray(vr.thumbnailOverlays) &&
      vr.thumbnailOverlays.some((o) => o?.thumbnailOverlayTimeStatusRenderer?.style === "LIVE");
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

  const pushPlaylist = (pr) => {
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
    const thumbs = pr.thumbnails?.[0]?.thumbnails || pr.thumbnail?.thumbnails || [];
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

  const pushChannel = (cr) => {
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

  const pushLockupPlaylist = (lvm) => {
    const pid = lvm.contentId;
    const meta = lvm.metadata?.lockupMetadataViewModel;
    const title = meta?.title?.content || "";
    if (!pid || !title || seen.has(`pl:${pid}`) || isBlocked(title)) return;
    const metaRows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const author = metaRows?.[0]?.metadataParts?.[0]?.text?.content || "Canal do YouTube";
    const thumbs =
      lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources || [];
    const thumb = normalizeThumb(thumbs?.[thumbs.length - 1]?.url);
    const videoCount =
      lvm.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays?.[0]
        ?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text || "";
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
  };

  return (node) => {
    if (!node || typeof node !== "object") return;
    if (node.videoRenderer && targetType === "video") pushVideo(node.videoRenderer);
    else if (node.playlistRenderer && targetType === "playlist") pushPlaylist(node.playlistRenderer);
    else if (node.channelRenderer && targetType === "channel") pushChannel(node.channelRenderer);
    else if (node.lockupViewModel && targetType === "playlist") pushLockupPlaylist(node.lockupViewModel);
  };
}

// Caminho rapido: navega direto nas secoes conhecidas da busca (sem varrer o
// JSON inteiro, que e grande e gastaria CPU do Worker). Se nao achar nada,
// cai para a varredura completa igual a do server.ts.
function extractSearchItems(data, targetType) {
  const items = [];
  const seen = new Set();
  const push = makePusher(targetType, items, seen);

  const sectionLists = [];
  const primary =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
  if (Array.isArray(primary)) sectionLists.push(primary);
  for (const key of ["onResponseReceivedCommands", "onResponseReceivedEndpoints"]) {
    for (const cmd of data?.[key] || []) {
      const cont = cmd?.appendContinuationItemsAction?.continuationItems;
      if (Array.isArray(cont)) sectionLists.push(cont);
    }
  }

  for (const sections of sectionLists) {
    for (const sec of sections) {
      const contents =
        sec?.itemSectionRenderer?.contents ||
        sec?.shelfRenderer?.content?.verticalListRenderer?.items ||
        sec?.shelfRenderer?.content?.horizontalListRenderer?.items ||
        [];
      for (const item of contents) push(item);
    }
  }

  if (items.length === 0) {
    const walk = (node, depth) => {
      if (!node || typeof node !== "object" || depth > 14) return;
      if (Array.isArray(node)) {
        for (const el of node) walk(el, depth + 1);
        return;
      }
      if (node.videoRenderer || node.playlistRenderer || node.channelRenderer || node.lockupViewModel) {
        push(node);
        return;
      }
      for (const k of Object.keys(node)) walk(node[k], depth + 1);
    };
    walk(data, 0);
  }

  return items;
}

function extractContinuationToken(data) {
  const lists = [];
  const primary =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
  if (Array.isArray(primary)) lists.push(primary);
  for (const key of ["onResponseReceivedCommands", "onResponseReceivedEndpoints"]) {
    for (const cmd of data?.[key] || []) {
      const cont = cmd?.appendContinuationItemsAction?.continuationItems;
      if (Array.isArray(cont)) lists.push(cont);
    }
  }
  for (const sections of lists) {
    for (const sec of sections) {
      const t = sec?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if (typeof t === "string" && t.length > 10) return t;
    }
  }
  // fallback: varredura limitada
  let token = null;
  const walk = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 12 || token) return;
    if (Array.isArray(node)) {
      for (const el of node) {
        if (token) break;
        walk(el, depth + 1);
      }
      return;
    }
    const t = node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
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

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYouTubeSearchPage({ query, lang, type, year, sort, continuation, timeoutMs = 8500 }) {
  const hl = lang === "pt" ? "pt-BR" : "en";
  const gl = lang === "pt" ? "BR" : "US";
  const acceptLang = lang === "pt" ? "pt-BR,pt;q=0.9" : "en-US,en;q=0.9";
  const currentYear = new Date().getFullYear();
  const parsedYear = year && /^\d{4}$/.test(year) ? parseInt(year, 10) : null;

  let effectiveQuery = query;
  if (parsedYear && type === "video" && !continuation) {
    effectiveQuery =
      parsedYear === currentYear
        ? `${query} after:${parsedYear}-01-01`
        : `${query} after:${parsedYear}-01-01 before:${parsedYear}-12-31`;
  } else if (parsedYear && type !== "video" && !continuation) {
    effectiveQuery = `${query} ${parsedYear}`;
  }

  const sp = buildYouTubeSp(type, sort, parsedYear === currentYear);
  const filterYear = (rawItems) =>
    parsedYear && type === "video"
      ? rawItems.filter((item) => {
          const est = estimatePublishedYear(item.ago);
          return est === null || Math.abs(est - parsedYear) <= (parsedYear === currentYear ? 0 : 1);
        })
      : rawItems;

  const postBody = {
    context: { client: { clientName: "WEB", clientVersion: "2.20250101.00.00", hl, gl } },
  };
  if (continuation) postBody.continuation = continuation;
  else {
    postBody.query = effectiveQuery;
    postBody.params = sp;
  }

  try {
    const res = await fetchWithTimeout(
      "https://www.youtube.com/youtubei/v1/search?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": acceptLang,
          "User-Agent": UA,
        },
        body: JSON.stringify(postBody),
      },
      timeoutMs
    );
    if (res.ok) {
      const data = await res.json();
      return {
        items: filterYear(extractSearchItems(data, type)),
        nextToken: extractContinuationToken(data),
      };
    }
  } catch {
    if (continuation) return { items: [], nextToken: continuation, failed: true };
  }

  if (continuation) return { items: [], nextToken: continuation, failed: true };

  // Fallback: pagina de resultados HTML (ytInitialData), igual ao server.ts
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(effectiveQuery)}&sp=${encodeURIComponent(sp)}&hl=${hl}&gl=${gl}&persist_hl=1&persist_gl=1`;
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          "Accept-Language": acceptLang,
          "User-Agent": UA,
          Cookie: "CONSENT=YES+cb.20240101-00-p0.en+FX+100; SOCS=CAI",
        },
      },
      timeoutMs
    );
    if (!res.ok) return { items: [], nextToken: null, failed: true };
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!match) return { items: [], nextToken: null, failed: true };
    const data = JSON.parse(match[1]);
    return {
      items: filterYear(extractSearchItems(data, type)),
      nextToken: extractContinuationToken(data),
    };
  } catch {
    return { items: [], nextToken: null, failed: true };
  }
}

// ---------- busca simples com cache (home/recomendacoes) ----------

const queryCache = new Map();
const poolCache = new Map();
const channelCache = new Map();

function rankVideos(items, category, preferPt, topic) {
  const filtered = items.filter((v) => {
    if (!v.id || !v.title) return false;
    if (topic && !matchesTopic(`${v.title} ${v.artist}`, topic)) return false;
    return true;
  });
  const withCat = filtered.map((v) => ({ ...v, category }));
  if (!preferPt) return dedupeVideos(withCat);
  const scored = withCat.map((v) => ({ video: v, score: scorePortuguese(v.title, v.artist) }));
  const pt = scored.filter((i) => i.score >= 1).sort((a, b) => b.score - a.score);
  const neutral = scored.filter((i) => i.score === 0);
  const others = scored.filter((i) => i.score < 0).sort((a, b) => b.score - a.score);
  const combined =
    pt.length >= 6
      ? pt
      : pt.length + neutral.length >= 6
        ? [...pt, ...neutral]
        : [...pt, ...neutral, ...others];
  return dedupeVideos(combined.map(({ video }) => video));
}

async function cachedSearchVideos(query, lang, category, preferPt, forceRefresh = false) {
  const cleanQ = (query || "").trim();
  if (!cleanQ || isBlocked(cleanQ)) return [];
  const cacheKey = `${lang}:${norm(cleanQ)}`;
  const cached = queryCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < TTL_MS && cached.videos.length > 0) {
    return rankVideos(cached.videos, category, preferPt, "");
  }

  // Cache de borda da Cloudflare (compartilhado entre requisicoes)
  const edgeKey = `https://oblivion-cache.internal/search/${encodeURIComponent(cacheKey)}`;
  if (!forceRefresh && typeof caches !== "undefined" && caches.default) {
    try {
      const hit = await caches.default.match(edgeKey);
      if (hit) {
        const videos = await hit.json();
        if (Array.isArray(videos) && videos.length > 0) {
          queryCache.set(cacheKey, { videos, ts: Date.now() });
          return rankVideos(videos, category, preferPt, "");
        }
      }
    } catch {}
  }

  const page = await fetchYouTubeSearchPage({
    query: cleanQ,
    lang,
    type: "video",
    sort: "relevance",
    timeoutMs: 7000,
  });
  const videos = dedupeVideos(page.items).slice(0, 20);
  if (videos.length > 0) {
    queryCache.set(cacheKey, { videos, ts: Date.now() });
    if (typeof caches !== "undefined" && caches.default) {
      try {
        await caches.default.put(
          edgeKey,
          new Response(JSON.stringify(videos), {
            headers: { "Content-Type": "application/json", "Cache-Control": "max-age=600" },
          })
        );
      } catch {}
    }
  }
  return rankVideos(videos, category, preferPt, "");
}

function buildTopicSections(topic) {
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

async function fetchPoolForTopic(topic) {
  const defs = buildTopicSections(topic);
  const results = await Promise.all(
    defs.map(async (sec) => {
      const preferPt = sec.key !== "trilha";
      const base = await cachedSearchVideos(sec.query, preferPt ? "pt" : "en", sec.title, preferPt);
      let videos = rankVideos(base, sec.title, preferPt, topic).slice(0, 24);
      if (videos.length < 4) {
        videos = dedupeVideos([...videos, ...rankVideos(base, sec.title, preferPt, "")]).slice(0, 24);
      }
      return { key: sec.key, title: sec.title, videos };
    })
  );
  if (results.some((s) => s.videos.length > 0)) {
    poolCache.set(norm(topic), { sections: results, ts: Date.now() });
  }
  return results;
}

const STOP_WORDS = new Set([
  "para", "como", "mais", "melhor", "melhores", "tudo", "todos", "todas", "isso", "essa",
  "esse", "aqui", "agora", "sobre", "entre", "depois", "antes", "muito", "muitos", "pouco",
  "parte", "episodio", "video", "videos", "canal", "oficial", "live", "cortes", "shorts",
  "with", "from", "that", "this", "what", "when", "where", "your", "have", "will", "just",
  "best", "official", "music", "audio", "full", "part", "novo", "nova", "novos", "novas",
  "brasil", "ptbr", "portugues", "2024", "2025", "2026", "free", "hd", "4k", "ft", "feat",
]);

function extractInterestKeywords(history, favorites) {
  const counts = new Map();
  const feed = (items, weight) => {
    for (const item of items) {
      const words = norm(item?.title || "")
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
      for (const w of words) counts.set(w, (counts.get(w) || 0) + weight);
    }
  };
  feed(favorites, 2);
  feed(history, 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);
}

function dedupeAcross(candidates, usedIds, limit) {
  const out = [];
  for (const v of candidates) {
    if (!v?.id || usedIds.has(v.id)) continue;
    usedIds.add(v.id);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

// ---------- rotas ----------

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

async function handleRecommendations(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const contentTopic = String(body.contentTopic || "").trim().slice(0, 80);
    const recentSearches = Array.isArray(body.recentSearches)
      ? body.recentSearches.map((s) => String(s || "").trim()).filter((s) => s.length >= 2 && !isBlocked(s)).slice(0, 6)
      : [];
    const followedChannels = Array.isArray(body.followedChannels)
      ? body.followedChannels.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 8)
      : [];
    const history = Array.isArray(body.history) ? body.history.slice(0, 25) : [];
    const favorites = Array.isArray(body.favorites) ? body.favorites.slice(0, 25) : [];
    const channelCounts =
      body.channelCounts && typeof body.channelCounts === "object" ? body.channelCounts : {};
    const forceRefresh = Boolean(body.refresh);

    const channelWeight = new Map();
    for (const ch of followedChannels) channelWeight.set(ch, (channelWeight.get(ch) || 0) + 10);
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

    const pickedChannels = shuffleArray(topChannels.slice(0, 4)).slice(0, 2);
    const fromChannelsTask = (async () => {
      const directLists =
        pickedChannels.length > 0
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
      const merged = [];
      const maxLen = Math.max(directVideos.length, discoveredSimilar.length);
      for (let i = 0; i < maxLen; i++) {
        if (i < directVideos.length) merged.push(directVideos[i]);
        if (i < discoveredSimilar.length) merged.push(discoveredSimilar[i]);
      }
      merged.push(...remainingSimilar);
      return { key: "fromChannels", title: "Dos seus canais", videos: dedupeVideos(merged) };
    })();

    const extraSignalTasks = [];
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
        cachedSearchVideos(`${pickedKeywords.join(" ")} brasil`, "pt", "Do seu interesse", true, forceRefresh).then(
          (videos) => ({ key: "fromHistory", title: "Do seu interesse", videos: shuffleArray(videos) })
        )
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

    // No Worker, cada busca e uma sub-requisicao e a resposta do YouTube e
    // grande: 3 categorias variadas por vez (sorteadas) em vez das 5 do
    // server.ts, para nao estourar o limite de CPU do plano gratis.
    const variedCategories = shuffleArray([
      { key: "sonoRelax", title: "Sono e relaxamento", query: "sono relaxamento chuva lofi dormir brasil" },
      { key: "psicologia", title: "Psicologia", query: "psicologia comportamento humano mente brasil" },
      { key: "curiosidades", title: "Curiosidades", query: "curiosidades fatos interessantes ciencia brasil" },
      { key: "cortesLives", title: "Cortes de lives", query: "cortes de lives podcast brasil" },
      { key: "humor", title: "Humor", query: "humor comedia stand up brasil" },
    ]).slice(0, 3);
    const categoryTasks = variedCategories.map((cat) =>
      cachedSearchVideos(cat.query, "pt", cat.title, true, forceRefresh).then((videos) => ({
        key: cat.key,
        title: cat.title,
        videos: shuffleArray(videos),
      }))
    );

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

    const usedIds = new Set();
    const forYouPool = [];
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

    const sections = [];
    if (forYou.length > 0) sections.push({ key: "forYou", title: "Para você", videos: forYou });
    if (fromChannels.length > 0) {
      sections.push({ key: "fromChannels", title: "Dos seus canais", videos: fromChannels });
    }
    for (const sec of signalSecs) {
      const videos = dedupeAcross(sec.videos, usedIds, 12);
      if (videos.length > 0) sections.push({ key: sec.key, title: sec.title, videos });
    }
    for (const cat of shuffleArray(catSecs)) {
      const videos = dedupeAcross(cat.videos, usedIds, 12);
      if (videos.length > 0) sections.push({ key: cat.key, title: cat.title, videos });
    }
    const outros = dedupeAcross(outrosSec.videos, usedIds, 12);
    const liveVideos = dedupeVideos(liveSec.videos).slice(0, 14);
    if (liveVideos.length > 0) sections.push({ key: "live", title: "Ao vivo", videos: liveVideos });

    return json({ sections, outros });
  } catch {
    return json({ sections: [], outros: [] });
  }
}

async function handleRecommendationsMore(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const page = Math.max(0, Number(body.page || 0));
    const contentTopic = String(body.contentTopic || "").trim().slice(0, 80);
    const excludeIds = new Set(
      Array.isArray(body.excludeIds) ? body.excludeIds.map((id) => String(id || "")) : []
    );
    const recentSearches = Array.isArray(body.recentSearches)
      ? body.recentSearches.map((s) => String(s || "").trim()).filter((s) => s.length >= 2 && !isBlocked(s))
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
    const chosen = [extraQueries[startIdx], extraQueries[(startIdx + 1) % extraQueries.length]];
    const lists = await Promise.all(
      chosen.map((q) => cachedSearchVideos(q, "pt", "Outros", true, false))
    );
    const pool = shuffleArray(dedupeVideos(lists.flat()));
    const videos = pool.filter((v) => !excludeIds.has(v.id)).slice(0, 10);
    return json({ videos });
  } catch {
    return json({ videos: [] });
  }
}

async function handleHomeSections(url) {
  try {
    const topic = (url.searchParams.get("topic") || "").trim();
    const key = norm(topic);
    const cached = poolCache.get(key);
    let sections = cached?.sections;
    if (!sections || sections.every((s) => s.videos.length === 0) || Date.now() - cached.ts > TTL_MS || url.searchParams.get("refresh") === "1") {
      sections = await fetchPoolForTopic(topic);
    }
    return json({
      sections: sections.map((sec) => ({
        key: sec.key,
        title: sec.title,
        videos: shuffleArray(sec.videos).slice(0, 12),
      })),
    });
  } catch {
    return json({ sections: [] });
  }
}

async function handleSearch(url) {
  try {
    const q = (url.searchParams.get("q") || "").trim();
    const continuation = (url.searchParams.get("continuation") || "").trim();
    const rawType = (url.searchParams.get("type") || "video").trim();
    const type = rawType === "playlist" || rawType === "channel" ? rawType : "video";
    const rawYear = (url.searchParams.get("year") || "").trim();
    const year = /^\d{4}$/.test(rawYear) ? rawYear : "";
    const rawSort = (url.searchParams.get("sort") || "relevance").trim();
    const sort = rawSort === "newest" || rawSort === "oldest" ? rawSort : "relevance";
    const excludeIds = new Set(
      (url.searchParams.get("excludeIds") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 400)
    );

    if ((!q && !continuation) || (q && isBlocked(q))) {
      return json({ videos: [], hasMore: false, nextToken: null });
    }

    const searchInEnglish = isEnglishQuery(q);
    const lang = searchInEnglish ? "en" : "pt";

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
      return json(
        {
          error: "Falha na busca",
          videos: [],
          hasMore: Boolean(continuation),
          nextToken: continuation || null,
        },
        502
      );
    }

    let items = dedupeVideos(pageRes.items).filter((v) => !excludeIds.has(v.id));
    if (type === "video") {
      if (sort === "newest") {
        items = [...items].sort((a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago));
      } else if (sort === "oldest") {
        items = [...items].sort((a, b) => parseAgoRank(b.ago) - parseAgoRank(a.ago));
      } else if (!searchInEnglish && !continuation) {
        const scored = items.map((v) => ({ v, score: scorePortuguese(v.title, v.artist) }));
        const pt = scored.filter((x) => x.score >= 1).sort((a, b) => b.score - a.score);
        const rest = scored.filter((x) => x.score < 1);
        items = [...pt, ...rest].map((x) => x.v);
      }
    }

    return json({
      videos: items,
      hasMore: Boolean(pageRes.nextToken),
      nextToken: pageRes.nextToken,
    });
  } catch {
    return json({ error: "Falha na busca", videos: [], hasMore: false, nextToken: null }, 500);
  }
}

async function handlePlaylist(url) {
  try {
    const listId = (url.searchParams.get("list") || "").trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(listId)) return json({ videos: [] }, 400);
    const ytRes = await fetchWithTimeout(
      "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": "pt-BR,pt;q=0.9",
          "User-Agent": UA,
        },
        body: JSON.stringify({
          context: {
            client: { clientName: "WEB", clientVersion: "2.20250101.00.00", hl: "pt-BR", gl: "BR" },
          },
          browseId: listId.startsWith("VL") ? listId : `VL${listId}`,
        }),
      },
      8000
    );
    if (!ytRes.ok) return json({ videos: [] });
    const data = await ytRes.json();
    const videos = [];
    const seen = new Set();
    const walk = (node, depth) => {
      if (!node || typeof node !== "object" || depth > 18 || videos.length >= 40) return;
      if (Array.isArray(node)) {
        for (const el of node) walk(el, depth + 1);
        return;
      }
      // Formato novo do browse de playlist: lockupViewModel de video
      const lvm = node.lockupViewModel;
      if (lvm?.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && lvm.contentId && !seen.has(lvm.contentId)) {
        const meta = lvm.metadata?.lockupMetadataViewModel;
        const title = meta?.title?.content || "";
        const metaRows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
        const author = metaRows?.[0]?.metadataParts?.[0]?.text?.content || "Canal";
        let lengthStr = "";
        for (const overlay of lvm.contentImage?.thumbnailViewModel?.overlays || []) {
          for (const badge of overlay?.thumbnailBottomOverlayViewModel?.badges || []) {
            const text = badge?.thumbnailBadgeViewModel?.text || "";
            if (/^\d+(:\d{2}){1,2}$/.test(text)) lengthStr = text;
          }
        }
        if (title && !isBlocked(`${title} ${author}`)) {
          seen.add(lvm.contentId);
          videos.push({
            id: lvm.contentId,
            title,
            artist: author,
            duration: parseDurationToSeconds(lengthStr),
            durationFormatted: lengthStr || "04:00",
            thumbnail: `https://i.ytimg.com/vi/${lvm.contentId}/hqdefault.jpg`,
            highResThumbnail: `https://i.ytimg.com/vi/${lvm.contentId}/maxresdefault.jpg`,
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
    return json({ videos });
  } catch {
    return json({ videos: [] });
  }
}

async function handleHome(url) {
  try {
    const category = (url.searchParams.get("category") || "Trending").trim();
    const seed = parseInt(url.searchParams.get("seed") || "0", 10);
    const queryMap = {
      Trending: ["musicas em alta brasil 2026", "top hits brasil", "pop internacional 2026", "top brasil 50"],
      "Pop & Synth": ["synthwave 80s hits", "pop internacional 2026", "electropop hits"],
      Relaxamento: ["musica para relaxar e dormir", "lofi hip hop radio", "ambient sleep music"],
      "Histórias & Pods": ["historias para dormir podcast", "podcast cortes", "audiolivro resumo"],
      Sertanejo: ["sertanejo 2026 as mais tocadas", "sertanejo universitario ao vivo"],
      Funk: ["funk 2026 mais tocados", "funk mtg tiktok"],
    };
    const queries = queryMap[category] || [category + " musicas"];
    const selectedQuery = queries[Math.abs(seed) % queries.length];
    const videos = shuffleArray(
      await cachedSearchVideos(selectedQuery, "pt", category, true)
    ).slice(0, 20);
    return json({ videos });
  } catch {
    return json({ error: "Failed to fetch recommendations", videos: [] }, 500);
  }
}

async function handleHomeOverview(url) {
  try {
    const topic = (url.searchParams.get("topic") || "").trim();
    const sections = await fetchPoolForTopic(topic);
    const sectionData = {};
    for (const s of sections) sectionData[s.key] = shuffleArray(s.videos).slice(0, 12);
    return json({
      paraVoce: shuffleArray(sections[0]?.videos || []).slice(0, 12),
      sections: sectionData,
    });
  } catch {
    return json({ error: "Falha ao carregar recomendações" }, 500);
  }
}

async function handleVideo(videoId) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return json({ error: "Invalid video ID" }, 400);
  }
  // InnerTube player: titulo, canal e duracao reais (sem yt-search)
  try {
    const res = await fetchWithTimeout(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": "pt-BR,pt;q=0.9",
          "User-Agent": UA,
        },
        body: JSON.stringify({
          context: {
            client: { clientName: "WEB", clientVersion: "2.20250101.00.00", hl: "pt-BR", gl: "BR" },
          },
          videoId,
        }),
      },
      8000
    );
    if (res.ok) {
      const data = await res.json();
      const vd = data?.videoDetails;
      if (vd?.videoId && vd?.title) {
        const seconds = parseInt(vd.lengthSeconds || "0", 10) || 210;
        return json({
          id: vd.videoId,
          title: vd.title,
          artist: vd.author || "YouTube Channel",
          duration: seconds,
          durationFormatted: formatSeconds(seconds),
          thumbnail: `https://i.ytimg.com/vi/${vd.videoId}/hqdefault.jpg`,
          highResThumbnail: `https://i.ytimg.com/vi/${vd.videoId}/maxresdefault.jpg`,
          category: "YouTube Video",
          tags: ["YouTube", "Direto"],
          playsCount: parseInt(vd.viewCount || "0", 10) || 100000,
        });
      }
    }
  } catch {}
  // Fallback: oEmbed publico (titulo/canal, sem duracao)
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { headers: { "User-Agent": UA } },
      6000
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.title) {
        return json({
          id: videoId,
          title: data.title,
          artist: data.author_name || "YouTube Channel",
          duration: 210,
          durationFormatted: "03:30",
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          highResThumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
          category: "YouTube Video",
          tags: ["YouTube", "Direto"],
          playsCount: 100000,
        });
      }
    }
  } catch {}
  return json({ error: "Video not found" }, 404);
}

async function handleChannelLatest(url) {
  try {
    const channel = (url.searchParams.get("channel") || url.searchParams.get("name") || "").trim();
    const topic = (url.searchParams.get("topic") || "").trim();
    if (!channel || isBlocked(channel)) return json({ video: null });

    const cacheKey = `${norm(channel)}::${norm(topic)}`;
    const cached = channelCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TTL_MS) return json({ video: cached.video });

    const found = await cachedSearchVideos(
      topic ? `${channel} ${topic}` : channel,
      "pt",
      "Recente",
      true
    );
    const candidates = found.filter((v) => v.id && !isBlocked(`${v.title} ${v.artist}`));
    const exact = candidates.filter((v) => norm(v.artist).includes(norm(channel)));
    const source = [...(exact.length > 0 ? exact : candidates)].sort(
      (a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago)
    );
    const best = source[0] || null;
    const video = best
      ? { ...best, category: "Recente", tags: [best.artist, "Recente"], publishedAgo: best.ago || "Recente" }
      : null;
    channelCache.set(cacheKey, { video, ts: Date.now() });
    return json({ video });
  } catch {
    return json({ video: null });
  }
}

async function handleChannel(url) {
  try {
    const channelName = (url.searchParams.get("name") || "").trim();
    if (!channelName) return json({ channel: null, videos: [] });

    const found = await cachedSearchVideos(channelName + " canal", "pt", "Canal", true);
    const videos = [...found]
      .filter((v) => !isBlocked(`${v.title} ${v.artist}`))
      .sort((a, b) => parseAgoRank(a.ago) - parseAgoRank(b.ago))
      .map((v) => ({
        ...v,
        category: "Canal",
        tags: [channelName],
        ago: v.ago || "Recente",
        publishedAgo: v.ago || "Recente",
      }));

    const firstVideo = videos[0];
    const channelData = {
      id: channelName,
      name: firstVideo?.artist || channelName,
      avatar: firstVideo ? `https://i.ytimg.com/vi/${firstVideo.id}/hqdefault.jpg` : "",
      subscribers: "Canal • YouTube",
    };
    return json({ channel: channelData, videos });
  } catch {
    return json({ error: "Failed to fetch channel", videos: [] }, 500);
  }
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/api";
  const method = request.method.toUpperCase();

  if (path === "/api/health") return json({ status: "ok" });
  if (path === "/api/recommendations" && method === "POST") return handleRecommendations(request);
  if (path === "/api/recommendations-more" && method === "POST") return handleRecommendationsMore(request);
  if (path === "/api/home-sections") return handleHomeSections(url);
  if (path === "/api/search") return handleSearch(url);
  if (path === "/api/playlist") return handlePlaylist(url);
  if (path === "/api/home") return handleHome(url);
  if (path === "/api/home-overview") return handleHomeOverview(url);
  if (path.startsWith("/api/video/")) {
    return handleVideo(decodeURIComponent(path.slice("/api/video/".length)));
  }
  if (path === "/api/channel-latest") return handleChannelLatest(url);
  if (path === "/api/channel") return handleChannel(url);

  return json({ error: "Not found" }, 404);
}
