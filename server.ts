import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import ytSearch from "yt-search";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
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

  // Search videos endpoint using yt-search
  app.get("/api/search", async (req, res) => {
    try {
      const q = (req.query.q as string || "").trim();
      if (!q) {
        return res.json({ videos: [] });
      }

      const r = await ytSearch(q);
      const videos = (r.videos || []).slice(0, 30).map((v) => ({
        id: v.videoId,
        title: v.title,
        artist: v.author?.name || "YouTube Channel",
        duration: v.seconds || 210,
        durationFormatted: v.timestamp || "03:30",
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        category: "Pesquisa YouTube",
        tags: ["YouTube", v.author?.name || "Música"],
        playsCount: v.views || 100000,
      }));

      res.json({ videos });
    } catch (err) {
      console.error("Error in /api/search:", err);
      res.status(500).json({ error: "Failed to search YouTube", videos: [] });
    }
  });

  // Home recommendations endpoint using yt-search
  app.get("/api/home", async (req, res) => {
    try {
      const category = (req.query.category as string || "Trending").trim();
      const seed = parseInt(req.query.seed as string || "0", 10);

      // Diverse search queries to vary recommendations
      const queryMap: Record<string, string[]> = {
        Trending: ["musicas em alta brasil 2026", "top hits brasil", "pop internacional 2026", "top brasil 50"],
        "Pop & Synth": ["synthwave 80s hits", "pop internacional2026", "electropop hits"],
        Relaxamento: ["musica para relaxar e dormir", "lofi hip hop radio", "ambient sleep music"],
        "Histórias & Pods": ["historias para dormir podcast", "podcast cortes", "audiolivro resumo"],
        Sertanejo: ["sertanejo 2026 as mais tocadas", "sertanejo universitario ao vivo"],
        Funk: ["funk 2026 mais tocados", "funk mtg tiktok"],
      };

      const queries = queryMap[category] || [category + " musicas"];
      const selectedQuery = queries[seed % queries.length];

      const r = await ytSearch(selectedQuery);
      let rawVideos = r.videos || [];

      // Rotate / shuffle videos based on seed
      if (seed > 0) {
        rawVideos = [...rawVideos].sort(() => (Math.random() > 0.5 ? 1 : -1));
      }

      const videos = rawVideos.slice(0, 20).map((v) => ({
        id: v.videoId,
        title: v.title,
        artist: v.author?.name || "YouTube Channel",
        duration: v.seconds || 210,
        durationFormatted: v.timestamp || "03:30",
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        category: category,
        tags: ["YouTube", v.author?.name || "Recomendado"],
        playsCount: v.views || 100000,
      }));

      res.json({ videos });
    } catch (err) {
      console.error("Error in /api/home:", err);
      res.status(500).json({ error: "Failed to fetch recommendations", videos: [] });
    }
  });

  const homeSearchCache = new Map<string, { videos: any[]; ts: number }>();
  const homeOverviewResponseCache = new Map<string, { payload: any; ts: number }>();

  // Home overview endpoint with parallel searches, caching, timeouts, and history personalization
  app.get("/api/home-overview", async (req, res) => {
    try {
      const historyArtists = (req.query.artists as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const historyCategories = (req.query.categories as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const historyTags = (req.query.tags as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const excludeIds = new Set((req.query.exclude as string || "").split(",").map((s) => s.trim()).filter(Boolean));
      const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

      const overviewKey = JSON.stringify({
        a: historyArtists.slice(0, 3),
        c: historyCategories.slice(0, 2),
        t: historyTags.slice(0, 2),
      });

      const cachedOverview = homeOverviewResponseCache.get(overviewKey);
      if (!forceRefresh && cachedOverview && Date.now() - cachedOverview.ts < 3 * 60 * 1000) {
        return res.json(cachedOverview.payload);
      }

      const safeSearch = async (query: string) => {
        const key = query.toLowerCase().trim();
        const cached = homeSearchCache.get(key);
        if (!forceRefresh && cached && Date.now() - cached.ts < 5 * 60 * 1000) {
          return cached.videos;
        }
        try {
          const timeoutPromise = new Promise<any>((resolve) =>
            setTimeout(() => resolve({ videos: [] }), 4000)
          );
          const r: any = await Promise.race([ytSearch(query), timeoutPromise]);
          const videos = r?.videos || [];
          if (videos.length > 0) {
            homeSearchCache.set(key, { videos, ts: Date.now() });
          }
          return videos;
        } catch {
          return cached?.videos || [];
        }
      };

      const mapVideo = (v: any, category: string) => ({
        id: v.videoId,
        title: v.title,
        artist: v.author?.name || "Criador",
        duration: v.seconds || 210,
        durationFormatted: v.timestamp || "03:30",
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        category: category,
        tags: ["YouTube", v.author?.name || "Sugestão"],
        playsCount: v.views || 100000,
        publishDate: v.ago || "Recente",
      });

      let paraVocePromise: Promise<any[]>;

      if (historyArtists.length > 0 || historyCategories.length > 0 || historyTags.length > 0) {
        // User HAS watch history -> generate personalized queries based on watched artists & titles
        const mainArtist = historyArtists[0] || "";
        const secondaryArtist = historyArtists[1] || "";
        const mainCategory = historyCategories[0] || historyTags[0] || "música";

        const personalizedQueries = [
          mainArtist ? `${mainArtist} musicas parecidas 2026` : `${mainCategory} recomendados`,
          secondaryArtist ? `${secondaryArtist} sucessos` : `${mainCategory} tendencias`,
        ];

        paraVocePromise = Promise.all(personalizedQueries.map((q) => safeSearch(q)))
          .then((results) => {
            const flat = results.flat();
            const filtered = flat.filter((v) => v.videoId && !excludeIds.has(v.videoId));
            const unique = Array.from(new Map(filtered.map((v) => [v.videoId, v])).values());
            return unique.slice(0, 16).map((v) => mapVideo(v, "Para Você"));
          });
      } else {
        // User HAS NO watch history -> randomized, diverse mix of queries
        const randomQueriesPool = [
          "música popular brasileira 2026",
          "pop internacional hits 2026",
          "lofi hip hop chill beats estudo",
          "sertanejo universitario ao vivo 2026",
          "funk brasil mtg tiktok",
          "rock alternativo indie 2026",
          "podcast entrevista cortes em alta",
          "eletronica festival hits 2026",
        ];
        const shuffledPool = [...randomQueriesPool].sort(() => Math.random() - 0.5);
        const selectedQuery = shuffledPool.slice(0, 2).join(" ");

        paraVocePromise = safeSearch(selectedQuery)
          .then((videos) => {
            const filtered = videos.filter((v) => v.videoId && !excludeIds.has(v.videoId));
            return filtered.slice(0, 16).map((v) => mapVideo(v, "Para Você"));
          });
      }

      const sections = [
        { key: "topBrasil", title: "Em Alta", query: historyArtists.length > 0 ? `${historyArtists[0]} semelhantes` : "música em alta brasil 2026" },
        { key: "terror", title: "Terror & Creepypastas", query: "lenda urbana historia de terror david herick creepypasta relatos assustadores" },
        { key: "humorLives", title: "Humor & Lives", query: "orochidois t3ddy live gravada gameplay humor cortes de live" },
        { key: "podcast", title: "Podcasts & Contos", query: "podcast brasil true crime humor astrologia entrevista podcast completo" },
        { key: "relax", title: "Relaxamento & Sono", query: "asmr portugues sons agradaveis historias leves asmr chuva relaxamento sono" },
        { key: "sertanejo", title: "Sertanejo & Pagode", query: "sertanejo pagode ao vivo 2026" },
        { key: "popHits", title: "Pop & Eletrônica", query: "pop hits eletrônica 2026" },
      ];

      const sectionPromises = sections.map((sec) =>
        safeSearch(sec.query)
          .then((videos) => ({
            key: sec.key,
            title: sec.title,
            videos: videos
              .filter((v) => v.videoId && !excludeIds.has(v.videoId))
              .slice(0, 12)
              .map((v) => mapVideo(v, sec.title)),
          }))
      );

      const [paraVoceVideos, ...sectionsRes] = await Promise.all([
        paraVocePromise,
        ...sectionPromises,
      ]);

      const sectionData: Record<string, any[]> = {};
      sectionsRes.forEach((item: any) => {
        if (item && item.key) {
          sectionData[item.key] = item.videos;
        }
      });

      const payload = {
        paraVoce: paraVoceVideos,
        sections: sectionData,
      };
      if (paraVoceVideos.length > 0) {
        homeOverviewResponseCache.set(overviewKey, { payload, ts: Date.now() });
      }

      res.json(payload);
    } catch (error) {
      console.error("Erro nas recomendações /api/home-overview:", error);
      res.status(500).json({ error: "Falha ao carregar recomendações" });
    }
  });

  // Single video details endpoint
  app.get("/api/video/:id", async (req, res) => {
    try {
      const videoId = req.params.id;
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

  const channelIdCache = new Map<string, string>([
    ["david herick", "UCNlcluPNFEgyU-3lRisBXcg"],
  ]);

  const formatRelativePt = (isoDate?: string): string => {
    if (!isoDate) return "Recente";
    const ts = Date.parse(isoDate);
    if (isNaN(ts)) return "Recente";
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 3600) {
      const mins = Math.max(1, Math.floor(diffSec / 60));
      return `Há ${mins} min`;
    }
    if (diffSec < 86400) {
      const hrs = Math.floor(diffSec / 3600);
      return hrs === 1 ? "Há 1 hora" : `Há ${hrs} horas`;
    }
    const days = Math.floor(diffSec / 86400);
    if (days === 1) return "Há 1 dia";
    if (days < 7) return `Há ${days} dias`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return weeks === 1 ? "Há 1 semana" : `Há ${weeks} semanas`;
    const months = Math.floor(days / 30);
    return months <= 1 ? "Há 1 mês" : `Há ${months} meses`;
  };

  const decodeXml = (str: string) =>
    str
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  async function resolveChannelIdByName(channelName: string): Promise<string | null> {
    const key = channelName.trim().toLowerCase();
    if (!key) return null;
    const cached = channelIdCache.get(key);
    if (cached) return cached;

    try {
      const r = await ytSearch(channelName);
      const channels = r.channels || [];
      const exact = channels.find(
        (c: any) =>
          typeof c?.id === "string" &&
          c.id.startsWith("UC") &&
          (c.name || "").toLowerCase() === key
      );
      const firstChannel = channels.find(
        (c: any) => typeof c?.id === "string" && c.id.startsWith("UC")
      );
      const resolved = exact?.id || firstChannel?.id;
      if (resolved) {
        channelIdCache.set(key, resolved);
        return resolved;
      }

      const authorUrl = r.videos?.[0]?.author?.url;
      if (typeof authorUrl === "string" && authorUrl.startsWith("http")) {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 3500);
        const pageRes = await fetch(authorUrl, {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: controller.signal,
        });
        clearTimeout(tid);
        if (pageRes.ok) {
          const html = await pageRes.text();
          const m =
            html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
            html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/);
          if (m?.[1]) {
            channelIdCache.set(key, m[1]);
            return m[1];
          }
        }
      }
    } catch {
      // fallback below
    }
    return null;
  }

  async function fetchLatestVideoForChannel(channelName: string) {
    const channelId = await resolveChannelIdByName(channelName);
    if (channelId) {
      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 5000);
        const feedRes = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
          {
            headers: {
              "Cache-Control": "no-cache",
              "User-Agent": "Mozilla/5.0",
            },
            signal: controller.signal,
          }
        );
        clearTimeout(tid);

        if (feedRes.ok) {
          const xml = await feedRes.text();
          const feedAuthor = xml.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1]?.trim();
          const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/);
          if (entryMatch) {
            const entry = entryMatch[1];
            const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
            const titleRaw = entry.match(/<title>([^<]+)<\/title>/)?.[1]?.trim();
            const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
            const viewsRaw = entry.match(/views="(\d+)"/)?.[1];

            if (videoId) {
              let duration = 0;
              let durationFormatted = "";
              try {
                const meta = await Promise.race([
                  ytSearch({ videoId }),
                  new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
                ]);
                if (meta && typeof (meta as any).seconds === "number" && (meta as any).seconds > 0) {
                  duration = (meta as any).seconds;
                  durationFormatted = (meta as any).timestamp || "";
                }
              } catch {
                // optional
              }

              return {
                id: videoId,
                title: decodeXml(titleRaw || `Novo vídeo de ${feedAuthor || channelName}`),
                artist: decodeXml(feedAuthor || channelName),
                duration,
                durationFormatted,
                thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                highResThumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
                category: "Recentes",
                tags: [channelName, "Recentes"],
                playsCount: viewsRaw ? parseInt(viewsRaw, 10) : 0,
                publishedAt: published,
                publishedAgo: formatRelativePt(published),
              };
            }
          }
        }
      } catch (err) {
        console.warn(`RSS lookup failed for ${channelName}, falling back to yt-search:`, err);
      }
    }

    const r = await ytSearch(channelName);
    const matching = (r.videos || []).filter((vid) =>
      (vid.author?.name || "").toLowerCase().includes(channelName.toLowerCase())
    );
    const pool = matching.length > 0 ? matching : r.videos || [];
    const getDaysAgo = (agoStr?: string): number => {
      if (!agoStr) return 9999;
      const str = agoStr.toLowerCase();
      const num = parseInt(str.match(/\d+/)?.[0] || "1", 10);
      if (str.includes("minute") || str.includes("minuto") || str.includes("second") || str.includes("segundo") || str.includes("hour") || str.includes("hora")) return num / 24;
      if (str.includes("day") || str.includes("dia")) return num;
      if (str.includes("week") || str.includes("semana")) return num * 7;
      if (str.includes("month") || str.includes("mês") || str.includes("mes")) return num * 30;
      if (str.includes("year") || str.includes("ano")) return num * 365;
      return 9999;
    };
    const sorted = [...pool].sort((a, b) => getDaysAgo(a.ago) - getDaysAgo(b.ago));
    const v = sorted[0];
    if (!v) return null;

    return {
      id: v.videoId,
      title: v.title,
      artist: v.author?.name || channelName,
      duration: v.seconds || 0,
      durationFormatted: v.timestamp || "",
      thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
      category: "Recentes",
      tags: [channelName, "Recentes"],
      playsCount: v.views || 0,
      publishedAgo: v.ago || "Recente",
    };
  }

  // Latest video from any user's top watched channel (always fresh)
  app.get("/api/channel-latest", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    const name = ((req.query.name as string) || "David Herick").trim();
    try {
      const video = await fetchLatestVideoForChannel(name);
      return res.json({ video });
    } catch (err) {
      console.error("Error in /api/channel-latest:", err);
      return res.status(500).json({ error: "Failed to fetch latest channel video", video: null });
    }
  });

  // Backward-compatible alias for latest David Herick upload
  app.get("/api/david-herick-latest", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    try {
      const video = await fetchLatestVideoForChannel("David Herick");
      return res.json({ video });
    } catch (err) {
      console.error("Error in /api/david-herick-latest:", err);
      return res.status(500).json({ error: "Failed to fetch latest video", video: null });
    }
  });

  // Channel details & videos endpoint (recent to oldest)
  app.get("/api/channel", async (req, res) => {
    try {
      const channelName = (req.query.name as string || "").trim();
      if (!channelName) {
        return res.json({ channel: null, videos: [] });
      }

      const r = await ytSearch(channelName + " canal");
      const rawVideos = r.videos || [];

      // Sort recent to oldest based on ago string
      const getDaysAgo = (agoStr?: string): number => {
        if (!agoStr) return 9999;
        const str = agoStr.toLowerCase();
        const num = parseInt(str.match(/\d+/)?.[0] || "1", 10);
        if (str.includes("minute") || str.includes("segundo") || str.includes("minuto") || str.includes("hour") || str.includes("hora")) return num / 24;
        if (str.includes("day") || str.includes("dia")) return num;
        if (str.includes("week") || str.includes("semana")) return num * 7;
        if (str.includes("month") || str.includes("mês") || str.includes("mes")) return num * 30;
        if (str.includes("year") || str.includes("ano")) return num * 365;
        return 9999;
      };

      const sortedVideos = [...rawVideos].sort((a, b) => getDaysAgo(a.ago) - getDaysAgo(b.ago));

      const videos = sortedVideos.map((v) => ({
        id: v.videoId,
        title: v.title,
        artist: v.author?.name || channelName,
        duration: v.seconds || 210,
        durationFormatted: v.timestamp || "03:30",
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        highResThumbnail: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        category: "Canal",
        tags: [channelName],
        playsCount: v.views || 100000,
        ago: v.ago || "Recente",
      }));

      const firstVideo = rawVideos[0];
      const channelData = {
        id: channelName,
        name: firstVideo?.author?.name || channelName,
        avatar: firstVideo ? `https://i.ytimg.com/vi/${firstVideo.videoId}/hqdefault.jpg` : "",
        subscribers: "Canal Verificado • YouTube",
      };

      res.json({ channel: channelData, videos });
    } catch (err) {
      console.error("Error in /api/channel:", err);
      res.status(500).json({ error: "Failed to fetch channel", videos: [] });
    }
  });

  // Vite middleware for development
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
  });
}

startServer();
