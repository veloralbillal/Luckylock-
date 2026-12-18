import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { getDbSnapshot } from "./server/db";
import { attachChatWebSocket } from "./server/realtime/chatHub";
import { attachSupportWebSocket } from "./server/realtime/supportHub";
import { createApiRouter } from "./server/routes/api";
import { createRateLimiter, isHttpsRequest } from "./server/security";
import { syncCampaignStatuses } from "./server/services/lotteryService";
import {
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoIntoHtml,
  normalizeSeoConfig,
  resolveRequestOrigin,
  resolveSeoForRequest,
} from "./server/services/seoService";
import {
  extractSmsApiKeyFromRequest,
  syncAllAgentRemoteSmsViewLogs,
  syncRemoteSmsViewLogs,
  timingSafeEqualSmsKey,
} from "./server/services/smsForwarderService";

function loadFallbackEnvFile() {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, "utf8");
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore unreadable .env
  }
}

const RAW_PORT = process.env.PORT?.trim();
const PORT: number | string =
  RAW_PORT && /^\d+$/.test(RAW_PORT) ? Number(RAW_PORT) : RAW_PORT || 3000;

function anchorWorkingDirectory() {
  try {
    if (typeof __dirname === "string") {
      const base = path.basename(__dirname);
      if (
        (base === "dist" || base === "prebuilt") &&
        fs.existsSync(path.join(__dirname, "index.html"))
      ) {
        const parent = path.resolve(__dirname, "..");
        if (
          fs.existsSync(path.join(parent, "package.json")) ||
          fs.existsSync(path.join(parent, "app.cjs"))
        ) {
          process.chdir(parent);
        }
      }
    }
  } catch {
    // Ignore chdir restrictions
  }
}

function startServer() {
  anchorWorkingDirectory();
  loadFallbackEnvFile();

  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", true);

  const rawBaseUri = (
    process.env.PASSENGER_BASE_URI ||
    process.env.LSNODE_BASE_URI ||
    process.env.BASE_URI ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  // Normalize cPanel Passenger BASE_URI and LiteSpeed .htaccess /__node_entry__ rewrite target back to app route
  app.use((req, _res, next) => {
    const stripPrefix = (url: string, prefix: string): string | null => {
      if (!prefix || prefix === "/") return null;
      if (url === prefix || url.startsWith(prefix + "?")) {
        return "/" + url.slice(prefix.length);
      }
      if (url.startsWith(prefix + "/")) {
        return url.slice(prefix.length);
      }
      return null;
    };

    let nextUrl = req.url;
    const strippedBase = stripPrefix(nextUrl, rawBaseUri);
    if (strippedBase !== null) nextUrl = strippedBase;

    const strippedEntry = stripPrefix(nextUrl, "/__node_entry__");
    if (strippedEntry !== null) nextUrl = strippedEntry;

    if (rawBaseUri && rawBaseUri !== "/") {
      const strippedBaseAfter = stripPrefix(nextUrl, rawBaseUri);
      if (strippedBaseAfter !== null) nextUrl = strippedBaseAfter;
    }

    if (nextUrl !== req.url) {
      req.url = nextUrl;
      req.originalUrl = nextUrl;
    }
    next();
  });

  const applyBaseUriToHtml = (html: string): string => {
    if (!rawBaseUri || rawBaseUri === "/") return html;
    return html
      .replace(/(href|src)=["']\/(assets\/|src\/assets\/|manifest\.webmanifest|icon\.svg|apple-touch-icon\.png|og-share-cover\.jpg|pwa-[^"']+|sw\.js)/g, `$1="${rawBaseUri}/$2`)
      .replace(/content=["']\/(og-share-cover\.jpg)/g, `content="${rawBaseUri}/$1`);
  };

  // Baseline security headers (iframe-compatible for AI Studio preview)
  app.use((req, res, next) => {
    const httpsActive = isHttpsRequest(req);
    if (
      process.env.NODE_ENV === "production" &&
      String(process.env.FORCE_HTTPS || "").toLowerCase() === "true" &&
      !httpsActive &&
      req.path !== "/api/health" &&
      !req.path.startsWith("/api/payments/webhook/")
    ) {
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
      if (host && /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(host)) {
        res.redirect(301, `https://${host}${req.originalUrl}`);
        return;
      }
    }
    if (httpsActive) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ extended: true, limit: "25mb" }));

  // 503 Service Unavailable error route
  app.get("/503", (_req, res) => {
    res.status(503).setHeader("Content-Type", "text/html; charset=utf-8").send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>503 Service Unavailable — The server is temporarily busy</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#060D1E;color:#F8FAFC;margin:0;padding:24px;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center}.card{max-width:440px;background:#0F172A;border:1px solid rgba(251,191,36,0.35);border-radius:20px;padding:32px 24px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.5)}h1{font-size:48px;font-weight:900;color:#FBBF24;margin:0 0 8px}h2{font-size:20px;font-weight:800;color:#FFFFFF;margin:0 0 12px}p{color:#CBD5E1;font-size:14px;line-height:1.6;margin:0 0 24px}.btn{display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(to right,#FDE047,#FACC15,#EAB308);color:#071128;font-weight:800;font-size:14px;padding:12px 28px;border-radius:9999px;text-decoration:none;cursor:pointer;border:none;transition:filter 0.2s}.btn:hover{filter:brightness(1.05)}</style></head><body><div class="card"><h1>503</h1><h2>Service Unavailable</h2><p>The server is temporarily busy, try again later!</p><button class="btn" onclick="window.location.reload()">Try Again</button></div><script>setTimeout(()=>{window.location.reload();},6000);</script></body></html>`
    );
  });

  // Health check endpoint to verify the new server is live on hosting (zero DB blocking)
  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      app: "Lottery Winner",
      mode: process.env.NODE_ENV || "development",
      installerUrl: "/install",
    });
  });

  let syncInProgress = false;
  let schedulerStarted = false;
  const runSafeCampaignSync = () => {
    if (syncInProgress) return;
    syncInProgress = true;
    syncCampaignStatuses()
      .catch((err) => {
        console.error("[Campaign Scheduler Error]", err);
      })
      .finally(() => {
        syncInProgress = false;
      });
  };

  const globalApiLimiter = createRateLimiter("api_global", 360, 60_000, {
    skip: (req) =>
      req.path === "/health" ||
      req.path.startsWith("/brand/media/") ||
      req.path.startsWith("/shop/media/") ||
      req.path.startsWith("/gateways/qr/"),
    message: "Too many API requests from your network. Please slow down briefly.",
  });

  const apiRouter = createApiRouter();

  // Mount REST API with global flood guard
  app.use("/api", globalApiLimiter, apiRouter);

  // Universal Android SMS Forwarder compatibility routes (root paths + /sms-receiver.php + /sms-view.php)
  const forwardToSmsReceiver = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const qIdx = req.originalUrl.indexOf("?");
    const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : "";
    const target =
      req.path.includes("agent-receiver") || req.path.includes("/agent/sms/receiver")
        ? "/sms/agent-receiver"
        : "/sms/receiver";
    req.url = `${target}${qs}`;
    globalApiLimiter(req, res, () => {
      apiRouter(req, res, next);
    });
  };

  app.all(
    [
      "/sms-receiver.php",
      "/sms-agent.php",
      "/sms-receiver",
      "/sms/receiver",
      "/sms/agent-receiver",
      "/agent/sms/receiver",
      "/agent/sms/connect",
      "/agent/sms/login",
      "/agent/sms/ping",
      "/agent/sms/poll",
      "/webhook/sms",
    ],
    (req, res, next) => {
      if (
        req.path.startsWith("/sms-agent.php") ||
        req.path.startsWith("/agent/sms/connect") ||
        req.path.startsWith("/agent/sms/login") ||
        req.path.startsWith("/agent/sms/ping") ||
        req.path.startsWith("/agent/sms/poll")
      ) {
        const qIdx = req.originalUrl.indexOf("?");
        const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : "";
        req.url = `${req.path}${qs}`;
        globalApiLimiter(req, res, () => {
          apiRouter(req, res, next);
        });
        return;
      }
      forwardToSmsReceiver(req, res, next);
    }
  );

  // If someone pastes just the domain root URL + ?key=... into an Android SMS Forwarder app
  app.post("/", (req, res, next) => {
    const b = req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
    const hasSmsSignal = Boolean(
      extractSmsApiKeyFromRequest(
        { headers: req.headers, query: req.query as Record<string, unknown> },
        b
      ) ||
        b.message ||
        b.msg ||
        b.sender
    );
    if (hasSmsSignal) {
      forwardToSmsReceiver(req, res, next);
      return;
    }
    next();
  });

  app.get("/", (req, res, next) => {
    const hasKey = Boolean(
      extractSmsApiKeyFromRequest(
        { headers: req.headers, query: req.query as Record<string, unknown> },
        {}
      )
    );
    if (hasKey) {
      forwardToSmsReceiver(req, res, next);
      return;
    }
    next();
  });

  app.get(["/sms-view.php", "/api/sms-view.php"], (req, res) => {
    const key = extractSmsApiKeyFromRequest(
      { headers: req.headers, query: req.query as Record<string, unknown> },
      {}
    );
    const db = getDbSnapshot();
    const config = db.smsForwarderConfig || { secretKey: "HSJZzuaM-FqvesVRdZszidpf_unwf86m" };
    const isAdmin = timingSafeEqualSmsKey(key, config.secretKey || "");
    const agentCfg = !isAdmin
      ? (db.agentSmsConfigs || []).find((c) => timingSafeEqualSmsKey(key, c.secretKey || ""))
      : undefined;

    if (!isAdmin && !agentCfg) {
      res.status(403).send("Wrong key");
      return;
    }

    if (agentCfg) {
      const agLogs = (db.agentSmsLogs || []).filter((l) => l.agentId === agentCfg.agentId);
      const rows = agLogs
        .map(
          (l) =>
            `<tr><td>${l.receivedAt || l.createdAt}</td><td>${l.sender}</td><td>${l.mobileBrand} ${l.deviceModel || ""}</td><td>${l.message}</td><td>${l.matchedOrderId ? "Matched: " + l.matchedOrderId : "Pending"}</td></tr>`
        )
        .join("");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Agent SMS Log — @${agentCfg.agentUsername}</title><style>body{font-family:sans-serif;max-width:960px;margin:20px auto;padding:0 12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top}th{background:#0b1e3a;color:#fff}tr:nth-child(even){background:#f2f2f2}</style></head><body><h2>Agent @${agentCfg.agentUsername} SMS Log (${agLogs.length})</h2><p>Brand: <b>${agentCfg.mobileBrand}</b></p>${agLogs.length === 0 ? "<p><b>No SMS received for this Agent key yet.</b></p>" : `<table><tr><th>Time</th><th>Sender</th><th>Mobile Brand</th><th>Message</th><th>Order Match</th></tr>${rows}</table>`}</body></html>`);
      return;
    }

    const logs = db.smsLogs || [];
    const rows = logs
      .map(
        (l) =>
          `<tr><td>${l.receivedAt || l.createdAt}</td><td>${l.sender}</td><td>${l.device || ""}</td><td>${l.message}</td></tr>`
      )
      .join("");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SMS Log — VeloralBillal</title><style>body{font-family:sans-serif;max-width:900px;margin:20px auto;padding:0 12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top}th{background:#0b1e3a;color:#fff}tr:nth-child(even){background:#f2f2f2}</style></head><body><h2>SMS Log (${logs.length}-ta)</h2><p>Notun SMS asle page reload koro.</p>${logs.length === 0 ? "<p><b>Ekhono kono SMS ashe nai.</b> App-e Test chap dao, tarpor reload koro.</p>" : `<table><tr><th>Somoy</th><th>Sender</th><th>Device</th><th>Message</th></tr>${rows}</table>`}</body></html>`);
  });

  // Always return JSON for unmatched /api/* routes or Express body/middleware errors
  app.use("/api", (req, res) => {
    res.status(404).json({
      success: false,
      message: `API endpoint not found (${req.method} ${req.originalUrl}).`,
    });
  });

  app.use(
    "/api",
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("[API Middleware Error]", err);
      const rawStatus =
        typeof (err as { status?: unknown })?.status === "number"
          ? ((err as { status: number }).status)
          : 500;
      const errMessage = err instanceof Error ? err.message : "Internal server error.";
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      res.status(status).json({
        success: false,
        message: errMessage,
      });
    }
  );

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

  const attachHttpAndListen = () => {
    const httpServer = http.createServer(app);
    httpServer.keepAliveTimeout = 65_000;
    httpServer.headersTimeout = 66_000;
    attachChatWebSocket(httpServer);
    attachSupportWebSocket(httpServer);

    const isManagedHost =
      typeof (globalThis as { PhusionPassenger?: unknown }).PhusionPassenger !== "undefined" ||
      Boolean(process.env.PASSENGER_APP_ENV) ||
      Boolean(process.env.LSNODE_ROOT) ||
      Boolean(process.env.LSNODE_SOCKET);

    const isPassenger = isManagedHost || process.env.NODE_ENV === "production";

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

    const onListening = (label: string) => {
      console.log(label);
      if (!schedulerStarted) {
        schedulerStarted = true;
        setImmediate(() => {
          try {
            getDbSnapshot();
          } catch (err) {
            console.error("[Startup DB Init Warning]", err);
          }
          runSafeCampaignSync();
          // Lightweight 1s scheduler tick (zero disk I/O unless a draw/transition triggers, overlap-guarded)
          setInterval(runSafeCampaignSync, 1_000);
          // Background remote PHP SMS view sync every 3s (Admin + all configured Agents, overlap-guarded)
          void syncRemoteSmsViewLogs(false).catch(() => {});
          void syncAllAgentRemoteSmsViewLogs(false).catch(() => {});
          setInterval(() => {
            void syncRemoteSmsViewLogs(false).catch(() => {});
            void syncAllAgentRemoteSmsViewLogs(false).catch(() => {});
          }, 3_000);
        });
      }
    };

    if (typeof PORT === "string") {
      httpServer.listen(PORT, () => {
        onListening(`[Lottery Winner] Server listening on socket ${PORT}`);
      });
    } else if (isPassenger) {
      httpServer.listen(PORT, () => {
        onListening(`[Lottery Winner] Server listening on port ${PORT} (${process.env.NODE_ENV || "production"})`);
      });
    } else {
      httpServer.listen(PORT, "0.0.0.0", () => {
        onListening(`[Lottery Winner] Server listening on http://0.0.0.0:${PORT}`);
      });
    }
  };

  const isRunningCompiledCjs =
    typeof __filename === "string" &&
    __filename.toLowerCase().endsWith(".cjs") &&
    (path.basename(__dirname) === "dist" || path.basename(__dirname) === "prebuilt");
  const hasViteInstalled = fs.existsSync(path.resolve(process.cwd(), "node_modules", "vite"));

  if (process.env.NODE_ENV !== "production" && !isRunningCompiledCjs && hasViteInstalled) {
    import("vite")
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: process.env.DISABLE_HMR !== "true",
          },
          appType: "spa",
        })
      )
      .then((vite) => {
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
        attachHttpAndListen();
      })
      .catch((err) => {
        console.error("[Fatal Dev Server Error]", err);
        process.exit(1);
      });
    return;
  }

  // Production branch: 100% synchronous route setup + httpServer.listen() for LiteSpeed/Passenger hook compatibility
  const distDir = path.resolve(process.cwd(), "dist");
  const prebuiltDir = path.resolve(process.cwd(), "prebuilt");
  const isStaticDirValid = (dir: string): { valid: boolean; mtimeMs: number } => {
    try {
      const idxPath = path.join(dir, "index.html");
      if (!fs.existsSync(idxPath)) return { valid: false, mtimeMs: 0 };
      const html = fs.readFileSync(idxPath, "utf-8");
      const jsMatch = html.match(/src=["'](\/assets\/[^"']+\.js)["']/i);
      if (jsMatch?.[1]) {
        const rel = jsMatch[1].replace(/^\/+/, "");
        if (!fs.existsSync(path.join(dir, rel))) {
          return { valid: false, mtimeMs: 0 };
        }
      }
      return { valid: true, mtimeMs: fs.statSync(idxPath).mtimeMs };
    } catch {
      return { valid: false, mtimeMs: 0 };
    }
  };
  const distCheck = isStaticDirValid(distDir);
  const prebuiltCheck = isStaticDirValid(prebuiltDir);

  let staticDir: string | null = distCheck.valid
    ? distDir
    : prebuiltCheck.valid
      ? prebuiltDir
      : fs.existsSync(path.join(distDir, "index.html"))
        ? distDir
        : fs.existsSync(path.join(prebuiltDir, "index.html"))
          ? prebuiltDir
          : null;
  if (distCheck.valid && prebuiltCheck.valid) {
    staticDir = prebuiltCheck.mtimeMs > distCheck.mtimeMs ? prebuiltDir : distDir;
  }

  if (staticDir) {
    const staticIndexPath = path.join(staticDir, "index.html");
    let cachedIndexHtml: string | null = null;
    let cachedIndexMtime = -1;
    const readLatestIndexHtml = (): string => {
      try {
        if (!fs.existsSync(staticIndexPath)) return "";
        const mtime = fs.statSync(staticIndexPath).mtimeMs;
        if (!cachedIndexHtml || mtime !== cachedIndexMtime) {
          cachedIndexHtml = fs.readFileSync(staticIndexPath, "utf-8");
          cachedIndexMtime = mtime;
        }
        return cachedIndexHtml;
      } catch {
        return cachedIndexHtml || "";
      }
    };
    readLatestIndexHtml();

    app.use(
      express.static(staticDir, {
        index: false,
        redirect: false,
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
    const publicDir = path.resolve(process.cwd(), "public");
    if (fs.existsSync(publicDir)) {
      app.use(
        express.static(publicDir, {
          index: false,
          redirect: false,
        })
      );
    }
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

      const rawHtml = readLatestIndexHtml();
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
        const withSeo = seo.enabled
          ? injectSeoIntoHtml(rawHtml, resolveSeoForRequest(req.originalUrl, req, db, seo))
          : rawHtml;
        res.send(applyBaseUriToHtml(withSeo));
      } catch {
        res.send(applyBaseUriToHtml(rawHtml));
      }
    });
  } else {
    app.get("*", (_req, res) => {
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(
        `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Build Required</title></head><body style="font-family:system-ui,sans-serif;background:#060D1E;color:#F8FAFC;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div style="max-width:440px;background:#0F172A;border:1px solid rgba(251,191,36,.35);border-radius:16px;padding:24px;"><h2 style="margin:0 0 8px;color:#FBBF24;">Frontend Bundle Missing</h2><p style="margin:0;color:#CBD5E1;font-size:14px;line-height:1.6;">Node.js API is running, but <code>dist/index.html</code> was not found. Upload the <code>dist/</code> folder or run <code>npm run build</code> on the server.</p></div></body></html>`
      );
    });
  }

  attachHttpAndListen();
}

if (!process.listenerCount("unhandledRejection")) {
  process.on("unhandledRejection", (reason) => {
    console.error("[UnhandledRejection]", reason);
  });
}
if (!process.listenerCount("uncaughtException")) {
  process.on("uncaughtException", (err: NodeJS.ErrnoException) => {
    console.error("[UncaughtException]", err);
    if (err && (err.code === "EADDRINUSE" || err.code === "EACCES")) {
      process.exit(1);
    }
  });
}

try {
  startServer();
} catch (err) {
  console.error("[Fatal Server Error]", err);
  process.exit(1);
}
