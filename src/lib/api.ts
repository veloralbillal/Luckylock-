const TOKEN_KEY = "lw_auth_token";
const DEVICE_FP_KEY = "lw_device_fp_v1";
const DEVICE_COOKIE_KEY = "lw_dev_id";
let inMemoryAuthToken: string | null = null;
let cachedCsrfToken: string | null = null;
let cachedHardwareFingerprint: string | null = null;

try {
  localStorage.removeItem(TOKEN_KEY);
} catch {
  // Ignore storage unavailability
}

function hashFnv32(input: string, seed = 2166136261): string {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "nocanvas";
    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial', sans-serif";
    ctx.fillStyle = "#f60";
    ctx.fillRect(10, 4, 62, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("LW-Shield-Fp#94", 12, 8);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("DeviceLock", 18, 24);
    return hashFnv32(canvas.toDataURL(), 0x811c9dc5);
  } catch {
    return "nocanvas";
  }
}

function getWebglSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl") ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "nogl";
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || "")
      : String(gl.getParameter(gl.VENDOR) || "");
    const renderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "")
      : String(gl.getParameter(gl.RENDERER) || "");
    return hashFnv32(`${vendor}|${renderer}`, 0x9e3779b9);
  } catch {
    return "nogl";
  }
}

export function getClientDeviceFingerprint(): string {
  if (cachedHardwareFingerprint) return cachedHardwareFingerprint;
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const traits = [
      nav.platform || "",
      nav.language || "",
      String(screen.width || 0),
      String(screen.height || 0),
      String(screen.colorDepth || 0),
      String(window.devicePixelRatio || 1),
      String(Intl.DateTimeFormat().resolvedOptions().timeZone || ""),
      String(nav.hardwareConcurrency || 0),
      String(nav.deviceMemory || 0),
      String(nav.maxTouchPoints || 0),
      getCanvasSignature(),
      getWebglSignature(),
    ].join("|");
    const h1 = hashFnv32(traits, 0x811c9dc5);
    const h2 = hashFnv32(traits.split("").reverse().join(""), 0x01000193);
    cachedHardwareFingerprint = `hw_${h1}${h2}`;
    return cachedHardwareFingerprint;
  } catch {
    return "hw_fallback_browser";
  }
}

export function getClientDeviceToken(): string {
  try {
    let token = localStorage.getItem(DEVICE_FP_KEY) || "";
    if (!token && typeof document !== "undefined") {
      const m = document.cookie.match(new RegExp(`(?:^|; )${DEVICE_COOKIE_KEY}=([^;]+)`));
      if (m?.[1]) token = decodeURIComponent(m[1]);
    }
    if (!token || token.length < 12) {
      const randPart =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      token = `dt_${randPart}`;
    }
    localStorage.setItem(DEVICE_FP_KEY, token);
    if (typeof document !== "undefined") {
      document.cookie = `${DEVICE_COOKIE_KEY}=${encodeURIComponent(token)}; path=/; max-age=31536000; SameSite=Lax`;
    }
    return token;
  } catch {
    return "";
  }
}

export function getStoredToken(): string | null {
  return inMemoryAuthToken;
}

export function setStoredToken(token: string | null): void {
  inMemoryAuthToken = token ? token : null;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch("/api/csrf-token", { credentials: "include" });
  const data = await res.json();
  cachedCsrfToken = data.csrfToken;
  return data.csrfToken;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const method = options.method || "GET";
  const timeoutMs = typeof options.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : 25_000;
  const deviceToken = getClientDeviceToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Device-Fingerprint": getClientDeviceFingerprint(),
    ...(deviceToken ? { "X-Device-Token": deviceToken } : {}),
    ...(options.headers || {}),
  };

  const token = getStoredToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = await ensureCsrfToken();
  }

  const normalizedPath =
    path.startsWith("/") && !path.startsWith("/api/") && !path.startsWith("/api?") && path !== "/api"
      ? `/api${path}`
      : path;

  const requestBody =
    typeof options.body === "string"
      ? options.body
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined;

  const runFetchWithTimeout = async () => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(normalizedPath, {
        method,
        headers,
        credentials: "include",
        body: requestBody,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error("Server response timed out. Please check your connection and try again.");
      }
      throw err;
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  };

  let response = await runFetchWithTimeout();

  // If CSRF token expired after server restart, refresh once and retry
  if (response.status === 403 && method !== "GET") {
    const cloned = await response.clone().json().catch(() => null);
    if (cloned?.message?.toLowerCase().includes("csrf")) {
      cachedCsrfToken = null;
      headers["X-CSRF-Token"] = await ensureCsrfToken();
      response = await runFetchWithTimeout();
    }
  }

  const rawText = await response.text().catch(() => "");
  let data: { success?: boolean; message?: string } | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as { success?: boolean; message?: string };
    } catch {
      data = null;
    }
  }

  if (!data) {
    const cleanText = rawText
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
    throw new Error(
      cleanText
        ? `Server returned non-JSON response (HTTP ${response.status}): ${cleanText}`
        : `Unexpected server response (HTTP ${response.status || "network"}).`
    );
  }

  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data as T;
}

export async function uploadBinaryFile<T>(
  path: string,
  file: File,
  extraHeaders: Record<string, string> = {}
): Promise<T> {
  const deviceToken = getClientDeviceToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/octet-stream",
    "X-Device-Fingerprint": getClientDeviceFingerprint(),
    ...(deviceToken ? { "X-Device-Token": deviceToken } : {}),
    "X-CSRF-Token": await ensureCsrfToken(),
    ...extraHeaders,
  };

  const token = getStoredToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const normalizedPath =
    path.startsWith("/") && !path.startsWith("/api/") && !path.startsWith("/api?") && path !== "/api"
      ? `/api${path}`
      : path;

  let response = await fetch(normalizedPath, {
    method: "POST",
    headers,
    credentials: "include",
    body: file,
  });

  if (response.status === 403) {
    const cloned = await response.clone().json().catch(() => null);
    if (cloned?.message?.toLowerCase().includes("csrf")) {
      cachedCsrfToken = null;
      headers["X-CSRF-Token"] = await ensureCsrfToken();
      response = await fetch(normalizedPath, {
        method: "POST",
        headers,
        credentials: "include",
        body: file,
      });
    }
  }

  const rawText = await response.text().catch(() => "");
  let data: { success?: boolean; message?: string } | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as { success?: boolean; message?: string };
    } catch {
      data = null;
    }
  }

  if (!data) {
    const cleanText = rawText
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
    throw new Error(
      cleanText
        ? `Server returned non-JSON response (HTTP ${response.status}): ${cleanText}`
        : `Unexpected server response (HTTP ${response.status || "network"}).`
    );
  }

  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Upload failed (${response.status})`);
  }

  return data as T;
}
