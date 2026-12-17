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

  // Home overview endpoint with parallel searches and history personalization
  app.get("/api/home-overview", async (req, res) => {
    try {
      const historyArtists = (req.query.artists as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const historyCategories = (req.query.categories as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const historyTags = (req.query.tags as string || "").split(",").map((s) => s.trim()).filter(Boolean);
      const excludeIds = new Set((req.query.exclude as string || "").split(",").map((s) => s.trim()).filter(Boolean));

      const safeSearch = async (query: string) => {
        try {
          const r = await ytSearch(query);
          return r.videos || [];
        } catch {
          return [];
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
          secondaryArtist ? `${secondaryArtist} sucessos ao vivo` : `${mainCategory} tendencias`,
          mainArtist ? `${mainArtist} e artistas semelhantes` : `${mainCategory} lancamentos`,
        ];

        paraVocePromise = Promise.all(personalizedQueries.map((q) => safeSearch(q)))
          .then((results) => {
            const flat = results.flat();
            // Filter out already watched video IDs
            const filtered = flat.filter((v) => v.videoId && !excludeIds.has(v.videoId));
            // Remove internal duplicates
            const unique = Array.from(new Map(filtered.map((v) => [v.videoId, v])).values());
            return unique.slice(0, 16).map((v) => mapVideo(v, "Para Você"));
          });
      } else {
        // User HAS NO watch history -> randomized, diverse mix of queries (never static defaults)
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
        const selectedQuery = shuffledPool.slice(0, 3).join(" ");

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

      res.json({
        paraVoce: paraVoceVideos,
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
        avatar: firstVideo ? `https://i.ytimg.com/vi/${firstVideo.videoId}/hqdefault.jpg` : `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop`,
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
