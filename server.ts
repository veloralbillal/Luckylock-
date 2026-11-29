import dotenv from "dotenv";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { getDbSnapshot } from "./server/db";
import { attachChatWebSocket } from "./server/realtime/chatHub";
import { attachSupportWebSocket } from "./server/realtime/supportHub";
import { createApiRouter } from "./server/routes/api";
import { createRateLimiter } from "./server/security";
import { syncCampaignStatuses } from "./server/services/lotteryService";
import {
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoIntoHtml,
  normalizeSeoConfig,
  resolveRequestOrigin,
  resolveSeoForRequest,
} from "./server/services/seoService";

try {
  dotenv.config({ quiet: true });
} catch {
  // Ignore missing .env
}

const RAW_PORT = process.env.PORT?.trim();
const PORT: number | string =
  RAW_PORT && /^\d+$/.test(RAW_PORT) ? Number(RAW_PORT) : RAW_PORT || 3000;

async function startServer() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", true);

  // Baseline security headers (iframe-compatible for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ extended: true, limit: "25mb" }));

  // Health check endpoint to verify the new server is live on hosting
  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      app: "Lottery Winner",
      mode: process.env.NODE_ENV || "development",
      installerUrl: "/install",
    });
  });

  // Initialize database on startup and sync campaign schedules without blocking HTTP listen
  try {
    getDbSnapshot();
  } catch (err) {
    console.error("[Startup DB Init Warning]", err);
  }
  syncCampaignStatuses().catch((err) => {
    console.error("[Initial Campaign Sync Error]", err);
  });

  // Lightweight 1s scheduler tick (zero disk I/O unless a draw/transition triggers) for exact 3s pre-draw countdowns
  setInterval(() => {
    syncCampaignStatuses().catch((err) => {
      console.error("[Campaign Scheduler Error]", err);
    });
  }, 1_000);

  const globalApiLimiter = createRateLimiter("api_global", 360, 60_000, {
    skip: (req) =>
      req.path === "/health" ||
      req.path.startsWith("/brand/media/") ||
      req.path.startsWith("/shop/media/") ||
      req.path.startsWith("/gateways/qr/"),
    message: "Too many API requests from your network. Please slow down briefly.",
  });

  // Mount REST API with global flood guard
  app.use("/api", globalApiLimiter, createApiRouter());

  // Dynamic Search Engine Crawler Endpoints (/robots.txt & /sitemap.xml)
  app.get("/robots.txt", (req, res) => {
    try {
      const db = getDbSnapshot();
      const seo = normalizeSeoConfig(
        db.settings?.seoConfig,
        db.settings?.siteName,
        db.settings?.siteTagline
      );
      const origin = resolveRequestOrigin(req, seo);
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(buildRobotsTxt(origin, seo));
    } catch {
      res.type("text/plain").send("User-agent: *\nAllow: /\n");
    }
  });

  app.get("/sitemap.xml", (req, res) => {
    try {
      const db = getDbSnapshot();
      const seo = normalizeSeoConfig(
        db.settings?.seoConfig,
        db.settings?.siteName,
        db.settings?.siteTagline
      );
      if (!seo.enableSitemap) {
        res.status(404).type("text/plain").send("Sitemap disabled");
        return;
      }
      const origin = resolveRequestOrigin(req, seo);
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(buildSitemapXml(origin, db, seo));
    } catch (err) {
      console.error("[Sitemap XML Error]", err);
      res.status(500).type("text/plain").send("Failed to generate sitemap");
    }
  });

  const isHtmlPageCandidate = (req: express.Request): boolean => {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    const reqPath = req.path || "/";
    if (
      reqPath.startsWith("/api/") ||
      reqPath === "/api" ||
      reqPath.startsWith("/ws/") ||
      reqPath.startsWith("/@") ||
      reqPath.startsWith("/src/") ||
      reqPath.startsWith("/node_modules/") ||
      reqPath.startsWith("/assets/")
    ) {
      return false;
    }
    if (/\.[a-zA-Z0-9]{1,8}$/.test(reqPath)) {
      return false;
    }
    const accept = String(req.headers.accept || "*/*").toLowerCase();
    return accept.includes("text/html") || accept.includes("*/*");
  };

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });

    app.use(async (req, res, next) => {
      if (!isHtmlPageCandidate(req)) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        const rawTemplate = fs.readFileSync(indexPath, "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const db = getDbSnapshot();
        const seo = normalizeSeoConfig(
          db.settings?.seoConfig,
          db.settings?.siteName,
          db.settings?.siteTagline
        );
        const finalHtml = seo.enabled
          ? injectSeoIntoHtml(transformed, resolveSeoForRequest(req.originalUrl, req, db, seo))
          : transformed;
        res.status(200);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.send(finalHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    const prebuiltDir = path.resolve(process.cwd(), "prebuilt");
    const distIndex = path.join(distDir, "index.html");
    const prebuiltIndex = path.join(prebuiltDir, "index.html");
    const hasDist = fs.existsSync(distIndex);
    const hasPrebuilt = fs.existsSync(prebuiltIndex);

    let staticDir: string | null = hasDist ? distDir : hasPrebuilt ? prebuiltDir : null;
    if (hasDist && hasPrebuilt) {
      try {
        const distTime = fs.statSync(distIndex).mtimeMs;
        const prebuiltTime = fs.statSync(prebuiltIndex).mtimeMs;
        staticDir = prebuiltTime > distTime ? prebuiltDir : distDir;
      } catch {
        staticDir = distDir;
      }
    }

    if (staticDir) {
      const staticIndexPath = path.join(staticDir, "index.html");
      const cachedIndexHtml = fs.existsSync(staticIndexPath)
        ? fs.readFileSync(staticIndexPath, "utf-8")
        : null;

      app.use(
        express.static(staticDir, {
          index: false,
          setHeaders: (res, filePath) => {
            if (filePath.endsWith(".html") || filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest")) {
              res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
              res.setHeader("Pragma", "no-cache");
              res.setHeader("Expires", "0");
            } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
            }
          },
        })
      );
      app.get("*", (req, res) => {
        if (
          req.path.startsWith("/assets/") ||
          /\.(?:js|mjs|css|map|png|jpg|jpeg|webp|svg|ico|woff2?|json|xml|txt)$/i.test(req.path)
        ) {
          res.status(404).type("text/plain").send("Asset not found");
          return;
        }
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.setHeader("Content-Type", "text/html; charset=utf-8");

        const rawHtml =
          cachedIndexHtml ||
          (fs.existsSync(staticIndexPath) ? fs.readFileSync(staticIndexPath, "utf-8") : "");
        if (!rawHtml) {
          res.sendFile(staticIndexPath);
          return;
        }
        try {
          const db = getDbSnapshot();
          const seo = normalizeSeoConfig(
            db.settings?.seoConfig,
            db.settings?.siteName,
            db.settings?.siteTagline
          );
          const finalHtml = seo.enabled
            ? injectSeoIntoHtml(rawHtml, resolveSeoForRequest(req.originalUrl, req, db, seo))
            : rawHtml;
          res.send(finalHtml);
        } catch {
          res.send(rawHtml);
        }
      });
    }
  }

  const httpServer = http.createServer(app);
  attachChatWebSocket(httpServer);
  attachSupportWebSocket(httpServer);

  const isPassenger =
    typeof (globalThis as { PhusionPassenger?: unknown }).PhusionPassenger !== "undefined" ||
    Boolean(process.env.PASSENGER_APP_ENV) ||
    Boolean(process.env.LSNODE_ROOT) ||
    process.env.NODE_ENV === "production";

  let retriedEphemeral = false;
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE" && !retriedEphemeral && typeof PORT === "number") {
      retriedEphemeral = true;
      console.warn(`[Lottery Winner] Port ${PORT} busy; falling back to dynamic port.`);
      httpServer.listen(0);
      return;
    }
    console.error("[HTTP Server Error]", err);
    process.exit(1);
  });

  if (typeof PORT === "string") {
    httpServer.listen(PORT, () => {
      console.log(`[Lottery Winner] Server listening on socket ${PORT}`);
    });
  } else if (isPassenger) {
    httpServer.listen(PORT, () => {
      console.log(`[Lottery Winner] Server listening on port ${PORT} (${process.env.NODE_ENV || "production"})`);
    });
  } else {
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`[Lottery Winner] Server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error("[Fatal Server Error]", err);
  process.exit(1);
});
