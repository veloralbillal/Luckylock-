import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";

import type { IncomingMessage } from "http";

const SESSION_SECRET =
  (process.env.SESSION_SECRET || "").trim() ||
  crypto.randomBytes(32).toString("hex");

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface SessionPayload {
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(userId: string, role: string): string {
  const payload: SessionPayload = {
    uid: userId,
    role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isHttpsRequest(req: Pick<IncomingMessage, "headers"> & { secure?: boolean }): boolean {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return proto === "https";
}

export function setHttpOnlyCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  maxAgeSeconds = 7 * 24 * 60 * 60
): void {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax",
  ];
  res.append("Set-Cookie", parts.join("; "));
}

export function clearHttpOnlyCookie(req: Request, res: Response, name: string): void {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${name}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    isSecure ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax",
  ];
  res.append("Set-Cookie", parts.join("; "));
}

export function isSameOriginRequest(req: IncomingMessage): boolean {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (!origin || origin === "null") return true;
  const rawHost =
    (typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"] : "") ||
    (typeof req.headers.host === "string" ? req.headers.host : "");
  const expectedHost = rawHost.split(",")[0].trim().toLowerCase();
  if (!expectedHost) return true;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

export function generateUniqueTicketCode(existingCodes: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const num = crypto.randomInt(100000, 1000000);
    const code = `LW-${num}`;
    if (!existingCodes.has(code)) {
      existingCodes.add(code);
      return code;
    }
  }
  const fallback = `LW-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  existingCodes.add(fallback);
  return fallback;
}

export function computeDrawSeedHash(
  lotteryId: string,
  ticketNumbers: string[],
  winningTicketNumbers: string[],
  drawnAt: string
): string {
  const payload = JSON.stringify({
    lotteryId,
    ticketCount: ticketNumbers.length,
    ticketsDigest: crypto.createHash("sha256").update([...ticketNumbers].sort().join(",")).digest("hex"),
    winningTicketNumbers,
    drawnAt,
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function generateOtpSecret(): string {
  return crypto.randomBytes(20).toString("hex");
}

function deriveSixDigitOtp(secret: string, counter: number): string {
  const hmac = crypto
    .createHmac("sha256", `${SESSION_SECRET}:${secret}`)
    .update(String(counter))
    .digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function computeTimedOtp(
  secret: string,
  timestampMs = Date.now(),
  periodSeconds = 30
) {
  const periodMs = periodSeconds * 1000;
  const counter = Math.floor(timestampMs / periodMs);
  const nextBoundaryMs = (counter + 1) * periodMs;
  const remainingMs = Math.max(0, nextBoundaryMs - timestampMs);
  const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
  return {
    code: deriveSixDigitOtp(secret, counter),
    counter,
    periodSeconds,
    remainingMs,
    remainingSeconds,
    expiresAt: new Date(nextBoundaryMs).toISOString(),
    serverTime: new Date(timestampMs).toISOString(),
  };
}

export function verifyTimedOtp(
  secret: string,
  candidate: string,
  timestampMs = Date.now(),
  periodSeconds = 30
): boolean {
  const clean = candidate.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(timestampMs / (periodSeconds * 1000));
  for (const drift of [0, -1, 1]) {
    const expected = deriveSixDigitOtp(secret, counter + drift);
    if (
      expected.length === clean.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))
    ) {
      return true;
    }
  }
  return false;
}

export function sanitizeText(input: unknown, maxLength = 500): string {
  if (typeof input !== "string") return "";
  return input.replace(/[<>]/g, "").trim().slice(0, maxLength);
}

export function normalizeIpAddress(rawIp: string | undefined | null): string {
  const candidates = String(rawIp || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s.toLowerCase() !== "unknown");
  let cleaned = candidates[0] || "";
  if (!cleaned) return "127.0.0.1";
  // Strip IPv6 bracket notation [2001:db8::1]:port
  const bracketMatch = cleaned.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketMatch) {
    cleaned = bracketMatch[1];
  } else {
    // Strip IPv4:port suffix e.g. 103.10.20.30:51234
    const ipv4PortMatch = cleaned.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
    if (ipv4PortMatch) {
      cleaned = ipv4PortMatch[1];
    }
  }
  cleaned = cleaned.replace(/^::ffff:/i, "");
  if (!cleaned || cleaned === "::1") return "127.0.0.1";
  return cleaned.slice(0, 64);
}

export function getClientIp(req: Request): string {
  // Rely on Express's trust-proxy-computed req.ip / socket address first to avoid
  // trusting arbitrary client-supplied X-Real-IP / X-Client-IP spoofed headers.
  return normalizeIpAddress(req.ip || req.socket.remoteAddress || "127.0.0.1");
}

// In-memory sliding-window rate limiter with bounded memory pruning & standard headers
interface RateBucketEntry {
  timestamps: number[];
  windowMs: number;
  lastAccess: number;
}

const rateStore = new Map<string, RateBucketEntry>();
const MAX_RATE_STORE_KEYS = 15_000;
let rateCheckCount = 0;

function pruneRateStore(now: number): void {
  for (const [key, entry] of rateStore.entries()) {
    const active = entry.timestamps.filter((ts) => now - ts < entry.windowMs);
    if (active.length === 0 && now - entry.lastAccess > entry.windowMs) {
      rateStore.delete(key);
    } else if (active.length !== entry.timestamps.length) {
      entry.timestamps = active;
    }
  }
  if (rateStore.size > MAX_RATE_STORE_KEYS) {
    const overflow = rateStore.size - MAX_RATE_STORE_KEYS;
    let removed = 0;
    for (const key of rateStore.keys()) {
      rateStore.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

export interface RateLimiterOptions {
  keyFn?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  message?: string;
}

export function createRateLimiter(
  bucket: string,
  maxRequests: number,
  windowMs: number,
  options?: RateLimiterOptions
) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (options?.skip?.(req)) {
      next();
      return;
    }

    const now = Date.now();
    rateCheckCount += 1;
    if (rateCheckCount % 250 === 0 || rateStore.size > MAX_RATE_STORE_KEYS) {
      pruneRateStore(now);
    }

    const identity = options?.keyFn ? options.keyFn(req) : getClientIp(req);
    const key = `${bucket}:${identity}`;
    const existing = rateStore.get(key);
    const history = (existing?.timestamps || []).filter((ts) => now - ts < windowMs);

    const oldestTs = history.length > 0 ? history[0] : now;
    const resetEpochSeconds = Math.ceil((oldestTs + windowMs) / 1000);
    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Reset", String(resetEpochSeconds));

    if (history.length >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        retryAfterSeconds,
        message:
          options?.message ||
          `Too many requests. Please wait ${retryAfterSeconds} second(s) before trying again.`,
      });
      return;
    }

    history.push(now);
    rateStore.set(key, { timestamps: history, windowMs, lastAccess: now });
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxRequests - history.length)));
    next();
  };
}

export function getActiveRateBucketStats(): { activeKeys: number; buckets: Record<string, number> } {
  const now = Date.now();
  const buckets: Record<string, number> = {};
  let activeKeys = 0;
  for (const [key, entry] of rateStore.entries()) {
    const valid = entry.timestamps.filter((ts) => now - ts < entry.windowMs);
    if (valid.length === 0) continue;
    activeKeys += 1;
    const bucketName = key.split(":")[0] || "unknown";
    buckets[bucketName] = (buckets[bucketName] || 0) + 1;
  }
  return { activeKeys, buckets };
}

// CSRF Token store (per-session or client token)
const csrfTokens = new Set<string>();

export function issueCsrfToken(): string {
  const token = crypto.randomBytes(24).toString("hex");
  csrfTokens.add(token);
  if (csrfTokens.size > 5000) {
    const first = csrfTokens.values().next().value;
    if (first) csrfTokens.delete(first);
  }
  return token;
}

export function verifyCsrfMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  if (!isSameOriginRequest(req)) {
    res.status(403).json({
      success: false,
      message: "Cross-origin state-changing request rejected.",
    });
    return;
  }
  const token = req.headers["x-csrf-token"];
  if (typeof token !== "string" || !csrfTokens.has(token)) {
    res.status(403).json({
      success: false,
      message: "Invalid or missing CSRF security token. Please refresh and try again.",
    });
    return;
  }
  next();
}
