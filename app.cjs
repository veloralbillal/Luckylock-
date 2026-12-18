/**
 * cPanel / Plesk / Phusion Passenger / PM2 / LiteSpeed Startup Entrypoint
 *
 * Designed for instant (<200ms) startup on shared hosting so LiteSpeed/Passenger
 * never hits a 503 startup timeout or LVE memory kill.
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// Always anchor working directory to this project root (critical for cPanel/Passenger)
process.chdir(__dirname);
process.env.NODE_ENV = "production";
if (!process.env.UV_THREADPOOL_SIZE) {
  process.env.UV_THREADPOOL_SIZE = "2";
}

const writeStartupStatus = (status, details) => {
  try {
    const dataDir = path.resolve(__dirname, "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const lines = [
      `timestamp=${new Date().toISOString()}`,
      `status=${status}`,
      `node=${process.version}`,
      `cwd=${process.cwd()}`,
      `port=${process.env.PORT || "(unset -> 3000)"}`,
      `passenger=${typeof globalThis.PhusionPassenger !== "undefined" ? "yes" : process.env.PASSENGER_APP_ENV || "no"}`,
      `lsnode=${process.env.LSNODE_ROOT || process.env.LSNODE_SOCKET || "no"}`,
      details ? `details=${details}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    fs.writeFileSync(path.join(dataDir, "startup-status.txt"), lines + "\n", "utf8");
  } catch {
    // Ignore status write failures on read-only filesystems
  }
};

const logStartupMessage = (label, err) => {
  const details = err && err.stack ? err.stack : String(err || "");
  const line = `[${new Date().toISOString()}] ${label} (${process.version}):\n${details}\n\n`;
  console.error(line);
  writeStartupStatus("ERROR", `${label}: ${details.split("\n")[0]}`);
  try {
    const dataDir = path.resolve(__dirname, "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.appendFileSync(path.join(dataDir, "startup-error.log"), line, "utf8");
  } catch {
    // Ignore log write failures on read-only filesystems
  }
};

function startFallbackDiagnosticServer(reason) {
  try {
    const http = require("http");
    const rawPort = (process.env.PORT || "").trim();
    const listenTarget = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3000;
    const escaped = String(reason || "Unknown startup error")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const server = http.createServer((_req, res) => {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Server Setup Required</title></head><body style="font-family:system-ui,sans-serif;background:#060D1E;color:#F8FAFC;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;"><div style="max-width:560px;width:100%;background:#0F172A;border:1px solid rgba(251,191,36,.35);border-radius:16px;padding:24px;"><h2 style="margin:0 0 8px;color:#FBBF24;">Node.js Hosting Setup Required</h2><p style="margin:0 0 12px;color:#CBD5E1;font-size:14px;line-height:1.6;">The Node.js process started cleanly, but the application bundle or dependencies could not load:</p><pre style="white-space:pre-wrap;word-break:break-word;background:#020617;border:1px solid rgba(148,163,184,.2);border-radius:10px;padding:12px;color:#FCA5A5;font-size:12px;">${escaped}</pre><p style="margin:12px 0 0;color:#94A3B8;font-size:12px;">In cPanel Setup Node.js App: click <b>Run NPM Install</b> (if <code>node_modules</code> is missing), ensure <code>dist/</code> is uploaded, then click <b>Restart</b>. Full log: <code>data/startup-error.log</code>.</p></div></body></html>`
      );
    });
    server.listen(listenTarget, () => {
      console.error("[FallbackDiagnosticServer] Listening on", listenTarget);
    });
  } catch (err) {
    logStartupMessage("FallbackDiagnosticServerFailed", err);
    process.exit(1);
  }
}

// Prevent silent worker crashes (503) on transient background async errors
if (!process.listenerCount("unhandledRejection")) {
  process.on("unhandledRejection", (reason) => {
    logStartupMessage("UnhandledRejection", reason);
  });
}
if (!process.listenerCount("uncaughtException")) {
  process.on("uncaughtException", (err) => {
    logStartupMessage("UncaughtException", err);
    if (err && (err.code === "EADDRINUSE" || err.code === "EACCES")) {
      process.exit(1);
    }
  });
}

const distDir = path.resolve(__dirname, "dist");
const prebuiltDir = path.resolve(__dirname, "prebuilt");

function isValidBundleDir(dir) {
  try {
    const serverFile = path.join(dir, "server.cjs");
    const indexFile = path.join(dir, "index.html");
    if (!fs.existsSync(serverFile)) {
      return { valid: false, mtimeMs: 0, serverFile };
    }
    const serverStat = fs.statSync(serverFile);
    const indexStat = fs.existsSync(indexFile) ? fs.statSync(indexFile) : serverStat;
    return {
      valid: true,
      mtimeMs: Math.min(serverStat.mtimeMs, indexStat.mtimeMs),
      serverFile,
    };
  } catch {
    return { valid: false, mtimeMs: 0, serverFile: path.join(dir, "server.cjs") };
  }
}

const distCheck = isValidBundleDir(distDir);
const prebuiltCheck = isValidBundleDir(prebuiltDir);

// If an old upload left raw source index.html in the hosting document root alongside prebuilt/ or dist/,
// remove it safely (when src/index.vite.html exists) so LiteSpeed/Apache never serves /src/main.tsx directly.
try {
  const rootIndex = path.join(__dirname, "index.html");
  const viteTemplate = path.join(__dirname, "src", "index.vite.html");
  if ((distCheck.valid || prebuiltCheck.valid) && fs.existsSync(rootIndex) && fs.existsSync(viteTemplate)) {
    const rawHtml = fs.readFileSync(rootIndex, "utf8");
    if (rawHtml.includes("/src/main.tsx")) {
      fs.unlinkSync(rootIndex);
    }
  }
} catch {
  // Ignore filesystem permission issues
}

const candidates = [];
if (distCheck.valid && prebuiltCheck.valid) {
  if (prebuiltCheck.mtimeMs > distCheck.mtimeMs) {
    candidates.push(prebuiltCheck.serverFile, distCheck.serverFile);
  } else {
    candidates.push(distCheck.serverFile, prebuiltCheck.serverFile);
  }
} else if (distCheck.valid) {
  candidates.push(distCheck.serverFile);
} else if (prebuiltCheck.valid) {
  candidates.push(prebuiltCheck.serverFile);
} else {
  const distServer = path.join(distDir, "server.cjs");
  const prebuiltServer = path.join(prebuiltDir, "server.cjs");
  if (fs.existsSync(distServer)) candidates.push(distServer);
  if (fs.existsSync(prebuiltServer)) candidates.push(prebuiltServer);
}

// Fast fallback (~100ms): if someone uploaded raw source without dist/ or prebuilt/,
// bundle ONLY server.ts using esbuild with single-thread LVE caps so CloudLinux never kills it.
if (candidates.length === 0) {
  const esbuildBin = path.join(
    __dirname,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "esbuild.cmd" : "esbuild"
  );
  const serverTs = path.join(__dirname, "server.ts");
  const outServer = path.join(distDir, "server.cjs");
  if (fs.existsSync(esbuildBin) && fs.existsSync(serverTs)) {
    try {
      if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });
      execFileSync(
        esbuildBin,
        [
          "server.ts",
          "--bundle",
          "--platform=node",
          "--target=node18",
          "--format=cjs",
          "--packages=external",
          "--outfile=dist/server.cjs",
        ],
        {
          cwd: __dirname,
          stdio: "inherit",
          timeout: 15000,
          env: {
            ...process.env,
            GOMAXPROCS: "1",
            RAYON_NUM_THREADS: "1",
            TOKIO_WORKER_THREADS: "1",
            UV_THREADPOOL_SIZE: "1",
          },
        }
      );
      if (fs.existsSync(outServer)) {
        candidates.push(outServer);
      }
    } catch (err) {
      logStartupMessage("FastServerCompileFailed", err);
    }
  }
}

let lastBootError =
  "Production build not found at dist/server.cjs or prebuilt/server.cjs. Run `npm install && npm run build`.";

if (candidates.length === 0) {
  logStartupMessage("MissingBuild", lastBootError);
  startFallbackDiagnosticServer(lastBootError);
} else {
  let booted = false;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (!fs.existsSync(candidate)) continue;
    try {
      require(candidate);
      booted = true;
      writeStartupStatus("BOOTED", path.relative(__dirname, candidate));
      break;
    } catch (err) {
      lastBootError = err && err.message ? err.message : String(err);
      logStartupMessage(`BootAttemptFailed(${path.basename(path.dirname(candidate))})`, err);
    }
  }

  if (!booted) {
    startFallbackDiagnosticServer(lastBootError);
  }
}
