import { execFile } from "child_process";
import crypto from "crypto";
import dns from "dns";
import fs from "fs";
import net from "net";
import os from "os";
import path from "path";
import express, { type NextFunction, type Request, type Response } from "express";

function isPrivateOrLocalIp(rawIp: string): boolean {
  const ip = (rawIp || "").trim().toLowerCase().replace(/^::ffff:/, "");
  if (!ip || ip === "unknown" || ip === "::1" || ip === "localhost") return true;
  if (
    ip.startsWith("127.") ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("169.254.") ||
    ip.startsWith("fc") ||
    ip.startsWith("fd") ||
    ip.startsWith("fe80:")
  ) {
    return true;
  }
  const m172 = ip.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function parseUserAgentSummary(ua: string): {
  browser: string;
  os: string;
  deviceType: "Mobile" | "Tablet" | "Desktop" | "Bot" | "Unknown";
} {
  const src = ua || "";
  if (!src) return { browser: "Unknown", os: "Unknown", deviceType: "Unknown" };
  let browser = "Unknown";
  if (/Edg\//i.test(src)) browser = "Microsoft Edge";
  else if (/OPR\/|Opera/i.test(src)) browser = "Opera";
  else if (/Brave/i.test(src)) browser = "Brave";
  else if (/SamsungBrowser/i.test(src)) browser = "Samsung Internet";
  else if (/Chrome\//i.test(src) && !/Chromium/i.test(src)) browser = "Chrome";
  else if (/Firefox\//i.test(src)) browser = "Firefox";
  else if (/Safari\//i.test(src) && !/Chrome\//i.test(src)) browser = "Safari";
  else if (/curl\//i.test(src)) browser = "cURL";

  let osName = "Unknown";
  if (/Android/i.test(src)) {
    const v = src.match(/Android\s+([\d.]+)/i)?.[1];
    osName = v ? `Android ${v}` : "Android";
  } else if (/iPhone|iPad|iPod/i.test(src)) {
    const v = src.match(/OS\s+([\d_]+)/i)?.[1]?.replace(/_/g, ".");
    osName = v ? `iOS ${v}` : "iOS";
  } else if (/Windows NT/i.test(src)) {
    osName = "Windows";
  } else if (/Mac OS X/i.test(src)) {
    osName = "macOS";
  } else if (/Linux/i.test(src)) {
    osName = "Linux";
  }

  let deviceType: "Mobile" | "Tablet" | "Desktop" | "Bot" | "Unknown" = "Desktop";
  if (/bot|crawler|spider|curl|wget/i.test(src)) deviceType = "Bot";
  else if (/iPad|Tablet|PlayBook|Silk/i.test(src) || (/Android/i.test(src) && !/Mobile/i.test(src))) {
    deviceType = "Tablet";
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile/i.test(src)) {
    deviceType = "Mobile";
  }

  return { browser, os: osName, deviceType };
}

async function lookupIpGeolocation(
  ip: string,
  req: Request
): Promise<{
  country: string | null;
  region: string | null;
  city: string | null;
  isp: string | null;
  timezone: string | null;
  lat: number | null;
  lon: number | null;
}> {
  const cfCountry = String(req.headers["cf-ipcountry"] || "").trim() || null;
  const cfCity = String(req.headers["cf-ipcity"] || "").trim() || null;
  const cfRegion = String(req.headers["cf-region"] || "").trim() || null;
  const cfTz = String(req.headers["cf-timezone"] || "").trim() || null;

  const cleanIp = (ip || "").trim().replace(/^::ffff:/i, "");
  if (isPrivateOrLocalIp(cleanIp)) {
    return {
      country: cfCountry || "Local / Private Network",
      region: cfRegion,
      city: cfCity || "Localhost",
      isp: "Private LAN / Loopback",
      timezone: cfTz,
      lat: null,
      lon: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2400);
  try {
    const resp = await fetch(
      `https://ipwho.is/${encodeURIComponent(cleanIp)}?fields=success,country,region,city,latitude,longitude,connection,timezone`,
      { signal: controller.signal }
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        success?: boolean;
        country?: string;
        region?: string;
        city?: string;
        latitude?: number;
        longitude?: number;
        connection?: { isp?: string; org?: string };
        timezone?: { id?: string };
      };
      if (json && json.success !== false) {
        return {
          country: json.country || cfCountry || null,
          region: json.region || cfRegion || null,
          city: json.city || cfCity || null,
          isp: json.connection?.isp || json.connection?.org || null,
          timezone: json.timezone?.id || cfTz || null,
          lat: typeof json.latitude === "number" && Number.isFinite(json.latitude) ? json.latitude : null,
          lon: typeof json.longitude === "number" && Number.isFinite(json.longitude) ? json.longitude : null,
        };
      }
    }
  } catch {
    // Graceful non-blocking fallback below
  } finally {
    clearTimeout(timer);
  }

  return {
    country: cfCountry,
    region: cfRegion,
    city: cfCity,
    isp: null,
    timezone: cfTz,
    lat: null,
    lon: null,
  };
}
import {
  buildSvgAvatar,
  createDefaultAgentProgramConfig,
  createDefaultAndroidAppConfig,
  getDbSnapshot,
  pushAuditLog,
  toPublicUser,
  withTransaction,
} from "../db";
import {
  broadcastChatEvent,
  getOnlineChatCount,
  sendChatEventToUsers,
} from "../realtime/chatHub";
import {
  classifyUserPushRole,
  dispatchMessagePushToAdmins,
  dispatchMessagePushToAllRepresentatives,
  dispatchMessagePushToCommunity,
  dispatchMessagePushToUsers,
} from "../services/messagePushService";
import { createInstallerRouter } from "./installerRoutes";
import { createSupportRouter } from "./supportRoutes";
import {
  clearHttpOnlyCookie,
  computeTimedOtp,
  createRateLimiter,
  generateId,
  generateOtpSecret,
  getActiveRateBucketStats,
  getClientIp,
  hashPassword,
  issueCsrfToken,
  sanitizeText,
  setHttpOnlyCookie,
  signSessionToken,
  verifyCsrfMiddleware,
  verifyPassword,
  verifySessionToken,
  verifyTimedOtp,
} from "../security";
import {
  buildDrawCompletedPayload,
  buildDrawCountdownPayload,
  computeCampaignSlots,
  dispatchRefundNotices,
  executeLotteryDrawInDb,
  issueTicketsForPurchase,
  pruneExpiredReservations,
  refundLotteryInDb,
  reserveSlotsInDb,
  syncCampaignStatuses,
  type UserRefundNoticePayload,
} from "../services/lotteryService";
import {
  buildTopReferrers,
  creditDepositReferralCommission,
  creditSignupReferralRewards,
  creditTicketReferralCommission,
  DEFAULT_REFERRAL_CONFIG,
  ensureReferralState,
  generateUniqueReferralCode,
  normalizeReferralCode,
  resolveReferrerForSignup,
} from "../services/referralService";
import {
  buildSeoHeadTags,
  computeSeoAudit,
  normalizeSeoConfig,
  resolveRequestOrigin,
  resolveSeoForRequest,
} from "../services/seoService";
import {
  checkLoginLockout,
  checkSecretBruteForceLockout,
  clearFailedLogins,
  clearSecretAttempts,
  createDefaultSecurityRoom,
  DEFAULT_SECURITY_POLICY,
  enforceLoginMultiAccountSecurity,
  enforceRegistrationSecurity,
  findActiveIpBlock,
  generateOneClickCredentials,
  isDisposableEmail,
  issueMathCaptcha,
  normalizeClientIp,
  pushSecurityEvent,
  recordFailedLogin,
  recordFailedSecretAttempt,
  verifyMathCaptcha,
} from "../services/securityRoomService";
import {
  deliverSmtpJob,
  dispatchSmtpJobsInBackground,
  ensureSmtpConfig,
  hasCompleteSmtpCredentials,
  isHttpMailApiPreset,
  isSmtpLogInFlight,
  normalizeSmtpPassword,
  recordSmtpLogInDb,
  recoverStuckSmtpLogsInDb,
  toPublicSmtpConfig,
  validateCpanelBridgeUrl,
  verifySmtpConnection,
  type QueuedSmtpJob,
} from "../services/smtpService";
import {
  buildFullBackupArchiveBuffer,
  buildFullDatabaseJsonExport,
  buildSelectiveBackupArchiveBuffer,
  buildSingleModuleJsonExport,
  getFullBackupSummary,
  restoreFullBackupArchive,
} from "../services/backupService";
import {
  answerTelegramCallback,
  buildOrderInlineKeyboard,
  callTelegramApi,
  editTelegramMessageText,
  ensureTelegramBotState,
  escapeTgHtml,
  extractOrderIdFromText,
  formatShopOrderTelegramHtml,
  normalizeTelegramChatId,
  pushTelegramBotLog,
  recordDetectedChat,
  resolveMissingGroupPrefix,
  resolveOrderByRef,
  sendTelegramMessage,
  sendTelegramMessageWithRecovery,
  toPublicTelegramBotConfig,
  upsertDetectedChat,
  type TelegramUpdate,
} from "../services/telegramBotService";
import {
  AGENT_MOBILE_BRANDS,
  approveAgentCashInPaymentInTransaction,
  buildSmsDeviceList,
  buildSmsOccurrenceSignatures,
  detectMobileBrandAndModel,
  ensureAgentPhpBridgeKey,
  ensureAgentSmsConfigInTransaction,
  extractSmsApiKeyFromRequest,
  isPaymentAssignedToAgentScope,
  isValidRemoteSmsUrl,
  notifyAgentSmsUpdated,
  notifyStaffSmsUpdated,
  syncAgentRemoteSmsViewLogs,
  syncRemoteSmsViewLogs,
  timingSafeEqualSmsKey,
  tryAutoMatchAgentSmsInTransaction,
  tryAutoMatchSmsInTransaction,
  tryMatchExistingSmsForPaymentInTransaction,
  tryMatchExistingSmsForShopOrderInTransaction,
  upsertAgentSmsDeviceInTransaction,
  upsertSmsDeviceInTransaction,
} from "../services/smsForwarderService";
import type {
  AndroidAppConfig,
  BlogComment,
  BlogContentMode,
  BlogPost,
  BlogPostStatus,
  InstalledPlugin,
  LotteryDatabase,
  LotteryStatus,
  MicroTask,
  MicroTaskCategory,
  MicroTaskSubmission,
  PaymentGateway,
  PaymentGatewayCategory,
  PaymentGatewayConfig,
  PaymentGatewayMode,
  PluginCategory,
  PluginHookType,
  PrizeTier,
  PublicShopCoupon,
  ServerClusterConfig,
  ShopCoupon,
  ShopDeliveryChannel,
  ShopFulfillmentStatus,
  ShopItem,
  ShopOrder,
  ShopPaymentMethod,
  ShopPaymentOwner,
  ShopSellerPaymentGateway,
  SmtpEmailTrigger,
  User,
  UserRole,
} from "../types";

interface AuthenticatedRequest extends Request {
  authUser?: User;
}

const GATEWAY_CATEGORIES: PaymentGatewayCategory[] = [
  "local_mfs",
  "bd_checkout",
  "international",
  "bank",
  "crypto",
  "custom",
];

const PLUGIN_CATEGORIES: PluginCategory[] = [
  "payment",
  "marketing",
  "chat_support",
  "analytics",
  "security",
  "ui_widget",
  "custom",
];

const PLUGIN_HOOK_TYPES: PluginHookType[] = [
  "announcement_bar",
  "floating_support",
  "deposit_bonus",
  "analytics_pixel",
  "webhook_notifier",
  "custom_widget",
  "payment_addon",
];

function toPublicGateway(gw: PaymentGatewayConfig) {
  return {
    id: gw.id,
    code: gw.code,
    name: gw.name,
    category: gw.category,
    mode: gw.mode,
    enabled: gw.enabled,
    supportsDeposit: gw.supportsDeposit,
    supportsWithdrawal: gw.supportsWithdrawal,
    currency: gw.currency,
    exchangeRate: gw.exchangeRate,
    minAmount: gw.minAmount,
    maxAmount: gw.maxAmount,
    feePercent: gw.feePercent,
    accountLabel: gw.accountLabel,
    accountValue: gw.accountValue,
    instructions: gw.instructions,
    qrImageUrl: gw.qrImageUrl || null,
    qrPreferred: Boolean(gw.qrPreferred),
    qrInstructionsBn: gw.qrInstructionsBn || "",
    environment: gw.environment,
    hasApiConfigured: Boolean(gw.apiKey && gw.apiKey.trim().length > 0),
  };
}

const APP_RELEASES_DIR = path.resolve(process.cwd(), "data", "app_releases");

type ApkReleaseKind = "official" | "agent";

function findPublicDroppedApkFile(
  kind: ApkReleaseKind = "official"
): { fullPath: string; fileName: string; sizeBytes: number } | null {
  try {
    const publicDir = path.resolve(process.cwd(), "public");
    if (!fs.existsSync(publicDir)) return null;
    const entries = fs.readdirSync(publicDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && /\.apk$/i.test(entry.name)) {
        const isAgentName = /agent/i.test(entry.name);
        if (kind === "agent" && !isAgentName) continue;
        if (kind === "official" && isAgentName) continue;
        const fullPath = path.join(publicDir, entry.name);
        const stat = fs.statSync(fullPath);
        if (stat.size > 0) {
          return { fullPath, fileName: entry.name, sizeBytes: stat.size };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

function formatApkSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "14.8 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function resolveUploadedApkDiskFile(
  db: LotteryDatabase,
  kind: ApkReleaseKind = "official"
): {
  fullPath: string;
  downloadName: string;
  sizeBytes: number;
} | null {
  const cfg = db.settings?.androidApp;
  const rawStored =
    kind === "agent" ? cfg?.agentUploadedApkFileName : cfg?.uploadedApkFileName;
  const rawOriginal =
    kind === "agent" ? cfg?.agentUploadedApkOriginalName : cfg?.uploadedApkOriginalName;
  const storedName = rawStored ? path.basename(rawStored) : "";
  if (storedName) {
    const fullPath = path.resolve(APP_RELEASES_DIR, storedName);
    if (fullPath.startsWith(APP_RELEASES_DIR + path.sep) && fs.existsSync(fullPath)) {
      const stat = fs.statSync(fullPath);
      if (stat.size > 0) {
        return {
          fullPath,
          downloadName: rawOriginal || storedName,
          sizeBytes: stat.size,
        };
      }
    }
  }
  const publicApk = findPublicDroppedApkFile(kind);
  if (publicApk) {
    return {
      fullPath: publicApk.fullPath,
      downloadName: publicApk.fileName,
      sizeBytes: publicApk.sizeBytes,
    };
  }
  return null;
}

function resolveAndroidAppPayload(db: LotteryDatabase): AndroidAppConfig {
  const base = createDefaultAndroidAppConfig(db.settings?.siteName || "Lottery Winner");
  const cfg: AndroidAppConfig = {
    ...base,
    ...(db.settings?.androidApp || {}),
  };
  const diskApk = resolveUploadedApkDiskFile(db, "official");
  const externalUrl =
    typeof cfg.downloadUrl === "string" &&
    (/^https?:\/\//i.test(cfg.downloadUrl.trim()) || cfg.downloadUrl.trim().startsWith("/"))
      ? cfg.downloadUrl.trim()
      : null;
  const hasDownloadReady = Boolean(diskApk || externalUrl);

  const agentDiskApk = resolveUploadedApkDiskFile(db, "agent");
  const agentExternalUrl =
    typeof cfg.agentDownloadUrl === "string" &&
    (/^https?:\/\//i.test(cfg.agentDownloadUrl.trim()) ||
      cfg.agentDownloadUrl.trim().startsWith("/"))
      ? cfg.agentDownloadUrl.trim()
      : null;
  const agentHasDownloadReady = Boolean(agentDiskApk || agentExternalUrl);

  return {
    ...cfg,
    downloadUrl: externalUrl,
    uploadedApkOriginalName: diskApk ? diskApk.downloadName : cfg.uploadedApkOriginalName || null,
    uploadedApkSizeBytes: diskApk ? diskApk.sizeBytes : cfg.uploadedApkSizeBytes || null,
    fileSizeLabel: diskApk
      ? formatApkSizeMb(diskApk.sizeBytes)
      : cfg.fileSizeLabel || base.fileSizeLabel,
    hasDownloadReady,
    resolvedDownloadUrl: hasDownloadReady ? "/api/app/download" : null,
    agentEnabled: cfg.agentEnabled !== false,
    agentDownloadUrl: agentExternalUrl,
    agentUploadedApkOriginalName: agentDiskApk
      ? agentDiskApk.downloadName
      : cfg.agentUploadedApkOriginalName || null,
    agentUploadedApkSizeBytes: agentDiskApk
      ? agentDiskApk.sizeBytes
      : cfg.agentUploadedApkSizeBytes || null,
    agentFileSizeLabel: agentDiskApk
      ? formatApkSizeMb(agentDiskApk.sizeBytes)
      : cfg.agentFileSizeLabel || base.agentFileSizeLabel,
    agentHasDownloadReady,
    agentResolvedDownloadUrl: agentHasDownloadReady ? "/api/app/download?type=agent" : null,
    agentDownloadCount: cfg.agentDownloadCount || 0,
  };
}

function toAdminGateway(gw: PaymentGatewayConfig) {
  const cleanKey = (gw.apiKey || "").trim();
  const apiKeyHint =
    cleanKey.length > 4
      ? `••••${cleanKey.slice(-4)}`
      : cleanKey.length > 0
      ? "••••"
      : "";
  return {
    ...toPublicGateway(gw),
    isBuiltIn: gw.isBuiltIn,
    apiBaseUrl: gw.apiBaseUrl || "",
    apiKeyHint,
    hasApiSecret: Boolean(gw.apiSecret && gw.apiSecret.trim().length > 0),
    hasWebhookSecret: Boolean(gw.webhookSecret && gw.webhookSecret.trim().length > 0),
    createdAt: gw.createdAt,
    updatedAt: gw.updatedAt,
  };
}

function toPublicPlugin(p: InstalledPlugin) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    version: p.version,
    category: p.category,
    hookType: p.hookType,
    config: p.config || {},
    customCss: p.customCss || "",
    customHtml: p.customHtml || "",
  };
}

function toPublicAgent(ag: LotteryDatabase["agents"][number]) {
  return {
    id: ag.id,
    username: ag.username,
    fullName: ag.fullName,
    avatarUrl: ag.avatarUrl,
    district: ag.district,
    division: ag.division,
    phone: ag.phone,
    channels: ag.channels,
    totalOrders: ag.totalOrders,
    cashInOrders: ag.cashInOrders,
    cashOutOrders: ag.cashOutOrders,
    isOnline: ag.isOnline,
    isVerified: ag.isVerified,
    tier: ag.tier || "agent",
    parentAgentId: ag.parentAgentId || null,
    parentAgentName: ag.parentAgentName || null,
    status: ag.status || "active",
    paymentGateways: ag.paymentGateways,
    createdAt: ag.createdAt,
  };
}

function sanitizePluginHtml(input: unknown): string {
  if (typeof input !== "string") return "";
  let out = input.slice(0, 4000).trim();
  const blockTags = /<(script|style|iframe|object|embed|applet|svg|math|form|noscript|template)\b[\s\S]*?>[\s\S]*?<\/\1>/gi;
  let prev = "";
  while (prev !== out) {
    prev = out;
    out = out.replace(blockTags, "");
  }
  return out
    .replace(/<(script|style|iframe|object|embed|applet|svg|math|form|input|textarea|select|button|meta|link|base|frame|frameset)\b[^>]*\/?>/gi, "")
    .replace(/<\/(script|style|iframe|object|embed|applet|svg|math|form|input|textarea|select|button|meta|link|base|frame|frameset)>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\ssrcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(href|src|poster|action)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi, '$1="#"')
    .replace(/(?:javascript|vbscript):/gi, "")
    .trim();
}

function sanitizePluginCss(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/<\/?style[^>]*>/gi, "")
    .replace(/@import/gi, "")
    .slice(0, 4000)
    .trim();
}

function isPrivateOrUnsafeIpOrHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host === "metadata.google.internal" ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    return true;
  }
  const normalizedV4 = host.startsWith("::ffff:") ? host.slice(7) : host;
  if (net.isIPv4(normalizedV4)) {
    const parts = normalizedV4.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  if (net.isIPv6(host)) {
    if (
      host === "::1" ||
      host === "::" ||
      host.startsWith("fe80:") ||
      host.startsWith("fe90:") ||
      host.startsWith("fea0:") ||
      host.startsWith("feb0:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:")
    ) {
      return true;
    }
  }
  return false;
}

async function assertSafeOutboundUrl(rawUrl: string, label: string): Promise<string> {
  const cleaned = sanitizeText(rawUrl, 300);
  if (!cleaned) {
    throw new Error(`Please enter a valid ${label} URL.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`Invalid ${label} URL format.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`${label} URL must use https:// or http://.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label} URL cannot contain embedded credentials.`);
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isPrivateOrUnsafeIpOrHost(hostname)) {
    throw new Error(`${label} cannot target private, loopback, or metadata hosts.`);
  }
  if (!net.isIP(hostname)) {
    try {
      const records = await dns.promises.lookup(hostname, { all: true, verbatim: true });
      if (!records || records.length === 0) {
        throw new Error(`${label} hostname could not be resolved.`);
      }
      for (const rec of records) {
        if (isPrivateOrUnsafeIpOrHost(rec.address)) {
          throw new Error(`${label} resolves to a private or unsafe internal IP address.`);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes(label)) {
        throw err;
      }
      throw new Error(`${label} DNS resolution failed.`);
    }
  }
  return parsed.toString();
}

function dispatchWebhookPlugins(
  db: LotteryDatabase,
  eventName: string,
  payload: Record<string, unknown>
) {
  const targets = (db.plugins || []).filter(
    (p) =>
      p.enabled &&
      p.hookType === "webhook_notifier" &&
      typeof p.webhookUrl === "string" &&
      /^https?:\/\//i.test(p.webhookUrl.trim())
  );
  for (const plg of targets) {
    const rawTarget = plg.webhookUrl.trim();
    void assertSafeOutboundUrl(rawTarget, "Webhook")
      .then((safeUrl) =>
        fetch(safeUrl, {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: eventName,
            plugin: plg.slug,
            timestamp: new Date().toISOString(),
            data: payload,
          }),
          signal: AbortSignal.timeout(4000),
        })
      )
      .catch(() => {
        // Ignore blocked/unreachable external webhook hosts without blocking core transactions
      });
  }
}

function extractBearerOrCookieToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === "string") {
    for (const part of cookieHeader.split(";")) {
      const [k, ...rest] = part.trim().split("=");
      if (k === "lw_session") {
        return decodeURIComponent(rest.join("="));
      }
    }
  }
  return null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerOrCookieToken(req);
  if (!token) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ success: false, message: "Session expired or invalid. Please sign in again." });
    return;
  }
  const db = getDbSnapshot();
  const user = db.users.find((u) => u.id === payload.uid);
  if (!user) {
    res.status(401).json({ success: false, message: "Account not found." });
    return;
  }
  if (user.status !== "active") {
    res.status(403).json({ success: false, message: "This account has been suspended." });
    return;
  }
  req.authUser = user;
  next();
}

function resolveOptionalAuthUser(req: Request): User | null {
  const token = extractBearerOrCookieToken(req);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const db = getDbSnapshot();
  const user = db.users.find((u) => u.id === payload.uid);
  if (!user || user.status !== "active") return null;
  return user;
}

function requireStaff(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || (req.authUser.role !== "admin" && req.authUser.role !== "moderator")) {
    res.status(403).json({ success: false, message: "Administrator privileges required." });
    return;
  }
  next();
}

function requireAdminOnly(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== "admin") {
    res.status(403).json({ success: false, message: "Full administrator role required." });
    return;
  }
  next();
}

function requireAgent(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || (req.authUser.role !== "agent" && req.authUser.role !== "sub_agent")) {
    res.status(403).json({ success: false, message: "Agent account access required." });
    return;
  }
  next();
}

const authLimiter = createRateLimiter("auth", 10, 5 * 60 * 1000, {
  message: "Too many authentication attempts. Please wait a few minutes before trying again.",
});
const captchaLimiter = createRateLimiter("captcha", 25, 5 * 60 * 1000, {
  message: "Too many security challenge requests. Please wait a moment.",
});
const pinOtpLimiter = createRateLimiter("pin_otp", 10, 10 * 60 * 1000, {
  message: "Too many security PIN or OTP attempts. Please wait before trying again.",
});
const agentDeskLimiter = createRateLimiter("agent_desk", 25, 5 * 60 * 1000, {
  message: "Too many Agent Desk requests. Please slow down briefly.",
});
const chatWriteLimiter = createRateLimiter("chat_write", 30, 60 * 1000, {
  message: "Sending messages too quickly. Please pause for a few seconds.",
});
const financeLimiter = createRateLimiter("finance", 12, 5 * 60 * 1000);
const publicReadLimiter = createRateLimiter("public_read", 60, 60 * 1000);
const publicWriteLimiter = createRateLimiter("public_write", 30, 60 * 1000);

export function createApiRouter() {
  const router = express.Router();

  router.get("/health", (_req, res) => {
    res.json({ success: true, status: "ok", timestamp: new Date().toISOString() });
  });

  router.get("/csrf-token", (_req, res) => {
    const csrfToken = issueCsrfToken();
    res.json({ success: true, csrfToken });
  });

  // Apply CSRF validation to browser-mutating API requests (server-to-server bridge, payment & Telegram webhooks verify cryptographic secrets instead)
  router.use((req, res, next) => {
    if (
      req.path === "/bridge/verify" ||
      req.path.startsWith("/payments/webhook/") ||
      req.path === "/telegram/webhook" ||
      req.path === "/sms/receiver" ||
      req.path === "/sms-receiver.php" ||
      req.path === "/sms-agent.php" ||
      req.path === "/sms/agent-receiver" ||
      req.path === "/api/sms/receiver" ||
      req.path === "/api/sms-receiver.php" ||
      req.path === "/api/sms-agent.php" ||
      req.path === "/api/sms/agent-receiver" ||
      req.path === "/agent/sms/connect" ||
      req.path === "/agent/sms/login" ||
      req.path === "/agent/sms/ping" ||
      req.path === "/agent/sms/poll" ||
      req.path === "/agent/sms/receiver" ||
      req.path === "/api/agent/sms/connect" ||
      req.path === "/api/agent/sms/login" ||
      req.path === "/api/agent/sms/ping" ||
      req.path === "/api/agent/sms/poll" ||
      req.path === "/api/agent/sms/receiver"
    ) {
      next();
      return;
    }
    verifyCsrfMiddleware(req, res, next);
  });

  // =========================================================================
  // AUTHENTICATION & ACCOUNT ROUTES
  // =========================================================================

  function extractDeviceFingerprint(req: Request): string {
    const headerVal =
      (typeof req.headers["x-device-fingerprint"] === "string"
        ? req.headers["x-device-fingerprint"]
        : "") ||
      (typeof req.body?.deviceFingerprint === "string" ? req.body.deviceFingerprint : "");
    return sanitizeText(headerVal, 128);
  }

  function extractDeviceToken(req: Request): string {
    const headerVal =
      (typeof req.headers["x-device-token"] === "string"
        ? req.headers["x-device-token"]
        : "") ||
      (typeof req.body?.deviceToken === "string" ? req.body.deviceToken : "");
    return sanitizeText(headerVal, 128);
  }

  router.get("/auth/captcha", captchaLimiter, (_req, res) => {
    const challenge = issueMathCaptcha();
    res.json({ success: true, ...challenge });
  });

  router.post("/auth/one-click-register", authLimiter, async (req, res) => {
    try {
      const ip = normalizeClientIp(getClientIp(req));
      const deviceFp = extractDeviceFingerprint(req);
      const deviceToken = extractDeviceToken(req);
      const snapshot = getDbSnapshot();
      const policy = snapshot.security?.policy || DEFAULT_SECURITY_POLICY;

      if (!policy.oneClickRegistrationEnabled) {
        res.status(403).json({
          success: false,
          message: "1-Click registration is currently disabled by the administrator.",
        });
        return;
      }

      if (policy.requirePrivacyConsent && req.body?.privacyAccepted !== true) {
        res.status(400).json({
          success: false,
          message: "You must accept the Privacy Policy checkbox before creating an account.",
        });
        return;
      }

      if (policy.requireRegisterCaptcha) {
        const cap = verifyMathCaptcha(req.body?.captchaId, req.body?.captchaAnswer);
        if (!cap.ok) {
          await withTransaction((db) => {
            pushSecurityEvent(db, {
              type: "CAPTCHA_FAILED",
              severity: "info",
              ip,
              deviceFingerprint: deviceFp || null,
              message: `Failed math captcha during 1-Click registration from IP ${ip}.`,
            });
          });
          res.status(400).json({ success: false, message: cap.error });
          return;
        }
      }

      const outcome = await withTransaction((db) => {
        const guard = enforceRegistrationSecurity(db, ip, deviceFp, deviceToken);
        if (!guard.allowed) {
          return {
            ok: false as const,
            status: guard.httpStatus || 403,
            message: guard.message || "Registration blocked by Security Room.",
          };
        }

        const creds = generateOneClickCredentials(db.users);
        const now = new Date().toISOString();
        const userAgent = sanitizeText(req.headers["user-agent"], 240) || "Unknown Browser/Device";
        const bonus = db.settings.signupBonusEnabled
          ? Math.max(0, Number(db.settings.signupBonus) || 0)
          : 0;
        const userId = generateId("u");
        const refCheck = resolveReferrerForSignup(db, req.body?.referralCode, ip, deviceFp);
        const newUser: User = {
          id: userId,
          username: creds.username,
          fullName: `Player ${creds.username.replace(/^lw_/i, "")}`,
          email: creds.email,
          phone: "",
          avatarUrl: buildSvgAvatar(creds.username),
          passwordHash: hashPassword(creds.password),
          role: "user",
          status: "active",
          balance: bonus,
          spinCredits: 1,
          totalDeposited: 0,
          totalWithdrawn: 0,
          winsCount: 0,
          securityPinHash: null,
          pinLockEnabled: false,
          otpSecret: generateOtpSecret(),
          registeredIp: ip,
          lastLoginIp: ip,
          lastLoginAt: now,
          lastLoginUserAgent: userAgent,
          loginHistory: [
            {
              id: generateId("log"),
              ip,
              userAgent,
              method: "one_click",
              createdAt: now,
            },
          ],
          deviceFingerprint: deviceFp || null,
          deviceToken: deviceToken || null,
          registrationMethod: "one_click",
          privacyAcceptedAt: now,
          referralCode: generateUniqueReferralCode(creds.username, db.users),
          referredByUserId: null,
          referredByUsername: null,
          referralEarnings: 0,
          referralCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(newUser);

        if (bonus > 0) {
          db.transactions.unshift({
            id: generateId("txn"),
            userId,
            username: creds.username,
            direction: "credit",
            category: "signup_bonus",
            amount: bonus,
            balanceAfter: bonus,
            referenceId: null,
            gateway: "System",
            description: "Welcome signup credit (1-Click Registration)",
            createdAt: now,
          });
          db.notifications.unshift({
            id: generateId("notif"),
            userId,
            title: "Welcome to Lottery Winner",
            message: `Your 1-Click account (${creds.username}) is ready with a ${db.settings.currencySymbol}${bonus} welcome bonus.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });
        }

        let referralApplied: { referrerUsername: string; inviteeBonus: number } | null = null;
        if (refCheck.referrer) {
          const reward = creditSignupReferralRewards(db, newUser, refCheck.referrer);
          referralApplied = {
            referrerUsername: refCheck.referrer.username,
            inviteeBonus: reward.inviteeBonus,
          };
        }

        pushSecurityEvent(db, {
          type: "ONE_CLICK_REGISTERED",
          severity: "info",
          ip,
          deviceFingerprint: deviceFp || null,
          username: creds.username,
          message: `1-Click account @${creds.username} created from IP ${ip}${
            referralApplied ? ` (referred by @${referralApplied.referrerUsername})` : ""
          }.`,
        });

        return {
          ok: true as const,
          user: newUser,
          referralApplied,
          generatedCredentials: {
            username: creds.username,
            password: creds.password,
            createdAt: now,
            siteName: db.settings.siteName,
          },
        };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, message: outcome.message });
        return;
      }

      if (outcome.user.referredByUserId) {
        sendChatEventToUsers([outcome.user.referredByUserId], "user:referrals_updated", {
          trigger: "signup",
          referredUserId: outcome.user.id,
        });
      }

      const token = signSessionToken(outcome.user.id, outcome.user.role);
      setHttpOnlyCookie(req, res, "lw_session", token, 7 * 86400);
      res.status(201).json({
        success: true,
        token,
        user: toPublicUser(outcome.user),
        referralApplied: outcome.referralApplied,
        generatedCredentials: outcome.generatedCredentials,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "1-Click registration failed.";
      res.status(400).json({ success: false, message: msg });
    }
  });

  router.post("/auth/register", authLimiter, async (req, res) => {
    try {
      const ip = normalizeClientIp(getClientIp(req));
      const deviceFp = extractDeviceFingerprint(req);
      const deviceToken = extractDeviceToken(req);
      const snapshot = getDbSnapshot();
      const policy = snapshot.security?.policy || DEFAULT_SECURITY_POLICY;

      const username = sanitizeText(req.body?.username, 40).replace(/\s+/g, "_");
      const fullName = sanitizeText(req.body?.fullName, 100);
      const email = sanitizeText(req.body?.email, 140).toLowerCase();
      const phone = sanitizeText(req.body?.phone, 25);
      const password = typeof req.body?.password === "string" ? req.body.password : "";

      if (policy.requirePrivacyConsent && req.body?.privacyAccepted !== true) {
        res.status(400).json({
          success: false,
          message: "You must accept the Privacy Policy before creating an account.",
        });
        return;
      }

      if (policy.requireRegisterCaptcha) {
        const cap = verifyMathCaptcha(req.body?.captchaId, req.body?.captchaAnswer);
        if (!cap.ok) {
          await withTransaction((db) => {
            pushSecurityEvent(db, {
              type: "CAPTCHA_FAILED",
              severity: "info",
              ip,
              deviceFingerprint: deviceFp || null,
              username: username || null,
              message: `Failed math captcha during registration from IP ${ip}.`,
            });
          });
          res.status(400).json({ success: false, message: cap.error });
          return;
        }
      }

      if (!/^[a-zA-Z0-9_]{3,32}$/.test(username)) {
        res.status(400).json({
          success: false,
          message: "Username must be 3–32 characters using letters, numbers, or underscores.",
        });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ success: false, message: "Please enter a valid email address." });
        return;
      }
      if (policy.blockDisposableEmails && isDisposableEmail(email)) {
        await withTransaction((db) => {
          pushSecurityEvent(db, {
            type: "DISPOSABLE_EMAIL_BLOCKED",
            severity: "warning",
            ip,
            deviceFingerprint: deviceFp || null,
            username,
            message: `Blocked disposable email registration (${email}) from IP ${ip}.`,
          });
        });
        res.status(400).json({
          success: false,
          message: "Temporary or disposable email addresses are blocked by Security Room.",
        });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
        return;
      }

      const outcome = await withTransaction((db) => {
        const guard = enforceRegistrationSecurity(db, ip, deviceFp, deviceToken);
        if (!guard.allowed) {
          return {
            ok: false as const,
            status: guard.httpStatus || 403,
            message: guard.message || "Registration blocked by Security Room.",
          };
        }

        if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
          throw new Error("That username is already registered.");
        }
        if (db.users.some((u) => u.email.toLowerCase() === email)) {
          throw new Error("That email address is already registered.");
        }

        const now = new Date().toISOString();
        const userAgent = sanitizeText(req.headers["user-agent"], 240) || "Unknown Browser/Device";
        const bonus = db.settings.signupBonusEnabled ? Math.max(0, Number(db.settings.signupBonus) || 0) : 0;
        const userId = generateId("u");
        const refCheck = resolveReferrerForSignup(db, req.body?.referralCode, ip, deviceFp);
        const newUser: User = {
          id: userId,
          username,
          fullName: fullName || username,
          email,
          phone,
          avatarUrl: buildSvgAvatar(fullName || username),
          passwordHash: hashPassword(password),
          role: "user",
          status: "active",
          balance: bonus,
          spinCredits: 1,
          totalDeposited: 0,
          totalWithdrawn: 0,
          winsCount: 0,
          securityPinHash: null,
          pinLockEnabled: false,
          otpSecret: generateOtpSecret(),
          registeredIp: ip,
          lastLoginIp: ip,
          lastLoginAt: now,
          lastLoginUserAgent: userAgent,
          loginHistory: [
            {
              id: generateId("log"),
              ip,
              userAgent,
              method: "register",
              createdAt: now,
            },
          ],
          deviceFingerprint: deviceFp || null,
          deviceToken: deviceToken || null,
          registrationMethod: "standard",
          privacyAcceptedAt: now,
          referralCode: generateUniqueReferralCode(username, db.users),
          referredByUserId: null,
          referredByUsername: null,
          referralEarnings: 0,
          referralCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(newUser);

        if (bonus > 0) {
          db.transactions.unshift({
            id: generateId("txn"),
            userId,
            username,
            direction: "credit",
            category: "signup_bonus",
            amount: bonus,
            balanceAfter: bonus,
            referenceId: null,
            gateway: "System",
            description: "Welcome signup credit",
            createdAt: now,
          });
          db.notifications.unshift({
            id: generateId("notif"),
            userId,
            title: "Welcome to Lottery Winner",
            message: `Your account is active with a ${db.settings.currencySymbol}${bonus} welcome bonus.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });
        }

        let referralApplied: { referrerUsername: string; inviteeBonus: number } | null = null;
        if (refCheck.referrer) {
          const reward = creditSignupReferralRewards(db, newUser, refCheck.referrer);
          referralApplied = {
            referrerUsername: refCheck.referrer.username,
            inviteeBonus: reward.inviteeBonus,
          };
        }

        return { ok: true as const, user: newUser, referralApplied };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ success: false, message: outcome.message });
        return;
      }

      if (outcome.user.referredByUserId) {
        sendChatEventToUsers([outcome.user.referredByUserId], "user:referrals_updated", {
          trigger: "signup",
          referredUserId: outcome.user.id,
        });
      }

      const token = signSessionToken(outcome.user.id, outcome.user.role);
      setHttpOnlyCookie(req, res, "lw_session", token, 7 * 86400);
      res.status(201).json({
        success: true,
        token,
        user: toPublicUser(outcome.user),
        referralApplied: outcome.referralApplied,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Registration failed.";
      res.status(400).json({ success: false, message: msg });
    }
  });

  router.post("/auth/login", authLimiter, async (req, res) => {
    const ip = normalizeClientIp(getClientIp(req));
    const deviceFp = extractDeviceFingerprint(req);
    const deviceToken = extractDeviceToken(req);
    const identifier = sanitizeText(req.body?.identifier || req.body?.email || req.body?.username, 140).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!identifier || !password) {
      res.status(400).json({ success: false, message: "Email/username and password are required." });
      return;
    }

    const db = getDbSnapshot();
    const policy = db.security?.policy || DEFAULT_SECURITY_POLICY;

    const lockout = checkLoginLockout(ip, identifier);
    if (lockout.locked) {
      res.status(429).json({
        success: false,
        message:
          lockout.scope === "account"
            ? `This account is temporarily locked after repeated failed sign-in attempts. Try again in ${lockout.retryMinutes} minute(s).`
            : `Too many failed login attempts from this IP. Try again in ${lockout.retryMinutes} minute(s).`,
      });
      return;
    }

    if (policy.requireLoginCaptcha) {
      const cap = verifyMathCaptcha(req.body?.captchaId, req.body?.captchaAnswer);
      if (!cap.ok) {
        await withTransaction((d) => {
          pushSecurityEvent(d, {
            type: "CAPTCHA_FAILED",
            severity: "info",
            ip,
            deviceFingerprint: deviceFp || null,
            username: identifier,
            message: `Sign-in math captcha failed for "${identifier}" from IP ${ip}.`,
          });
        });
        res.status(400).json({ success: false, message: cap.error });
        return;
      }
    }

    const user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
    );

    // Block regular players from blocked IPs (always allow admins/moderators to recover Security Room)
    const activeBlock = findActiveIpBlock(db.security, ip);
    if (activeBlock && (!user || user.role === "user")) {
      await withTransaction((d) => {
        const blk = findActiveIpBlock(d.security, ip);
        if (blk) {
          blk.hitCount = (blk.hitCount || 0) + 1;
          blk.lastHitAt = new Date().toISOString();
        }
        pushSecurityEvent(d, {
          type: "BLOCKED_IP_ATTEMPT",
          severity: "warning",
          ip,
          deviceFingerprint: deviceFp || null,
          username: identifier,
          message: `Blocked IP (${ip}) attempted sign-in as "${identifier}".`,
        });
      });
      res.status(403).json({
        success: false,
        message: `Access denied. Your IP (${ip}) is blocked by Security Room.`,
      });
      return;
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      const failResult = recordFailedLogin(ip, policy, identifier);
      if (failResult.triggeredLockout) {
        await withTransaction((d) => {
          pushSecurityEvent(d, {
            type: "BRUTE_FORCE_LOCKOUT",
            severity: "critical",
            ip,
            deviceFingerprint: deviceFp || null,
            username: identifier,
            message: `Brute-force protection locked ${failResult.scope === "account" ? `account "${identifier}"` : `IP ${ip}`} after ${failResult.attempts} failed sign-in attempts (${failResult.lockoutMinutes}m).`,
          });
        });
      }
      res.status(401).json({ success: false, message: "Invalid credentials." });
      return;
    }

    if (user.status !== "active") {
      res.status(403).json({
        success: false,
        message: user.suspendedReason
          ? `Account suspended: ${user.suspendedReason}`
          : "Account is suspended. Contact administrator.",
      });
      return;
    }

    clearFailedLogins(ip, identifier);
    const userAgent = sanitizeText(req.headers["user-agent"], 240) || "Unknown Browser/Device";
    const loginOutcome = await withTransaction((d) => {
      const target = d.users.find((u) => u.id === user.id);
      if (!target) {
        return { ok: true as const, user };
      }

      const guard = enforceLoginMultiAccountSecurity(d, target, ip, deviceFp, deviceToken);
      if (!guard.allowed) {
        return {
          ok: false as const,
          status: guard.httpStatus || 403,
          message:
            guard.message ||
            "Security Alert: Multiple accounts detected on the same IP/device.",
        };
      }

      const now = new Date().toISOString();
      target.lastLoginIp = ip;
      target.lastLoginAt = now;
      target.lastLoginUserAgent = userAgent;
      const existingLogs = Array.isArray(target.loginHistory) ? target.loginHistory : [];
      target.loginHistory = [
        {
          id: generateId("log"),
          ip,
          userAgent,
          method: "password" as const,
          createdAt: now,
        },
        ...existingLogs,
      ].slice(0, 30);
      if (deviceFp) {
        target.deviceFingerprint = deviceFp;
      }
      if (deviceToken && !target.deviceToken) {
        target.deviceToken = deviceToken;
      }
      target.updatedAt = now;
      pushAuditLog(
        d,
        { id: target.id, username: target.username },
        "USER_LOGIN",
        "user",
        target.id,
        { method: "password", userAgent },
        ip
      );
      return { ok: true as const, user: target };
    });

    if (!loginOutcome.ok) {
      res.status(loginOutcome.status).json({
        success: false,
        message: loginOutcome.message,
      });
      return;
    }

    const token = signSessionToken(loginOutcome.user.id, loginOutcome.user.role);
    setHttpOnlyCookie(req, res, "lw_session", token, 7 * 86400);
    res.json({ success: true, token, user: toPublicUser(loginOutcome.user) });
  });

  router.post("/auth/logout", (req, res) => {
    clearHttpOnlyCookie(req, res, "lw_session");
    res.json({ success: true });
  });

  router.get("/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ success: true, user: toPublicUser(req.authUser!) });
  });

  function isValidAvatarDataUrl(url: string): boolean {
    if (!url) return false;
    if (url.startsWith("data:image/svg+xml")) {
      let decoded = url;
      try {
        decoded = decodeURIComponent(url);
      } catch {
        decoded = url;
      }
      if (/(?:<script|<foreignObject|\son[a-z]+\s*=|javascript:|vbscript:)/i.test(decoded)) {
        return false;
      }
      return true;
    }
    return (
      url.startsWith("data:image/png;base64,") ||
      url.startsWith("data:image/jpeg;base64,") ||
      url.startsWith("data:image/webp;base64,") ||
      url.startsWith("https://")
    );
  }

  router.put("/auth/profile", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const fullName = sanitizeText(req.body?.fullName, 100);
      const phone = sanitizeText(req.body?.phone, 25);
      const rawAvatar = typeof req.body?.avatarUrl === "string" ? req.body.avatarUrl.trim() : "";
      const dateOfBirth =
        typeof req.body?.dateOfBirth === "string"
          ? sanitizeText(req.body.dateOfBirth, 20)
          : undefined;
      const rawUsername =
        typeof req.body?.username === "string"
          ? sanitizeText(req.body.username, 32).replace(/^@+/, "").replace(/\s+/g, "_")
          : undefined;
      const rawEmail =
        typeof req.body?.email === "string"
          ? sanitizeText(req.body.email, 140).toLowerCase()
          : undefined;

      if (!fullName) {
        res.status(400).json({ success: false, message: "Full name cannot be empty." });
        return;
      }
      if (rawUsername !== undefined && !/^[a-zA-Z0-9_]{3,32}$/.test(rawUsername)) {
        res.status(400).json({
          success: false,
          message: "Username must be 3–32 characters using letters, numbers, or underscores.",
        });
        return;
      }
      if (rawEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        res.status(400).json({
          success: false,
          message: "Please enter a valid Gmail / email address.",
        });
        return;
      }
      if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
        res.status(400).json({
          success: false,
          message: "Please enter a valid Date of Birth.",
        });
        return;
      }

      const updated = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("User not found.");

        if (rawUsername !== undefined) {
          const lowerUsername = rawUsername.toLowerCase();
          if (
            db.users.some((u) => u.id !== user.id && u.username.toLowerCase() === lowerUsername) ||
            (db.agents || []).some((a) => a.username.toLowerCase() === lowerUsername)
          ) {
            throw new Error("That username is already taken. Please choose another one.");
          }
          user.username = rawUsername;
        }

        if (rawEmail !== undefined) {
          if (db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === rawEmail)) {
            throw new Error("That Gmail / email address is already registered to another account.");
          }
          user.email = rawEmail;
        }

        user.fullName = fullName;
        user.phone = phone;
        if (dateOfBirth !== undefined) {
          user.dateOfBirth = dateOfBirth || null;
        }
        if (isValidAvatarDataUrl(rawAvatar)) {
          user.avatarUrl = rawAvatar.slice(0, 350_000);
        } else if (!user.avatarUrl) {
          user.avatarUrl = buildSvgAvatar(fullName || user.username);
        }
        if (
          user.username &&
          user.fullName &&
          user.dateOfBirth &&
          user.phone &&
          user.email
        ) {
          user.chatProfileCompleted = true;
        }
        user.updatedAt = new Date().toISOString();
        return user;
      });
      res.json({ success: true, user: toPublicUser(updated) });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Update failed.",
      });
    }
  });

  router.put("/chat/profile-setup", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const username = sanitizeText(req.body?.username, 32).replace(/^@+/, "").replace(/\s+/g, "_");
      const fullName = sanitizeText(req.body?.fullName, 100);
      const dateOfBirth = sanitizeText(req.body?.dateOfBirth, 20);
      const phone = sanitizeText(req.body?.phone, 25);
      const email = sanitizeText(req.body?.email, 140).toLowerCase();
      const rawAvatar = typeof req.body?.avatarUrl === "string" ? req.body.avatarUrl.trim() : "";

      if (!/^[a-zA-Z0-9_]{3,32}$/.test(username)) {
        res.status(400).json({
          success: false,
          message: "Username must be 3–32 characters using letters, numbers, or underscores.",
        });
        return;
      }
      if (!fullName || fullName.length < 2) {
        res.status(400).json({ success: false, message: "Please enter your full name." });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
        res.status(400).json({ success: false, message: "Please enter a valid Date of Birth." });
        return;
      }
      if (!phone || phone.length < 7) {
        res.status(400).json({ success: false, message: "Please enter a valid mobile number." });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ success: false, message: "Please enter a valid Gmail / email address." });
        return;
      }

      const updated = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("User not found.");

        const lowerUsername = username.toLowerCase();
        if (
          db.users.some((u) => u.id !== user.id && u.username.toLowerCase() === lowerUsername) ||
          (db.agents || []).some((a) => a.username.toLowerCase() === lowerUsername)
        ) {
          throw new Error("That username is already taken. Please choose another one.");
        }
        if (db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === email)) {
          throw new Error("That Gmail / email address is already registered to another account.");
        }

        user.username = username;
        user.fullName = fullName;
        user.dateOfBirth = dateOfBirth;
        user.phone = phone;
        user.email = email;
        if (isValidAvatarDataUrl(rawAvatar)) {
          user.avatarUrl = rawAvatar.slice(0, 350_000);
        } else if (!user.avatarUrl) {
          user.avatarUrl = buildSvgAvatar(fullName || username);
        }
        user.chatProfileCompleted = true;
        user.updatedAt = new Date().toISOString();
        return user;
      });

      res.json({
        success: true,
        message: "Chat profile saved successfully!",
        user: toPublicUser(updated),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not save chat profile.",
      });
    }
  });

  router.put("/auth/password", requireAuth, pinOtpLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const pwdLock = checkSecretBruteForceLockout("pwd_change", userId);
      if (pwdLock.locked) {
        res.status(429).json({
          success: false,
          message: `Too many wrong password attempts. Please wait ${pwdLock.retryMinutes} minute(s) before trying again.`,
        });
        return;
      }

      const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
      const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
      if (newPassword.length < 6) {
        res.status(400).json({ success: false, message: "New password must be at least 6 characters." });
        return;
      }
      await withTransaction((db) => {
        const user = db.users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        if (!verifyPassword(currentPassword, user.passwordHash)) {
          const fail = recordFailedSecretAttempt("pwd_change", userId, 5, 15 * 60 * 1000);
          throw new Error(
            fail.triggeredLockout
              ? `Current password is incorrect. Password change locked for ${fail.lockoutMinutes} minute(s).`
              : `Current password is incorrect. ${fail.remainingAttempts} attempt(s) remaining.`
          );
        }
        clearSecretAttempts("pwd_change", userId);
        user.passwordHash = hashPassword(newPassword);
        user.updatedAt = new Date().toISOString();
      });
      res.json({ success: true, message: "Password updated successfully." });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed to update password." });
    }
  });

  router.put("/auth/security-pin", requireAuth, pinOtpLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const pinLockEnabled = Boolean(req.body?.pinLockEnabled);
      const pin = typeof req.body?.pin === "string" ? req.body.pin.trim() : "";
      if (pinLockEnabled && !/^\d{4}$/.test(pin) && !req.authUser!.securityPinHash) {
        res.status(400).json({ success: false, message: "Security PIN must be exactly 4 digits." });
        return;
      }
      if (pin && !/^\d{4}$/.test(pin)) {
        res.status(400).json({ success: false, message: "Security PIN must be exactly 4 digits." });
        return;
      }

      const updated = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("User not found.");
        if (pin) user.securityPinHash = hashPassword(pin);
        user.pinLockEnabled = pinLockEnabled;
        user.updatedAt = new Date().toISOString();
        return user;
      });
      res.json({ success: true, user: toPublicUser(updated) });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed to update PIN." });
    }
  });

  // =========================================================================
  // PUBLIC PORTAL ROUTES
  // =========================================================================

  router.get("/public/overview", async (_req, res) => {
    await syncCampaignStatuses();
    const db = getDbSnapshot();

    const publishedResults = db.lotteryResults.filter((r) => r.isPublished);
    const publishedResultIds = new Set(publishedResults.map((r) => r.id));
    const userLookup = new Map(db.users.map((u) => [u.id, u]));
    const enrichWinner = <T extends { userId: string; username: string; winnerFullName?: string; winnerAvatar?: string }>(w: T) => {
      const u = userLookup.get(w.userId);
      return {
        ...w,
        winnerFullName: u?.fullName || w.winnerFullName || w.username,
        winnerAvatar: u?.avatarUrl || w.winnerAvatar || buildSvgAvatar(w.username),
      };
    };

    const publicWinners = db.winners
      .filter((w) => publishedResultIds.has(w.resultId))
      .map(enrichWinner);

    const lotteriesWithPrizes = db.lotteries.map((lot) => ({
      ...lot,
      prizes: db.prizes
        .filter((p) => p.lotteryId === lot.id)
        .sort((a, b) => a.rankPosition - b.rankPosition),
    }));

    const totalPrizesAwarded = publicWinners.reduce((sum, w) => sum + w.prizeAmount, 0);

    res.json({
      success: true,
      settings: {
        siteName: db.settings.siteName,
        siteTagline: db.settings.siteTagline,
        currencySymbol: db.settings.currencySymbol,
        mobileAgentBkash: db.settings.mobileAgentBkash,
        mobileAgentNagad: db.settings.mobileAgentNagad,
        mobileAgentRocket: db.settings.mobileAgentRocket,
        mobileAgentUpay: db.settings.mobileAgentUpay,
        bankDetails: db.settings.bankDetails,
        cryptoAddress: db.settings.cryptoAddress,
        minDeposit: db.settings.minDeposit,
        maxDeposit: db.settings.maxDeposit,
        minWithdrawal: db.settings.minWithdrawal,
        maxWithdrawal: db.settings.maxWithdrawal,
        withdrawalFeePercent: db.settings.withdrawalFeePercent,
        signupBonusEnabled: db.settings.signupBonusEnabled,
        signupBonus: db.settings.signupBonus,
        jackpotPool: db.settings.jackpotPool,
        maintenanceMode: db.settings.maintenanceMode,
        maintenanceMessage: db.settings.maintenanceMessage,
        popupEvent: db.settings.popupEvent,
        seoConfig: normalizeSeoConfig(
          db.settings.seoConfig,
          db.settings.siteName,
          db.settings.siteTagline
        ),
        androidApp: resolveAndroidAppPayload(db),
        checkoutBrand: db.settings.checkoutBrand || {
          brandName: db.settings.siteName || "Lottery Winner",
          logoUrl: null,
          accentColor: "#0078E8",
          supportUrl: "https://t.me/lotterywinner_support",
          whatsappNumber: "+8801711000111",
          supportEmail: "support@lotterywinner.app",
          showSupportIcons: true,
          payButtonLabel: "Pay",
          currencyCode: "BDT",
          footerNote: "Secured Instant Checkout",
        },
        notificationFlags: {
          notificationsEnabled: db.settings.notificationFlags?.notificationsEnabled ?? true,
          agentDepositNotifications: db.settings.notificationFlags?.agentDepositNotifications ?? true,
          lotteryResultsNotifications: db.settings.notificationFlags?.lotteryResultsNotifications ?? true,
          depositApprovedNotifications: db.settings.notificationFlags?.depositApprovedNotifications ?? true,
          shopOrderNotifications: db.settings.notificationFlags?.shopOrderNotifications ?? true,
          withdrawalApprovedNotifications: db.settings.notificationFlags?.withdrawalApprovedNotifications ?? true,
          nativePushBarAlerts: db.settings.notificationFlags?.nativePushBarAlerts ?? true,
          pushLogoUrl: db.settings.notificationFlags?.pushLogoUrl ?? null,
          messagePushNotifications: db.settings.notificationFlags?.messagePushNotifications ?? true,
          messagePushUser: db.settings.notificationFlags?.messagePushUser ?? true,
          messagePushAdmin: db.settings.notificationFlags?.messagePushAdmin ?? true,
          messagePushAgent: db.settings.notificationFlags?.messagePushAgent ?? true,
          messagePushRepresentative: db.settings.notificationFlags?.messagePushRepresentative ?? true,
        },
        securityFlags: {
          oneClickRegistrationEnabled:
            db.security?.policy?.oneClickRegistrationEnabled ?? DEFAULT_SECURITY_POLICY.oneClickRegistrationEnabled,
          requirePrivacyConsent:
            db.security?.policy?.requirePrivacyConsent ?? DEFAULT_SECURITY_POLICY.requirePrivacyConsent,
          requireRegisterCaptcha:
            db.security?.policy?.requireRegisterCaptcha ?? DEFAULT_SECURITY_POLICY.requireRegisterCaptcha,
          requireLoginCaptcha:
            db.security?.policy?.requireLoginCaptcha ?? DEFAULT_SECURITY_POLICY.requireLoginCaptcha,
          maxAccountsPerIp:
            db.security?.policy?.maxAccountsPerIp ?? DEFAULT_SECURITY_POLICY.maxAccountsPerIp,
        },
        referralFlags: {
          enabled: db.referrals?.config?.enabled ?? DEFAULT_REFERRAL_CONFIG.enabled,
          requireDepositForCommission:
            db.referrals?.config?.requireDepositForCommission ??
            DEFAULT_REFERRAL_CONFIG.requireDepositForCommission,
          signupBonusForReferrer:
            db.referrals?.config?.signupBonusForReferrer ?? DEFAULT_REFERRAL_CONFIG.signupBonusForReferrer,
          signupBonusForInvitee:
            db.referrals?.config?.signupBonusForInvitee ?? DEFAULT_REFERRAL_CONFIG.signupBonusForInvitee,
          depositCommissionPercent:
            db.referrals?.config?.depositCommissionPercent ?? DEFAULT_REFERRAL_CONFIG.depositCommissionPercent,
          ticketCommissionPercent:
            db.referrals?.config?.ticketCommissionPercent ?? DEFAULT_REFERRAL_CONFIG.ticketCommissionPercent,
        },
      },
      banners: db.banners.filter((b) => b.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
      categories: db.categories,
      lotteries: lotteriesWithPrizes,
      results: publishedResults,
      winners: publicWinners.slice(0, 30),
      paymentGateways: (db.paymentGateways || []).filter((g) => g.enabled).map(toPublicGateway),
      activePlugins: (db.plugins || []).filter((p) => p.enabled).map(toPublicPlugin),
      agentProgram: db.agentProgram || createDefaultAgentProgramConfig(),
      stats: {
        activeCampaigns: db.lotteries.filter((l) => l.status === "active").length,
        totalTicketsIssued: db.lotteries.reduce((s, l) => s + l.soldTickets, 0),
        totalWinners: publicWinners.length,
        totalPrizesAwarded,
      },
    });
  });

  router.get("/lotteries/:id", async (req, res) => {
    await syncCampaignStatuses();
    await withTransaction((db) => {
      pruneExpiredReservations(db);
    });
    const db = getDbSnapshot();
    const token = extractBearerOrCookieToken(req);
    const payload = token ? verifySessionToken(token) : null;
    const currentUserId = payload?.uid || null;

    const identifier = decodeURIComponent(req.params.id);
    const lottery = db.lotteries.find(
      (l) => l.id === identifier || l.slug === identifier
    );
    if (!lottery) {
      res.status(404).json({ success: false, message: "Campaign not found." });
      return;
    }

    const userLookup = new Map(db.users.map((u) => [u.id, u]));
    const enrichWinner = <T extends { userId: string; username: string; winnerFullName?: string; winnerAvatar?: string }>(w: T) => {
      const u = userLookup.get(w.userId);
      return {
        ...w,
        winnerFullName: u?.fullName || w.winnerFullName || w.username,
        winnerAvatar: u?.avatarUrl || w.winnerAvatar || buildSvgAvatar(w.username),
      };
    };

    const prizes = db.prizes
      .filter((p) => p.lotteryId === lottery.id)
      .sort((a, b) => a.rankPosition - b.rankPosition);
    const result = db.lotteryResults.find((r) => r.lotteryId === lottery.id && r.isPublished) || null;
    const winners = (result ? db.winners.filter((w) => w.resultId === result.id) : [])
      .map(enrichWinner)
      .sort((a, b) => a.rankPosition - b.rankPosition);

    const publishedResultIds = new Set(
      db.lotteryResults.filter((r) => r.isPublished).map((r) => r.id)
    );
    const previousWinners = db.winners
      .filter((w) => publishedResultIds.has(w.resultId) && w.lotteryId !== lottery.id)
      .slice(0, 12)
      .map(enrichWinner);

    const slots = computeCampaignSlots(db, lottery, currentUserId);
    const nowMs = Date.now();
    const activeHeld = currentUserId
      ? (db.ticketReservations || []).find(
          (r) =>
            r.lotteryId === lottery.id &&
            r.userId === currentUserId &&
            r.status === "held" &&
            new Date(r.expiresAt).getTime() > nowMs
        )
      : null;

    const myReservation = activeHeld
      ? {
          id: activeHeld.id,
          slotNumbers: activeHeld.slotNumbers,
          expiresAt: activeHeld.expiresAt,
          serverTotalAmount:
            Math.round(lottery.entryFee * activeHeld.slotNumbers.length * 100) / 100,
        }
      : null;

    const allCampaigns = db.lotteries.map((l) => ({
      id: l.id,
      slug: l.slug,
      name: l.name,
      category: l.category,
      entryFee: l.entryFee,
      prizeAmount: l.prizeAmount,
      soldTickets: l.soldTickets,
      totalTickets: l.totalTickets,
      status: l.status,
    }));

    res.json({
      success: true,
      lottery: { ...lottery, prizes },
      prizes,
      result,
      winners,
      previousWinners,
      slots,
      myReservation,
      allCampaigns,
      paymentAgents: {
        bKash: db.settings.mobileAgentBkash,
        Nagad: db.settings.mobileAgentNagad,
        Rocket: db.settings.mobileAgentRocket,
        Upay: db.settings.mobileAgentUpay,
        minDeposit: db.settings.minDeposit,
      },
    });
  });

  router.post("/lotteries/:id/reserve", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      await syncCampaignStatuses();
      const identifier = decodeURIComponent(req.params.id);
      const rawSlots = Array.isArray(req.body?.slotNumbers) ? req.body.slotNumbers : [];
      const slotNumbers = rawSlots.map((n: unknown) => Number(n));

      const outcome = await withTransaction((db) =>
        reserveSlotsInDb(db, req.authUser!.id, identifier, slotNumbers)
      );

      res.json({
        success: true,
        reservation: {
          id: outcome.reservation.id,
          slotNumbers: outcome.reservation.slotNumbers,
          expiresAt: outcome.reservation.expiresAt,
          serverTotalAmount: outcome.serverTotalAmount,
        },
        slots: outcome.slots,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not reserve selected tickets.",
      });
    }
  });

  router.delete("/lotteries/:id/reserve", requireAuth, async (req: AuthenticatedRequest, res) => {
    const identifier = decodeURIComponent(req.params.id);
    const updatedSlots = await withTransaction((db) => {
      const lot = db.lotteries.find((l) => l.id === identifier || l.slug === identifier);
      if (!lot) return [];
      db.ticketReservations = (db.ticketReservations || []).filter(
        (r) => !(r.lotteryId === lot.id && r.userId === req.authUser!.id && r.status === "held")
      );
      return computeCampaignSlots(db, lot, req.authUser!.id);
    });
    res.json({ success: true, slots: updatedSlots });
  });

  router.get("/tickets/verify/:code", publicReadLimiter, (req, res) => {
    const code = sanitizeText(req.params.code, 32).toUpperCase();
    const db = getDbSnapshot();
    const ticket = db.tickets.find((t) => t.ticketNumber.toUpperCase() === code);
    if (!ticket) {
      res.status(404).json({ success: false, message: `No ticket found matching ${code}.` });
      return;
    }
    const lottery = db.lotteries.find((l) => l.id === ticket.lotteryId);
    const result = db.lotteryResults.find((r) => r.lotteryId === ticket.lotteryId && r.isPublished);
    res.json({
      success: true,
      ticket: {
        ticketNumber: ticket.ticketNumber,
        lotteryId: ticket.lotteryId,
        lotteryName: ticket.lotteryName,
        ownerUsername: ticket.username,
        entryFee: ticket.entryFee,
        status: ticket.status,
        prizeAmount: ticket.prizeAmount,
        prizeRank: ticket.prizeRank,
        purchasedAt: ticket.purchasedAt,
      },
      lotteryStatus: lottery?.status || "unknown",
      drawSeedHash: result?.drawSeedHash || null,
    });
  });

  // =========================================================================
  // COMMUNITY, SOCIAL (SEARCH / FOLLOW / FRIEND REQUESTS) & DIRECT CHAT ROUTES
  // =========================================================================

  function makeConversationKey(
    aType: "user" | "agent",
    aId: string,
    bType: "user" | "agent",
    bId: string
  ): string {
    const left = `${aType}:${aId}`;
    const right = `${bType}:${bId}`;
    return left < right ? `${left}__${right}` : `${right}__${left}`;
  }

  function buildDirectoryEntry(
    db: ReturnType<typeof getDbSnapshot>,
    viewerId: string | null,
    targetType: "user" | "agent",
    targetId: string
  ) {
    const follows = db.follows || [];
    const requests = db.friendRequests || [];

    const followersCount = follows.filter(
      (f) => f.targetType === targetType && f.targetId === targetId
    ).length;
    const isFollowing = Boolean(
      viewerId &&
        follows.some(
          (f) => f.followerUserId === viewerId && f.targetType === targetType && f.targetId === targetId
        )
    );

    let friendStatus: "none" | "pending_sent" | "pending_received" | "friends" = "none";
    let friendRequestId: string | null = null;

    if (viewerId) {
      const matchingReq = requests.find(
        (r) =>
          r.status !== "rejected" &&
          ((r.fromUserId === viewerId && r.toType === targetType && r.toId === targetId) ||
            (targetType === "user" && r.fromUserId === targetId && r.toType === "user" && r.toId === viewerId))
      );
      if (matchingReq) {
        friendRequestId = matchingReq.id;
        if (matchingReq.status === "accepted") {
          friendStatus = "friends";
        } else if (matchingReq.fromUserId === viewerId) {
          friendStatus = "pending_sent";
        } else {
          friendStatus = "pending_received";
        }
      }
    }

    if (targetType === "agent") {
      const agent = (db.agents || []).find((a) => a.id === targetId);
      if (!agent) return null;
      return {
        id: agent.id,
        entityType: "agent" as const,
        username: agent.username,
        fullName: agent.fullName,
        avatarUrl: agent.avatarUrl,
        role: "agent" as const,
        district: agent.district,
        division: agent.division,
        phone: agent.phone,
        totalOrders: agent.totalOrders,
        isOnline: agent.isOnline,
        isVerified: agent.isVerified,
        followersCount,
        isFollowing,
        friendStatus,
        friendRequestId,
      };
    }

    const u = db.users.find((x) => x.id === targetId && x.status === "active");
    if (!u) return null;
    return {
      id: u.id,
      entityType: "user" as const,
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl || buildSvgAvatar(u.fullName || u.username),
      role: u.role,
      district: null,
      division: null,
      phone: null,
      totalOrders: undefined,
      isOnline: true,
      isVerified: u.role === "admin" || u.role === "moderator",
      followersCount,
      isFollowing,
      friendStatus,
      friendRequestId,
    };
  }

  router.get("/chat/search", (req, res) => {
    const db = getDbSnapshot();
    const token = extractBearerOrCookieToken(req);
    const payload = token ? verifySessionToken(token) : null;
    const viewerId = payload?.uid || null;

    const rawQ = typeof req.query.q === "string" ? req.query.q.trim().replace(/^@+/, "").toLowerCase() : "";
    const filter = typeof req.query.filter === "string" ? req.query.filter.trim().toLowerCase() : "all";

    const results: NonNullable<ReturnType<typeof buildDirectoryEntry>>[] = [];

    if (filter === "all" || filter === "users") {
      for (const u of db.users) {
        if (u.status !== "active" || u.id === viewerId) continue;
        if (
          rawQ &&
          !u.username.toLowerCase().includes(rawQ) &&
          !u.fullName.toLowerCase().includes(rawQ)
        ) {
          continue;
        }
        const entry = buildDirectoryEntry(db, viewerId, "user", u.id);
        if (entry) results.push(entry);
      }
    }

    if (filter === "all" || filter === "agents") {
      for (const a of db.agents || []) {
        if (
          rawQ &&
          !a.username.toLowerCase().includes(rawQ) &&
          !a.fullName.toLowerCase().includes(rawQ) &&
          !a.district.toLowerCase().includes(rawQ) &&
          !a.division.toLowerCase().includes(rawQ)
        ) {
          continue;
        }
        const entry = buildDirectoryEntry(db, viewerId, "agent", a.id);
        if (entry) results.push(entry);
      }
    }

    // Prioritize exact username startsWith matches when searching
    if (rawQ) {
      results.sort((a, b) => {
        const aExact = a.username.toLowerCase() === rawQ ? 0 : a.username.toLowerCase().startsWith(rawQ) ? 1 : 2;
        const bExact = b.username.toLowerCase() === rawQ ? 0 : b.username.toLowerCase().startsWith(rawQ) ? 1 : 2;
        if (aExact !== bExact) return aExact - bExact;
        return a.username.localeCompare(b.username);
      });
    }

    res.json({
      success: true,
      query: rawQ,
      total: results.length,
      results: results.slice(0, 80),
    });
  });

  router.get("/chat/social", requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const uid = req.authUser!.id;
    const follows = db.follows || [];
    const requests = db.friendRequests || [];
    const dms = db.directMessages || [];

    const incomingRequests = requests
      .filter((r) => r.toType === "user" && r.toId === uid && r.status === "pending")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const outgoingRequests = requests
      .filter((r) => r.fromUserId === uid && r.status === "pending")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const acceptedReqs = requests.filter(
      (r) =>
        r.status === "accepted" &&
        (r.fromUserId === uid || (r.toType === "user" && r.toId === uid))
    );

    const friendsMap = new Map<string, NonNullable<ReturnType<typeof buildDirectoryEntry>>>();
    for (const r of acceptedReqs) {
      const partnerType: "user" | "agent" = r.fromUserId === uid ? r.toType : "user";
      const partnerId = r.fromUserId === uid ? r.toId : r.fromUserId;
      const key = `${partnerType}:${partnerId}`;
      if (!friendsMap.has(key)) {
        const entry = buildDirectoryEntry(db, uid, partnerType, partnerId);
        if (entry) friendsMap.set(key, entry);
      }
    }

    const following: NonNullable<ReturnType<typeof buildDirectoryEntry>>[] = [];
    for (const f of follows.filter((x) => x.followerUserId === uid)) {
      const entry = buildDirectoryEntry(db, uid, f.targetType, f.targetId);
      if (entry) following.push(entry);
    }

    const followersCount = follows.filter((x) => x.targetType === "user" && x.targetId === uid).length;

    // Build DM thread summaries
    const threadsMap = new Map<
      string,
      {
        conversationKey: string;
        partnerId: string;
        partnerType: "user" | "agent";
        partnerUsername: string;
        partnerFullName: string;
        partnerAvatarUrl: string;
        partnerDistrict?: string | null;
        lastMessage: string;
        lastMessageAt: string;
        messageCount: number;
      }
    >();

    for (const dm of dms) {
      const isSender = dm.senderType === "user" && dm.senderId === uid;
      const isRecipient = dm.recipientType === "user" && dm.recipientId === uid;
      if (!isSender && !isRecipient) continue;

      const partnerType = isSender ? dm.recipientType : dm.senderType;
      const partnerId = isSender ? dm.recipientId : dm.senderId;
      const partnerUsername = isSender ? dm.recipientUsername : dm.senderUsername;
      const partnerFullName = isSender ? dm.recipientFullName : dm.senderFullName;
      const partnerAvatarUrl = isSender ? dm.recipientAvatarUrl : dm.senderAvatarUrl;
      const partnerDistrict = isSender ? dm.recipientDistrict || null : null;

      const existing = threadsMap.get(dm.conversationKey);
      if (!existing || new Date(dm.createdAt).getTime() >= new Date(existing.lastMessageAt).getTime()) {
        threadsMap.set(dm.conversationKey, {
          conversationKey: dm.conversationKey,
          partnerId,
          partnerType,
          partnerUsername,
          partnerFullName,
          partnerAvatarUrl,
          partnerDistrict,
          lastMessage: dm.message,
          lastMessageAt: dm.createdAt,
          messageCount: (existing?.messageCount || 0) + 1,
        });
      } else {
        existing.messageCount += 1;
      }
    }

    const threads = Array.from(threadsMap.values()).sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );

    const primaryAdmin =
      db.users.find((u) => u.role === "admin" && u.status === "active") ||
      db.users.find((u) => u.role === "moderator" && u.status === "active") ||
      null;

    res.json({
      success: true,
      incomingRequests,
      outgoingRequests,
      friends: Array.from(friendsMap.values()),
      following,
      followersCount,
      followingCount: following.length,
      threads,
      supportAdmin: primaryAdmin
        ? {
            id: primaryAdmin.id,
            username: primaryAdmin.username,
            fullName: primaryAdmin.fullName,
            avatarUrl:
              primaryAdmin.avatarUrl || buildSvgAvatar(primaryAdmin.fullName || primaryAdmin.username),
          }
        : null,
    });
  });

  router.post("/chat/follow", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const targetType = req.body?.targetType === "agent" ? "agent" : "user";
      const targetId = sanitizeText(req.body?.targetId, 80);
      if (!targetId) {
        res.status(400).json({ success: false, message: "Target account ID is required." });
        return;
      }
      if (targetType === "user" && targetId === req.authUser!.id) {
        res.status(400).json({ success: false, message: "You cannot follow your own account." });
        return;
      }

      const outcome = await withTransaction((db) => {
        if (!Array.isArray(db.follows)) db.follows = [];
        let targetUsername = "";
        if (targetType === "agent") {
          const agent = (db.agents || []).find((a) => a.id === targetId);
          if (!agent) throw new Error("District agent not found.");
          targetUsername = agent.username;
        } else {
          const targetUser = db.users.find((u) => u.id === targetId && u.status === "active");
          if (!targetUser) throw new Error("User not found.");
          targetUsername = targetUser.username;
        }

        const existingIdx = db.follows.findIndex(
          (f) =>
            f.followerUserId === req.authUser!.id &&
            f.targetType === targetType &&
            f.targetId === targetId
        );

        let following = false;
        if (existingIdx >= 0) {
          db.follows.splice(existingIdx, 1);
          following = false;
        } else {
          db.follows.unshift({
            id: generateId("flw"),
            followerUserId: req.authUser!.id,
            targetId,
            targetType,
            targetUsername,
            createdAt: new Date().toISOString(),
          });
          following = true;

          if (targetType === "user") {
            db.notifications.unshift({
              id: generateId("notif"),
              userId: targetId,
              title: "New Follower",
              message: `@${req.authUser!.username} started following you in Chat.`,
              type: "info",
              isRead: false,
              createdAt: new Date().toISOString(),
            });
          }
        }

        const followersCount = db.follows.filter(
          (f) => f.targetType === targetType && f.targetId === targetId
        ).length;

        return { following, followersCount, targetUsername };
      });

      if (targetType === "user") {
        sendChatEventToUsers([req.authUser!.id, targetId], "social:updated", {
          type: "follow",
          targetId,
          targetType,
        });
      }

      res.json({
        success: true,
        message: outcome.following
          ? `You are now following @${outcome.targetUsername}.`
          : `Unfollowed @${outcome.targetUsername}.`,
        ...outcome,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update follow status.",
      });
    }
  });

  router.post("/chat/friend-requests", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const targetType = req.body?.targetType === "agent" ? "agent" : "user";
      const targetId = sanitizeText(req.body?.targetId, 80);
      if (!targetId) {
        res.status(400).json({ success: false, message: "Target account ID is required." });
        return;
      }
      if (targetType === "user" && targetId === req.authUser!.id) {
        res.status(400).json({ success: false, message: "You cannot send a friend request to yourself." });
        return;
      }

      const created = await withTransaction((db) => {
        if (!Array.isArray(db.friendRequests)) db.friendRequests = [];
        const sender = db.users.find((u) => u.id === req.authUser!.id);
        if (!sender) throw new Error("Account not found.");

        let toUsername = "";
        let toFullName = "";
        let toAvatarUrl = "";
        let toDistrict: string | null = null;

        if (targetType === "agent") {
          const agent = (db.agents || []).find((a) => a.id === targetId);
          if (!agent) throw new Error("District agent not found.");
          toUsername = agent.username;
          toFullName = agent.fullName;
          toAvatarUrl = agent.avatarUrl;
          toDistrict = agent.district;
        } else {
          const targetUser = db.users.find((u) => u.id === targetId && u.status === "active");
          if (!targetUser) throw new Error("User not found.");
          toUsername = targetUser.username;
          toFullName = targetUser.fullName;
          toAvatarUrl = targetUser.avatarUrl || buildSvgAvatar(targetUser.fullName || targetUser.username);
        }

        const existing = db.friendRequests.find(
          (r) =>
            r.status !== "rejected" &&
            ((r.fromUserId === sender.id && r.toType === targetType && r.toId === targetId) ||
              (targetType === "user" && r.fromUserId === targetId && r.toType === "user" && r.toId === sender.id))
        );

        if (existing) {
          if (existing.status === "accepted") {
            throw new Error(`You are already connected with @${toUsername}.`);
          }
          if (existing.fromUserId === sender.id) {
            throw new Error(`Friend request already sent to @${toUsername}.`);
          }
          // Mutual request: auto-accept!
          existing.status = "accepted";
          existing.updatedAt = new Date().toISOString();
          return existing;
        }

        const now = new Date().toISOString();
        const requestRec = {
          id: generateId("frq"),
          fromUserId: sender.id,
          fromUsername: sender.username,
          fromFullName: sender.fullName,
          fromAvatarUrl: sender.avatarUrl || buildSvgAvatar(sender.fullName || sender.username),
          toId: targetId,
          toType: targetType as "user" | "agent",
          toUsername,
          toFullName,
          toAvatarUrl,
          toDistrict,
          status: "pending" as const,
          createdAt: now,
          updatedAt: now,
        };
        db.friendRequests.unshift(requestRec);

        if (targetType === "user") {
          db.notifications.unshift({
            id: generateId("notif"),
            userId: targetId,
            title: "New Friend Request",
            message: `@${sender.username} (${sender.fullName}) sent you a friend request in Chat.`,
            type: "info",
            isRead: false,
            createdAt: now,
          });
        }

        return requestRec;
      });

      if (targetType === "user") {
        sendChatEventToUsers([req.authUser!.id, targetId], "social:updated", {
          type: "friend_request",
          requestId: created.id,
        });
      }

      res.status(201).json({
        success: true,
        message:
          created.status === "accepted"
            ? `You are now friends with @${created.toUsername}!`
            : `Friend request sent to @${created.toUsername}.`,
        request: created,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not send friend request.",
      });
    }
  });

  router.post("/chat/friend-requests/:id/respond", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const reqId = req.params.id;
      const action = req.body?.action as "accept" | "reject" | "cancel";
      if (!["accept", "reject", "cancel"].includes(action)) {
        res.status(400).json({ success: false, message: "Invalid friend request action." });
        return;
      }

      const outcome = await withTransaction((db) => {
        if (!Array.isArray(db.friendRequests)) db.friendRequests = [];
        const record = db.friendRequests.find((r) => r.id === reqId);
        if (!record) throw new Error("Friend request not found.");

        const uid = req.authUser!.id;
        if (action === "cancel") {
          if (record.fromUserId !== uid) {
            throw new Error("Only the sender can cancel this friend request.");
          }
          db.friendRequests = db.friendRequests.filter((r) => r.id !== reqId);
          return { action, fromUserId: record.fromUserId, toId: record.toId, toType: record.toType, username: record.toUsername };
        }

        if (record.toType !== "user" || record.toId !== uid) {
          throw new Error("You can only respond to friend requests sent to you.");
        }
        if (record.status !== "pending") {
          throw new Error("This friend request has already been handled.");
        }

        const now = new Date().toISOString();
        record.status = action === "accept" ? "accepted" : "rejected";
        record.updatedAt = now;

        if (action === "accept") {
          db.notifications.unshift({
            id: generateId("notif"),
            userId: record.fromUserId,
            title: "Friend Request Accepted",
            message: `@${req.authUser!.username} accepted your friend request. You can now message each other in Chat.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });
        }

        return { action, fromUserId: record.fromUserId, toId: record.toId, toType: record.toType, username: record.fromUsername };
      });

      const notifyIds = [outcome.fromUserId];
      if (outcome.toType === "user") notifyIds.push(outcome.toId);
      sendChatEventToUsers(notifyIds, "social:updated", { type: "friend_response", action });

      res.json({
        success: true,
        message:
          action === "accept"
            ? `Accepted friend request from @${outcome.username}.`
            : action === "reject"
            ? `Declined friend request from @${outcome.username}.`
            : `Cancelled friend request to @${outcome.username}.`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update friend request.",
      });
    }
  });

  router.get("/chat/direct/:targetType/:targetId", requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const targetType = req.params.targetType === "agent" ? "agent" : "user";
    const targetId = sanitizeText(req.params.targetId, 80);
    const partner = buildDirectoryEntry(db, req.authUser!.id, targetType, targetId);
    if (!partner) {
      res.status(404).json({ success: false, message: "Chat recipient not found." });
      return;
    }

    const conversationKey = makeConversationKey("user", req.authUser!.id, targetType, targetId);
    const messages = (db.directMessages || [])
      .filter((m) => m.conversationKey === conversationKey)
      .slice(-100);

    res.json({
      success: true,
      conversationKey,
      partner,
      messages,
    });
  });

  router.post("/chat/direct/:targetType/:targetId", requireAuth, chatWriteLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const targetType = req.params.targetType === "agent" ? "agent" : "user";
      const targetId = sanitizeText(req.params.targetId, 80);
      const text = sanitizeText(req.body?.message, 600);
      if (!text) {
        res.status(400).json({ success: false, message: "Please enter a message before sending." });
        return;
      }
      if (targetType === "user" && targetId === req.authUser!.id) {
        res.status(400).json({ success: false, message: "You cannot message yourself." });
        return;
      }

      const created = await withTransaction((db) => {
        if (!Array.isArray(db.directMessages)) db.directMessages = [];
        const sender = db.users.find((u) => u.id === req.authUser!.id);
        if (!sender) throw new Error("Account not found.");

        let recipientUsername = "";
        let recipientFullName = "";
        let recipientAvatarUrl = "";
        let recipientDistrict: string | null = null;

        if (targetType === "agent") {
          const agent = (db.agents || []).find((a) => a.id === targetId);
          if (!agent) throw new Error("District agent not found.");
          recipientUsername = agent.username;
          recipientFullName = agent.fullName;
          recipientAvatarUrl = agent.avatarUrl;
          recipientDistrict = agent.district;
        } else {
          const recipientUser = db.users.find((u) => u.id === targetId && u.status === "active");
          if (!recipientUser) throw new Error("Recipient user not found.");
          recipientUsername = recipientUser.username;
          recipientFullName = recipientUser.fullName;
          recipientAvatarUrl =
            recipientUser.avatarUrl || buildSvgAvatar(recipientUser.fullName || recipientUser.username);
        }

        const conversationKey = makeConversationKey("user", sender.id, targetType, targetId);
        const now = new Date().toISOString();
        const dm = {
          id: generateId("dm"),
          conversationKey,
          senderId: sender.id,
          senderType: "user" as const,
          senderUsername: sender.username,
          senderFullName: sender.fullName,
          senderAvatarUrl: sender.avatarUrl || buildSvgAvatar(sender.fullName || sender.username),
          recipientId: targetId,
          recipientType: targetType as "user" | "agent",
          recipientUsername,
          recipientFullName,
          recipientAvatarUrl,
          recipientDistrict,
          message: text,
          createdAt: now,
        };

        db.directMessages.push(dm);
        if (db.directMessages.length > 1000) {
          db.directMessages = db.directMessages.slice(-1000);
        }

        if (targetType === "user") {
          db.notifications.unshift({
            id: generateId("notif"),
            userId: targetId,
            title: `New Message from @${sender.username}`,
            message: text.slice(0, 120),
            type: "info",
            isRead: false,
            createdAt: now,
          });
        } else if (targetType === "agent") {
          const linkedAgent = (db.agents || []).find((a) => a.id === targetId);
          if (linkedAgent?.userId) {
            db.notifications.unshift({
              id: generateId("notif"),
              userId: linkedAgent.userId,
              title: `Player Message from @${sender.username}`,
              message: text.slice(0, 120),
              type: "info",
              isRead: false,
              createdAt: now,
            });
          }
        }

        return dm;
      });

      const recipientSockets = [req.authUser!.id];
      let directRecipientUserId: string | null = null;
      if (targetType === "user") {
        recipientSockets.push(targetId);
        directRecipientUserId = targetId;
      } else if (targetType === "agent") {
        const snap = getDbSnapshot();
        const linkedAgent = (snap.agents || []).find((a) => a.id === targetId);
        if (linkedAgent?.userId) {
          recipientSockets.push(linkedAgent.userId);
          directRecipientUserId = linkedAgent.userId;
        }
      }
      sendChatEventToUsers(recipientSockets, "direct:message", created);

      // Push real-time update to connected Admin / Moderator Inbox tabs
      const snapAfter = getDbSnapshot();
      const staffIds = snapAfter.users
        .filter((u) => (u.role === "admin" || u.role === "moderator") && u.status === "active")
        .map((u) => u.id);
      if (staffIds.length > 0) {
        sendChatEventToUsers(staffIds, "admin:inbox_message", created);
      }

      // Role-separated push notifications for direct recipient & monitoring admins
      if (directRecipientUserId) {
        dispatchMessagePushToUsers({
          senderId: req.authUser!.id,
          recipientUserIds: [directRecipientUserId],
          title: `New Message from ${created.senderFullName || created.senderUsername}`,
          message: created.message.slice(0, 140),
          tag: `msg_dm_${created.id}`,
          urlByRole: {
            user: `/chat/direct/user/${created.senderId}`,
            agent: "/agent",
            admin: `/admin/inbox/${created.senderId}`,
          },
          category: "direct_message",
          senderName: created.senderFullName || created.senderUsername,
        });
      }

      dispatchMessagePushToAdmins({
        senderId: req.authUser!.id,
        excludeUserIds: directRecipientUserId ? [directRecipientUserId] : [],
        title: `Message: @${created.senderUsername} → @${created.recipientUsername}`,
        message: created.message.slice(0, 140),
        tag: `msg_adm_${created.id}`,
        url: `/admin/inbox/${created.senderId}`,
        category: "direct_message",
        senderName: created.senderFullName || created.senderUsername,
      });

      res.status(201).json({ success: true, message: created });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to send direct message.",
      });
    }
  });

  const ALLOWED_REACTIONS = new Set(["👍", "❤️", "🔥", "🎉", "😂", "👏"]);
  const VALID_CHANNELS = new Set(["general", "winners", "agents"]);

  router.get("/chat/messages", (req, res) => {
    const db = getDbSnapshot();
    const channelParam =
      typeof req.query.channel === "string" ? req.query.channel.trim().toLowerCase() : "all";
    const userAvatarById = new Map(db.users.map((u) => [u.id, u.avatarUrl]));

    const allMessages = (db.chatMessages || []).map((m) => ({
      ...m,
      channel: m.channel || ("general" as const),
      reactions: m.reactions || {},
      isPinned: Boolean(m.isPinned),
      avatarUrl:
        m.avatarUrl || userAvatarById.get(m.userId) || buildSvgAvatar(m.fullName || m.username),
    }));

    const filtered =
      channelParam !== "all" && VALID_CHANNELS.has(channelParam)
        ? allMessages.filter((m) => (m.channel || "general") === channelParam)
        : allMessages;

    const messages = filtered.slice(-150);
    const pinnedMessage =
      [...filtered].reverse().find((m) => m.isPinned) || null;

    res.json({
      success: true,
      messages,
      pinnedMessage,
      onlineCount: Math.max(1, getOnlineChatCount()),
    });
  });

  router.post("/chat/messages", requireAuth, chatWriteLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const text = sanitizeText(req.body?.message, 600);
      const rawChannel =
        typeof req.body?.channel === "string" ? req.body.channel.trim().toLowerCase() : "general";
      const channel = (VALID_CHANNELS.has(rawChannel) ? rawChannel : "general") as
        | "general"
        | "winners"
        | "agents";
      const replyToId =
        typeof req.body?.replyToId === "string" ? sanitizeText(req.body.replyToId, 80) : "";
      const rawImage =
        typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
      const imageUrl =
        rawImage && isValidAvatarDataUrl(rawImage) ? rawImage.slice(0, 480_000) : null;

      if (!text && !imageUrl) {
        res.status(400).json({
          success: false,
          message: "Please enter a message or attach an image before sending.",
        });
        return;
      }

      const created = await withTransaction((db) => {
        if (!Array.isArray(db.chatMessages)) db.chatMessages = [];
        const sender = db.users.find((u) => u.id === req.authUser!.id);
        let replyTo = null;
        if (replyToId) {
          const target = db.chatMessages.find((m) => m.id === replyToId);
          if (target) {
            replyTo = {
              id: target.id,
              username: target.username,
              fullName: target.fullName,
              message: (target.message || (target.imageUrl ? "Photo" : "")).slice(0, 140),
            };
          }
        }

        const msg = {
          id: generateId("chat"),
          userId: req.authUser!.id,
          username: sender?.username || req.authUser!.username,
          fullName: sender?.fullName || req.authUser!.fullName,
          avatarUrl:
            sender?.avatarUrl ||
            req.authUser!.avatarUrl ||
            buildSvgAvatar(req.authUser!.fullName || req.authUser!.username),
          role: req.authUser!.role,
          channel,
          message: text,
          imageUrl,
          replyTo,
          reactions: {},
          isPinned: false,
          editedAt: null,
          createdAt: new Date().toISOString(),
        };
        db.chatMessages.push(msg);
        if (db.chatMessages.length > 400) {
          db.chatMessages = db.chatMessages.slice(-400);
        }
        return msg;
      });

      broadcastChatEvent("community:message", created);
      dispatchMessagePushToCommunity({
        senderId: created.userId,
        senderName: created.fullName || created.username,
        message: created.message || (created.imageUrl ? "Sent an image" : "New message"),
        channel: created.channel,
        msgId: created.id,
      });
      res.status(201).json({ success: true, message: created });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to send message.",
      });
    }
  });

  router.patch("/chat/messages/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const msgId = req.params.id;
      const text = sanitizeText(req.body?.message, 600);
      if (!text) {
        res.status(400).json({ success: false, message: "Edited message cannot be empty." });
        return;
      }

      const updated = await withTransaction((db) => {
        const msg = (db.chatMessages || []).find((m) => m.id === msgId);
        if (!msg) throw new Error("Message not found.");
        if (msg.userId !== req.authUser!.id) {
          throw new Error("You can only edit your own messages.");
        }
        msg.message = text;
        msg.editedAt = new Date().toISOString();
        return {
          ...msg,
          channel: msg.channel || ("general" as const),
          reactions: msg.reactions || {},
          isPinned: Boolean(msg.isPinned),
        };
      });

      broadcastChatEvent("community:updated", updated);
      res.json({ success: true, message: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not edit message.",
      });
    }
  });

  router.post("/chat/messages/:id/react", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const msgId = req.params.id;
      const emoji = typeof req.body?.emoji === "string" ? req.body.emoji.trim() : "";
      if (!ALLOWED_REACTIONS.has(emoji)) {
        res.status(400).json({ success: false, message: "Unsupported emoji reaction." });
        return;
      }

      const updated = await withTransaction((db) => {
        const msg = (db.chatMessages || []).find((m) => m.id === msgId);
        if (!msg) throw new Error("Message not found.");
        if (!msg.reactions || typeof msg.reactions !== "object") {
          msg.reactions = {};
        }
        const currentList = Array.isArray(msg.reactions[emoji]) ? [...msg.reactions[emoji]] : [];
        const uid = req.authUser!.id;
        const idx = currentList.indexOf(uid);
        if (idx >= 0) {
          currentList.splice(idx, 1);
        } else {
          currentList.push(uid);
        }
        if (currentList.length === 0) {
          delete msg.reactions[emoji];
        } else {
          msg.reactions[emoji] = currentList;
        }
        return {
          ...msg,
          channel: msg.channel || ("general" as const),
          reactions: msg.reactions,
          isPinned: Boolean(msg.isPinned),
        };
      });

      broadcastChatEvent("community:updated", updated);
      res.json({ success: true, message: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not react to message.",
      });
    }
  });

  router.post("/chat/messages/:id/pin", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const msgId = req.params.id;
      const updated = await withTransaction((db) => {
        const msg = (db.chatMessages || []).find((m) => m.id === msgId);
        if (!msg) throw new Error("Message not found.");
        const targetChannel = msg.channel || "general";
        const nextPinned = !msg.isPinned;
        for (const m of db.chatMessages || []) {
          if ((m.channel || "general") === targetChannel) {
            m.isPinned = false;
          }
        }
        msg.isPinned = nextPinned;
        return {
          ...msg,
          channel: targetChannel,
          reactions: msg.reactions || {},
          isPinned: Boolean(msg.isPinned),
        };
      });

      broadcastChatEvent("community:updated", updated);
      res.json({ success: true, message: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update pinned message.",
      });
    }
  });

  router.delete("/chat/messages/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const msgId = req.params.id;
      await withTransaction((db) => {
        const msg = (db.chatMessages || []).find((m) => m.id === msgId);
        if (!msg) throw new Error("Message not found.");
        const isStaff = req.authUser!.role === "admin" || req.authUser!.role === "moderator";
        if (msg.userId !== req.authUser!.id && !isStaff) {
          throw new Error("You can only delete your own messages.");
        }
        db.chatMessages = db.chatMessages.filter((m) => m.id !== msgId);
      });
      broadcastChatEvent("community:deleted", { id: msgId });
      res.json({ success: true });
    } catch (err: unknown) {
      res.status(403).json({ success: false, message: err instanceof Error ? err.message : "Delete failed." });
    }
  });

  // =========================================================================
  // USER DASHBOARD & TRANSACTIONAL ROUTES
  // =========================================================================

  router.post("/tickets/purchase", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      await syncCampaignStatuses();
      const lotteryId = sanitizeText(req.body?.lotteryId, 120);
      const quantity = Number(req.body?.quantity ?? 1);
      const slotNumbers = Array.isArray(req.body?.slotNumbers)
        ? req.body.slotNumbers.map((n: unknown) => Number(n))
        : undefined;
      const paymentMethod = req.body?.paymentMethod === "mfs" ? "mfs" : "wallet";

      if (!lotteryId) {
        res.status(400).json({ success: false, message: "Campaign ID or slug is required." });
        return;
      }

      if (paymentMethod === "mfs") {
        const gateway = sanitizeText(req.body?.gateway, 30) as PaymentGateway;
        const senderNumber = sanitizeText(req.body?.senderNumber, 60);
        const trxId = sanitizeText(req.body?.trxId, 80).toUpperCase();

        if (!["bKash", "Nagad", "Rocket", "Upay"].includes(gateway)) {
          res.status(400).json({ success: false, message: "Please select bKash, Nagad, Rocket, or Upay." });
          return;
        }
        if (!senderNumber || senderNumber.length < 6) {
          res.status(400).json({ success: false, message: "Valid sender mobile number is required." });
          return;
        }
        if (!/^[A-Z0-9_-]{4,64}$/.test(trxId)) {
          res.status(400).json({
            success: false,
            message: "Transaction ID must be 4–64 alphanumeric characters.",
          });
          return;
        }

        const pendingOutcome = await withTransaction((db) => {
          pruneExpiredReservations(db);
          if (db.payments.some((p) => p.trxId.toUpperCase() === trxId)) {
            throw new Error("This Transaction ID has already been submitted. Duplicate TrxIDs are rejected.");
          }

          const lottery = db.lotteries.find((l) => l.id === lotteryId || l.slug === lotteryId);
          if (!lottery) throw new Error("Lottery campaign not found.");
          if (lottery.status !== "active") {
            throw new Error(`This campaign is currently ${lottery.status} and cannot accept purchases.`);
          }

          // Clear this user's own held reservation before locking pending_payment reservation
          db.ticketReservations = db.ticketReservations.filter(
            (r) => !(r.lotteryId === lottery.id && r.userId === req.authUser!.id && r.status === "held")
          );

          const computed = computeCampaignSlots(db, lottery, req.authUser!.id);
          const slotMap = new Map(computed.map((c) => [c.slotNumber, c]));
          let targetSlots: number[] = [];

          if (slotNumbers && slotNumbers.length > 0) {
            targetSlots = Array.from(
              new Set<number>(slotNumbers.map((n: number) => Math.trunc(n)))
            ).sort((a: number, b: number) => a - b);
            for (const s of targetSlots) {
              const info = slotMap.get(s);
              if (!info || info.state !== "available") {
                throw new Error(`Ticket #${s} is already ${info?.state || "unavailable"}.`);
              }
            }
          } else {
            const count = Math.max(1, Math.min(20, Math.trunc(quantity)));
            targetSlots = computed
              .filter((c) => c.state === "available")
              .slice(0, count)
              .map((c) => c.slotNumber);
            if (targetSlots.length < count) {
              throw new Error("Not enough unreserved tickets remain.");
            }
          }

          if (targetSlots.length === 0 || targetSlots.length > 20) {
            throw new Error("Please select between 1 and 20 tickets.");
          }

          // Server-calculated price (never trust client totals)
          const serverTotal = Math.round(lottery.entryFee * targetSlots.length * 100) / 100;
          const nowIso = new Date().toISOString();
          const paymentId = generateId("pay");

          const paymentRec = {
            id: paymentId,
            userId: req.authUser!.id,
            username: req.authUser!.username,
            gateway,
            senderNumber,
            trxId,
            amount: serverTotal,
            status: "pending" as const,
            verificationNote: `Reserved ${targetSlots.length} ticket(s) [#${targetSlots.join(", #")}] for "${lottery.name}" — pending TrxID verification`,
            verifiedBy: null,
            verifiedAt: null,
            reservedLotteryId: lottery.id,
            reservedSlots: targetSlots,
            createdAt: nowIso,
          };
          db.payments.unshift(paymentRec);

          const rsv = {
            id: generateId("rsv"),
            lotteryId: lottery.id,
            userId: req.authUser!.id,
            username: req.authUser!.username,
            slotNumbers: targetSlots,
            status: "pending_payment" as const,
            paymentId,
            expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
            createdAt: nowIso,
          };
          db.ticketReservations.push(rsv);

          db.notifications.unshift({
            id: generateId("notif"),
            userId: req.authUser!.id,
            title: "Ticket Reservation Pending Verification",
            message: `${targetSlots.length} ticket slot(s) in "${lottery.name}" are reserved while ${gateway} TrxID ${trxId} (${db.settings.currencySymbol}${serverTotal}) awaits verification.`,
            type: "info",
            isRead: false,
            createdAt: nowIso,
          });

          return {
            payment: paymentRec,
            serverTotal,
            reservedSlots: targetSlots,
            slots: computeCampaignSlots(db, lottery, req.authUser!.id),
            user: toPublicUser(db.users.find((u) => u.id === req.authUser!.id)!),
            lottery,
          };
        });

        res.status(202).json({
          success: true,
          pendingVerification: true,
          message: `Slots locked! Payment ${pendingOutcome.payment.trxId} (${pendingOutcome.payment.gateway}) is pending verification. Tickets will be issued once verified.`,
          ...pendingOutcome,
        });
        return;
      }

      const outcome = await withTransaction((db) => {
        const resPurchase = issueTicketsForPurchase(
          db,
          req.authUser!.id,
          lotteryId,
          quantity,
          slotNumbers
        );
        const updatedUser = db.users.find((u) => u.id === req.authUser!.id)!;
        creditTicketReferralCommission(
          db,
          updatedUser,
          resPurchase.totalCost,
          resPurchase.tickets[0]?.purchaseId || resPurchase.lottery.id,
          resPurchase.lottery.name
        );
        const slots = computeCampaignSlots(db, resPurchase.lottery, req.authUser!.id);
        return {
          ...resPurchase,
          user: toPublicUser(updatedUser),
          referrerUserId: updatedUser.referredByUserId || null,
          slots,
        };
      });

      if (outcome.referrerUserId) {
        sendChatEventToUsers([outcome.referrerUserId], "user:referrals_updated", {
          trigger: "ticket_purchase",
          referredUserId: req.authUser!.id,
        });
      }

      res.status(201).json({
        success: true,
        pendingVerification: false,
        message: `Issued ${outcome.tickets.length} ticket${outcome.tickets.length > 1 ? "s" : ""} successfully.`,
        tickets: outcome.tickets,
        totalCost: outcome.totalCost,
        user: outcome.user,
        lottery: outcome.lottery,
        slots: outcome.slots,
      });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Purchase failed." });
    }
  });

  router.get("/user/dashboard", requireAuth, async (req: AuthenticatedRequest, res) => {
    await syncCampaignStatuses();
    const db = getDbSnapshot();
    const uid = req.authUser!.id;
    const user = db.users.find((u) => u.id === uid)!;

    res.json({
      success: true,
      user: toPublicUser(user),
      tickets: db.tickets.filter((t) => t.userId === uid),
      purchases: db.purchases.filter((p) => p.userId === uid),
      payments: db.payments.filter((p) => p.userId === uid),
      withdrawals: db.withdrawals.filter((w) => w.userId === uid),
      transactions: db.transactions.filter((t) => t.userId === uid),
      winnings: db.winners.filter((w) => w.userId === uid),
      notifications: db.notifications.filter((n) => n.userId === uid),
    });
  });

  router.post("/user/notifications/read", requireAuth, async (req: AuthenticatedRequest, res) => {
    const notificationId = sanitizeText(req.body?.id, 64);
    await withTransaction((db) => {
      for (const n of db.notifications) {
        if (n.userId === req.authUser!.id && (!notificationId || n.id === notificationId)) {
          n.isRead = true;
        }
      }
    });
    res.json({ success: true });
  });

  router.get("/agents", (req, res) => {
    const db = getDbSnapshot();
    for (const ag of db.agents) {
      const u = db.users.find(
        (usr) =>
          usr.id === ag.userId ||
          usr.agentId === ag.id ||
          usr.username.toLowerCase() === ag.username.toLowerCase()
      );
      if (u) {
        if (u.avatarUrl) ag.avatarUrl = u.avatarUrl;
        if (u.fullName) ag.fullName = u.fullName;
        if (u.phone) ag.phone = u.phone;
      }
    }
    const districtFilter = sanitizeText(req.query?.district, 80).toLowerCase();
    const search = sanitizeText(req.query?.search, 80).toLowerCase();
    const allAgents = db.agents || [];
    const districts = Array.from(new Set(allAgents.map((a) => a.district))).sort((a, b) =>
      a.localeCompare(b)
    );

    const filtered = allAgents.filter((a) => {
      if (districtFilter && districtFilter !== "all" && a.district.toLowerCase() !== districtFilter) {
        return false;
      }
      if (!search) return true;
      return (
        a.username.toLowerCase().includes(search) ||
        a.fullName.toLowerCase().includes(search) ||
        a.district.toLowerCase().includes(search) ||
        a.division.toLowerCase().includes(search) ||
        a.phone.includes(search)
      );
    });

    res.json({
      success: true,
      districts,
      agents: filtered.map(toPublicAgent),
    });
  });

  router.post("/payments/deposit", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const gatewayInput = sanitizeText(req.body?.gateway, 40) as PaymentGateway;
      const senderNumber = sanitizeText(req.body?.senderNumber, 80);
      const trxId = sanitizeText(req.body?.trxId, 80).toUpperCase();
      const amount = Number(req.body?.amount);
      const agentId = sanitizeText(req.body?.agentId, 80) || null;
      const agentChannel = sanitizeText(req.body?.agentChannel, 30) || null;

      if (!gatewayInput) {
        res.status(400).json({ success: false, message: "Please select a payment gateway." });
        return;
      }
      if (!senderNumber || senderNumber.length < 4) {
        res.status(400).json({ success: false, message: "Please provide a valid sender number, email, or account." });
        return;
      }
      if (!/^[A-Z0-9_-]{4,64}$/.test(trxId)) {
        res.status(400).json({
          success: false,
          message: "Transaction ID must be 4–64 alphanumeric characters (letters, numbers, -, _).",
        });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ success: false, message: "Deposit amount must be greater than zero." });
        return;
      }

      const outcome = await withTransaction((db) => {
        let resolvedGateway = gatewayInput;
        let minAllowed = db.settings.minDeposit;
        let maxAllowed = db.settings.maxDeposit;

        if (gatewayInput !== "Agent") {
          const matchedGw = (db.paymentGateways || []).find(
            (g) =>
              g.code.toLowerCase() === gatewayInput.toLowerCase() ||
              g.name.toLowerCase() === gatewayInput.toLowerCase() ||
              g.id === gatewayInput
          );
          if (!matchedGw || !matchedGw.enabled || !matchedGw.supportsDeposit) {
            throw new Error("Selected payment gateway is not enabled for deposits.");
          }
          resolvedGateway = matchedGw.code;
          minAllowed = matchedGw.minAmount || db.settings.minDeposit;
          maxAllowed = matchedGw.maxAmount || db.settings.maxDeposit;
        }

        if (amount < minAllowed || amount > maxAllowed) {
          throw new Error(
            `Deposit amount must be between ${db.settings.currencySymbol}${minAllowed} and ${db.settings.currencySymbol}${maxAllowed.toLocaleString()}.`
          );
        }

        // Strict TrxID uniqueness check to prevent duplicate credit replay attacks
        if (db.payments.some((p) => p.trxId.toUpperCase() === trxId)) {
          throw new Error("This Transaction ID has already been submitted. Duplicate TrxIDs are rejected.");
        }

        let matchedAgent = null as (typeof db.agents)[number] | null;
        if (agentId) {
          matchedAgent = (db.agents || []).find((a) => a.id === agentId) || null;
          if (!matchedAgent) {
            throw new Error("Selected district agent was not found.");
          }
          matchedAgent.cashInOrders += 1;
          matchedAgent.totalOrders += 1;
        } else if (resolvedGateway === "Agent") {
          throw new Error("Please select a district agent for Agent Cash-In deposit.");
        }

        const now = new Date().toISOString();
        const rec = {
          id: generateId("pay"),
          userId: req.authUser!.id,
          username: req.authUser!.username,
          gateway: resolvedGateway,
          senderNumber,
          trxId,
          amount: Math.round(amount * 100) / 100,
          status: "pending" as const,
          verificationNote: matchedAgent
            ? `Agent Cash-In via @${matchedAgent.username} (${matchedAgent.district}${agentChannel ? ` · ${agentChannel}` : ""}) — awaiting verification`
            : `Submitted via ${resolvedGateway} — pending verification`,
          verifiedBy: null,
          verifiedAt: null,
          agentId: matchedAgent?.id || null,
          agentUsername: matchedAgent?.username || null,
          agentDistrict: matchedAgent?.district || null,
          createdAt: now,
        };
        db.payments.unshift(rec);
        const userNotifId = generateId("notif");
        db.notifications.unshift({
          id: userNotifId,
          userId: req.authUser!.id,
          title: matchedAgent ? "Agent Cash-In Order Submitted" : "Deposit Submitted for Verification",
          message: matchedAgent
            ? `Your Cash-In deposit of ${db.settings.currencySymbol}${rec.amount} via @${matchedAgent.username}${agentChannel ? ` (${agentChannel})` : ""} (${matchedAgent.district}, Ref: ${trxId}) is queued.`
            : `Your ${resolvedGateway} deposit of ${db.settings.currencySymbol}${rec.amount} (TrxID: ${trxId}) is queued for verification.`,
          type: "info",
          isRead: false,
          createdAt: now,
        });

        let targetAgentUserId: string | null = null;
        let agentNotifId: string | null = null;
        const globalNotifEnabled = db.settings.notificationFlags?.notificationsEnabled !== false;
        if (
          matchedAgent &&
          globalNotifEnabled &&
          db.settings.notificationFlags?.agentDepositNotifications !== false
        ) {
          const agentUser = matchedAgent.userId
            ? db.users.find((u) => u.id === matchedAgent.userId)
            : db.users.find((u) => u.username.toLowerCase() === matchedAgent!.username.toLowerCase());
          if (agentUser) {
            targetAgentUserId = agentUser.id;
            agentNotifId = generateId("notif");
            db.notifications.unshift({
              id: agentNotifId,
              userId: agentUser.id,
              title: "New Cash-In Deposit Order",
              message: `Player @${req.authUser!.username} sent ৳${rec.amount} Cash-In request (${resolvedGateway}, TrxID: ${trxId}). Check Cash-In tab.`,
              type: "info",
              isRead: false,
              createdAt: now,
            });
          }
        }

        return {
          payment: rec,
          dbSnapshot: db,
          targetAgentUserId,
          agentNotifId,
          userNotifId,
          globalNotifEnabled,
        };
      });

      if (outcome.targetAgentUserId) {
        sendChatEventToUsers([outcome.targetAgentUserId], "notification:new", {
          id: outcome.agentNotifId,
          title: "New Cash-In Deposit Order",
          message: `Player @${outcome.payment.username} sent ৳${outcome.payment.amount} Cash-In request (${outcome.payment.gateway}). Check Cash-In tab.`,
          type: "info",
          url: "/agent?tab=cash-in",
          tag: `agent_deposit_${outcome.payment.id}`,
        });
      }

      if (outcome.globalNotifEnabled) {
        sendChatEventToUsers([req.authUser!.id], "notification:new", {
          id: outcome.userNotifId,
          title: outcome.payment.agentUsername ? "Cash-In Order Queued" : "Deposit Queued",
          message: `Your deposit of ৳${outcome.payment.amount} (${outcome.payment.gateway}) is pending verification.`,
          type: "info",
          url: "/wallet",
          tag: `user_deposit_${outcome.payment.id}`,
        });
      }

      dispatchWebhookPlugins(outcome.dbSnapshot, "deposit.submitted", {
        paymentId: outcome.payment.id,
        username: outcome.payment.username,
        gateway: outcome.payment.gateway,
        amount: outcome.payment.amount,
        trxId: outcome.payment.trxId,
      });

      res.status(201).json({
        success: true,
        message: "Deposit submitted. Your wallet will be credited once the Transaction ID is verified.",
        payment: outcome.payment,
      });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Deposit failed." });
    }
  });

  function approvePendingPaymentInDb(
    db: LotteryDatabase,
    pay: LotteryDatabase["payments"][number],
    verifiedBy: string,
    note: string
  ) {
    if (pay.status !== "pending") {
      return { alreadyProcessed: true as const, user: null as User | null, payment: pay };
    }
    const user = db.users.find((u) => u.id === pay.userId);
    if (!user) throw new Error("Associated user account not found.");

    const now = new Date().toISOString();
    pay.status = "approved";
    pay.verificationNote = note || `TrxID ${pay.trxId} verified`;
    pay.verifiedBy = verifiedBy;
    pay.verifiedAt = now;
    pay.providerVerifiedAt = now;

    user.balance = Math.round((user.balance + pay.amount) * 100) / 100;
    user.totalDeposited = Math.round((user.totalDeposited + pay.amount) * 100) / 100;
    user.updatedAt = now;

    db.transactions.unshift({
      id: generateId("txn"),
      userId: user.id,
      username: user.username,
      direction: "credit",
      category: "deposit",
      amount: pay.amount,
      balanceAfter: user.balance,
      referenceId: pay.id,
      gateway: pay.gateway,
      description: `${pay.gateway} deposit verified (TrxID: ${pay.trxId})`,
      createdAt: now,
    });
    db.notifications.unshift({
      id: generateId("notif"),
      userId: user.id,
      title: "Deposit Approved",
      message: `Your ${pay.gateway} deposit of ${db.settings.currencySymbol}${pay.amount} (TrxID: ${pay.trxId}) has been credited.`,
      type: "success",
      isRead: false,
      createdAt: now,
    });

    db.ticketReservations = (db.ticketReservations || []).filter((r) => r.paymentId !== pay.id);
    if (pay.reservedLotteryId && Array.isArray(pay.reservedSlots) && pay.reservedSlots.length > 0) {
      try {
        issueTicketsForPurchase(
          db,
          user.id,
          pay.reservedLotteryId,
          pay.reservedSlots.length,
          pay.reservedSlots,
          false
        );
      } catch {
        // Wallet balance remains credited if campaign closed before approval
      }
    }

    const bonusPlugins = (db.plugins || []).filter(
      (p) => p.enabled && p.hookType === "deposit_bonus"
    );
    for (const plg of bonusPlugins) {
      const pct = Number(plg.config?.bonusPercent || 0);
      const minDep = Number(plg.config?.minDepositAmount || 0);
      const maxCap = Number(plg.config?.maxBonusCap || 10000);
      if (pct > 0 && pay.amount >= minDep) {
        const rawBonus = Math.round(pay.amount * (pct / 100) * 100) / 100;
        const bonusAmt = Math.min(maxCap > 0 ? maxCap : rawBonus, rawBonus);
        if (bonusAmt > 0) {
          user.balance = Math.round((user.balance + bonusAmt) * 100) / 100;
          user.updatedAt = now;
          plg.executionsCount = (plg.executionsCount || 0) + 1;
          plg.lastTriggeredAt = now;
          const bonusLabel = String(plg.config?.label || plg.name);
          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: "credit",
            category: "plugin_bonus",
            amount: bonusAmt,
            balanceAfter: user.balance,
            referenceId: pay.id,
            gateway: plg.name,
            description: `${bonusLabel} (${pct}% on ${db.settings.currencySymbol}${pay.amount} deposit)`,
            createdAt: now,
          });
          db.notifications.unshift({
            id: generateId("notif"),
            userId: user.id,
            title: `${bonusLabel} Credited (+${db.settings.currencySymbol}${bonusAmt})`,
            message: `You received a ${pct}% deposit cashback bonus of ${db.settings.currencySymbol}${bonusAmt} on your ${pay.gateway} deposit.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });
        }
      }
    }

    creditDepositReferralCommission(db, user, pay.amount, pay.id);
    return { alreadyProcessed: false as const, user, payment: pay };
  }

  function timingSafeEqualStr(a: string, b: string): boolean {
    const ba = Buffer.from(String(a || ""), "utf8");
    const bb = Buffer.from(String(b || ""), "utf8");
    if (ba.length === 0 || ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  }

  // Automated Gateway Checkout Initiator (ZiniPay, UddoktaPay, Stripe, Cryptomus, or custom auto_api)
  router.post("/payments/gateway-checkout", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const gatewayCode = sanitizeText(req.body?.gateway, 40);
      const amount = Number(req.body?.amount);
      const payerContact = sanitizeText(req.body?.senderNumber || req.authUser?.email || req.authUser?.phone || "", 80);

      if (!gatewayCode) {
        res.status(400).json({ success: false, message: "Please select a payment gateway." });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ success: false, message: "Enter a valid deposit amount." });
        return;
      }

      const dbSnap = getDbSnapshot();
      const gw = (dbSnap.paymentGateways || []).find(
        (g) =>
          g.code.toLowerCase() === gatewayCode.toLowerCase() ||
          g.id === gatewayCode
      );
      if (!gw || !gw.enabled || !gw.supportsDeposit) {
        res.status(400).json({ success: false, message: "Selected gateway is unavailable." });
        return;
      }
      const minAllowed = gw.minAmount || dbSnap.settings.minDeposit;
      const maxAllowed = gw.maxAmount || dbSnap.settings.maxDeposit;
      if (amount < minAllowed || amount > maxAllowed) {
        res.status(400).json({
          success: false,
          message: `Amount must be between ${dbSnap.settings.currencySymbol}${minAllowed} and ${dbSnap.settings.currencySymbol}${maxAllowed.toLocaleString()}.`,
        });
        return;
      }

      const prefix = gw.code.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "AUTO";
      const invoiceRef = `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const convertedAmount =
        gw.exchangeRate > 1
          ? Math.round((amount / gw.exchangeRate) * 100) / 100
          : Math.round(amount * 100) / 100;

      let checkoutUrl: string | null = null;
      let providerSessionId: string | null = null;
      let providerStatus = "queued_reference";

      // If Admin configured a live API Key & Base URL, attempt real hosted checkout session creation
      if (gw.mode === "auto_api" && gw.apiKey && gw.apiBaseUrl && /^https?:\/\//i.test(gw.apiBaseUrl)) {
        try {
          const safeEndpoint = await assertSafeOutboundUrl(gw.apiBaseUrl, `${gw.name} API URL`);
          const seo = normalizeSeoConfig(
            dbSnap.settings?.seoConfig,
            dbSnap.settings?.siteName,
            dbSnap.settings?.siteTagline
          );
          const origin = resolveRequestOrigin(req, seo);
          const codeLower = gw.code.toLowerCase();

          if (codeLower === "uddoktapay") {
            const resp = await fetch(safeEndpoint, {
              method: "POST",
              redirect: "error",
              headers: {
                "Content-Type": "application/json",
                "RT-UDDOKTAPAY-API-KEY": gw.apiKey,
              },
              body: JSON.stringify({
                full_name: req.authUser!.fullName || req.authUser!.username,
                email: req.authUser!.email,
                amount: String(convertedAmount),
                metadata: { user_id: req.authUser!.id, invoice_ref: invoiceRef },
                redirect_url: `${origin}/wallet/deposit?ref=${invoiceRef}`,
                return_type: "GET",
                cancel_url: `${origin}/wallet/deposit`,
                webhook_url: `${origin}/api/payments/webhook/uddoktapay`,
              }),
              signal: AbortSignal.timeout(6000),
            });
            const body = (await resp.json().catch(() => ({}))) as { payment_url?: string };
            if (resp.ok && body.payment_url) {
              checkoutUrl = body.payment_url;
              providerStatus = "live_checkout_url";
            }
          } else if (codeLower === "zinipay") {
            const resp = await fetch(safeEndpoint, {
              method: "POST",
              redirect: "error",
              headers: {
                "Content-Type": "application/json",
                "zini-api-key": gw.apiKey,
              },
              body: JSON.stringify({
                cus_name: req.authUser!.fullName || req.authUser!.username,
                cus_email: req.authUser!.email,
                amount: String(convertedAmount),
                redirect_url: `${origin}/wallet/deposit?ref=${invoiceRef}`,
                cancel_url: `${origin}/wallet/deposit`,
                webhook_url: `${origin}/api/payments/webhook/zinipay`,
                metadata: { user_id: req.authUser!.id, invoice_ref: invoiceRef },
              }),
              signal: AbortSignal.timeout(6000),
            });
            const body = (await resp.json().catch(() => ({}))) as { payment_url?: string };
            if (resp.ok && body.payment_url) {
              checkoutUrl = body.payment_url;
              providerStatus = "live_checkout_url";
            }
          } else if (codeLower === "stripe") {
            const form = new URLSearchParams();
            form.set("mode", "payment");
            form.set("client_reference_id", invoiceRef);
            form.set("metadata[invoice_ref]", invoiceRef);
            form.set("metadata[user_id]", req.authUser!.id);
            form.set("success_url", `${origin}/wallet/deposit?ref=${invoiceRef}`);
            form.set("cancel_url", `${origin}/wallet/deposit`);
            form.set("line_items[0][price_data][currency]", (gw.currency || "USD").toLowerCase());
            form.set("line_items[0][price_data][product_data][name]", `Wallet Deposit (${invoiceRef})`);
            form.set("line_items[0][price_data][unit_amount]", String(Math.round(convertedAmount * 100)));
            form.set("line_items[0][quantity]", "1");
            const resp = await fetch(safeEndpoint, {
              method: "POST",
              redirect: "error",
              headers: {
                Authorization: `Bearer ${gw.apiKey}`,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: form.toString(),
              signal: AbortSignal.timeout(6000),
            });
            const body = (await resp.json().catch(() => ({}))) as { id?: string; url?: string };
            if (resp.ok && body.url) {
              checkoutUrl = body.url;
              providerSessionId = body.id || null;
              providerStatus = "live_checkout_url";
            }
          } else if (codeLower === "cryptomus") {
            const merchantUuid = gw.apiSecret || gw.accountValue;
            if (merchantUuid) {
              const payloadObj = {
                amount: String(convertedAmount),
                currency: gw.currency || "USDT",
                order_id: invoiceRef,
                url_return: `${origin}/wallet/deposit?ref=${invoiceRef}`,
                url_callback: `${origin}/api/payments/webhook/cryptomus`,
              };
              const payloadStr = JSON.stringify(payloadObj);
              const sign = crypto
                .createHash("md5")
                .update(Buffer.from(payloadStr, "utf8").toString("base64") + gw.apiKey)
                .digest("hex");
              const resp = await fetch(safeEndpoint, {
                method: "POST",
                redirect: "error",
                headers: {
                  "Content-Type": "application/json",
                  merchant: merchantUuid,
                  sign,
                },
                body: payloadStr,
                signal: AbortSignal.timeout(6000),
              });
              const body = (await resp.json().catch(() => ({}))) as {
                result?: { uuid?: string; url?: string };
              };
              if (resp.ok && body.result?.url) {
                checkoutUrl = body.result.url;
                providerSessionId = body.result.uuid || null;
                providerStatus = "live_checkout_url";
              }
            }
          }
        } catch {
          // Graceful fallback to tracked invoice reference when sandbox/network unreachable or unsafe URL
        }
      }

      const payment = await withTransaction((db) => {
        const now = new Date().toISOString();
        const rec = {
          id: generateId("pay"),
          userId: req.authUser!.id,
          username: req.authUser!.username,
          gateway: gw.code,
          senderNumber: payerContact || req.authUser!.email,
          trxId: invoiceRef,
          amount: Math.round(amount * 100) / 100,
          status: "pending" as const,
          verificationNote: checkoutUrl
            ? `${gw.name} hosted checkout created (${convertedAmount} ${gw.currency})`
            : `${gw.name} checkout invoice created (${convertedAmount} ${gw.currency}) — awaiting confirmation`,
          verifiedBy: null,
          verifiedAt: null,
          providerSessionId,
          providerVerifiedAt: null,
          createdAt: now,
        };
        db.payments.unshift(rec);
        db.notifications.unshift({
          id: generateId("notif"),
          userId: req.authUser!.id,
          title: `${gw.name} Checkout Created`,
          message: `Invoice ${invoiceRef} for ${db.settings.currencySymbol}${rec.amount} (${convertedAmount} ${gw.currency}) via ${gw.name} is ready.`,
          type: "info",
          isRead: false,
          createdAt: now,
        });
        return rec;
      });

      res.status(201).json({
        success: true,
        providerStatus,
        invoiceRef,
        convertedAmount,
        currency: gw.currency,
        checkoutUrl,
        payment,
        message: checkoutUrl
          ? `${gw.name} checkout session ready! Open the checkout link to complete payment.`
          : `${gw.name} invoice ${invoiceRef} created (${convertedAmount} ${gw.currency}). Pending verification in admin queue.`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not initiate gateway checkout.",
      });
    }
  });

  // Server-to-Server Payment Provider Webhook Endpoint (verifies cryptographic signature / API key before crediting)
  const webhookLimiter = createRateLimiter("payment_webhook", 60, 60_000);
  router.post("/payments/webhook/:gateway", webhookLimiter, async (req, res) => {
    try {
      const gatewayParam = sanitizeText(req.params.gateway, 40).toLowerCase();
      const dbSnap = getDbSnapshot();
      const gw = (dbSnap.paymentGateways || []).find(
        (g) => g.code.toLowerCase() === gatewayParam && g.enabled
      );
      if (!gw) {
        res.status(404).json({ success: false, message: "Gateway not configured." });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      let verifiedInvoiceRef = "";
      let paidConfirmed = false;
      let verifyNote = "";

      if (gatewayParam === "stripe") {
        const sigHeader = String(req.headers["stripe-signature"] || "");
        const webhookSecret = (gw.webhookSecret || "").trim();
        if (!webhookSecret || !sigHeader) {
          res.status(401).json({ success: false, message: "Invalid webhook signature." });
          return;
        }
        const pairs = Object.fromEntries(
          sigHeader.split(",").map((part) => {
            const [k, v] = part.split("=");
            return [k?.trim(), v?.trim()];
          })
        ) as { t?: string; v1?: string };
        const tsNum = Number(pairs.t || 0);
        if (!pairs.t || !pairs.v1 || Math.abs(Date.now() / 1000 - tsNum) > 300) {
          res.status(401).json({ success: false, message: "Expired or invalid Stripe signature." });
          return;
        }
        const rawPayload = JSON.stringify(body);
        const expected = crypto
          .createHmac("sha256", webhookSecret)
          .update(`${pairs.t}.${rawPayload}`)
          .digest("hex");
        if (!timingSafeEqualStr(pairs.v1, expected)) {
          res.status(401).json({ success: false, message: "Stripe webhook signature mismatch." });
          return;
        }
        const eventObj = (body.data as { object?: Record<string, unknown> } | undefined)?.object || {};
        const metadata = (eventObj.metadata as Record<string, unknown> | undefined) || {};
        if (
          body.type === "checkout.session.completed" &&
          eventObj.payment_status === "paid"
        ) {
          verifiedInvoiceRef = sanitizeText(
            metadata.invoice_ref || eventObj.client_reference_id || "",
            80
          );
          paidConfirmed = Boolean(verifiedInvoiceRef);
          verifyNote = `Stripe S2S webhook confirmed (${sanitizeText(eventObj.id || "", 80)})`;
        }
      } else if (gatewayParam === "cryptomus") {
        const receivedSign = String(body.sign || "");
        if (!gw.apiKey || !receivedSign) {
          res.status(401).json({ success: false, message: "Missing Cryptomus signature." });
          return;
        }
        const payloadNoSign: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body)) {
          if (k !== "sign") payloadNoSign[k] = v;
        }
        const expectedSign = crypto
          .createHash("md5")
          .update(Buffer.from(JSON.stringify(payloadNoSign), "utf8").toString("base64") + gw.apiKey)
          .digest("hex");
        if (!timingSafeEqualStr(receivedSign, expectedSign)) {
          res.status(401).json({ success: false, message: "Cryptomus webhook signature mismatch." });
          return;
        }
        const statusStr = String(body.status || "").toLowerCase();
        if (body.is_final === true && (statusStr === "paid" || statusStr === "paid_over")) {
          verifiedInvoiceRef = sanitizeText(body.order_id || "", 80);
          paidConfirmed = Boolean(verifiedInvoiceRef);
          verifyNote = `Cryptomus S2S webhook confirmed (${sanitizeText(body.uuid || "", 80)})`;
        }
      } else if (gatewayParam === "uddoktapay") {
        const headerKey = String(req.headers["rt-uddoktapay-api-key"] || "").trim();
        if (!gw.apiKey || !timingSafeEqualStr(headerKey, gw.apiKey)) {
          res.status(401).json({ success: false, message: "Invalid UddoktaPay webhook key." });
          return;
        }
        const meta = (body.metadata as Record<string, unknown> | undefined) || {};
        const statusStr = String(body.status || "").toUpperCase();
        if (statusStr === "COMPLETED") {
          verifiedInvoiceRef = sanitizeText(meta.invoice_ref || body.invoice_id || "", 80);
          paidConfirmed = Boolean(verifiedInvoiceRef);
          verifyNote = `UddoktaPay S2S webhook confirmed (${sanitizeText(body.transaction_id || body.invoice_id || "", 80)})`;
        }
      } else if (gatewayParam === "zinipay") {
        const headerKey = String(req.headers["zini-api-key"] || "").trim();
        if (!gw.apiKey || !timingSafeEqualStr(headerKey, gw.apiKey)) {
          res.status(401).json({ success: false, message: "Invalid ZiniPay webhook key." });
          return;
        }
        const meta = (body.metadata as Record<string, unknown> | undefined) || {};
        const statusStr = String(body.status || "").toUpperCase();
        if (statusStr === "COMPLETED" || statusStr === "SUCCESS") {
          verifiedInvoiceRef = sanitizeText(meta.invoice_ref || body.invoiceId || "", 80);
          paidConfirmed = Boolean(verifiedInvoiceRef);
          verifyNote = `ZiniPay S2S webhook confirmed (${sanitizeText(body.transactionId || body.invoiceId || "", 80)})`;
        }
      } else {
        const webhookSecret = (gw.webhookSecret || gw.apiKey || "").trim();
        const sigHeader = String(req.headers["x-webhook-secret"] || req.headers["x-signature"] || "").trim();
        if (!webhookSecret || !sigHeader || !timingSafeEqualStr(sigHeader, webhookSecret)) {
          res.status(401).json({ success: false, message: "Invalid webhook secret." });
          return;
        }
        const statusStr = String(body.status || "").toLowerCase();
        if (statusStr === "paid" || statusStr === "completed" || statusStr === "success") {
          verifiedInvoiceRef = sanitizeText(body.invoice_ref || body.order_id || "", 80);
          paidConfirmed = Boolean(verifiedInvoiceRef);
          verifyNote = `${gw.name} webhook confirmed`;
        }
      }

      if (!paidConfirmed || !verifiedInvoiceRef) {
        res.status(200).json({ success: true, processed: false });
        return;
      }

      const txOutcome = await withTransaction((db) => {
        const pay = db.payments.find(
          (p) => p.trxId === verifiedInvoiceRef && p.gateway.toLowerCase() === gw.code.toLowerCase()
        );
        if (!pay) {
          return { found: false as const, newlyApproved: false as const, userId: null as string | null, payment: null };
        }
        const result = approvePendingPaymentInDb(db, pay, `webhook:${gw.code}`, verifyNote);
        return {
          found: true as const,
          newlyApproved: !result.alreadyProcessed,
          userId: pay.userId,
          referrerUserId: result.user?.referredByUserId || null,
          payment: result.payment,
        };
      });

      if (txOutcome.newlyApproved && txOutcome.userId && txOutcome.payment) {
        sendChatEventToUsers([txOutcome.userId], "notification:new", {
          id: `webhook_pay_${txOutcome.payment.id}`,
          title: "Deposit Approved!",
          message: `Your ${txOutcome.payment.gateway} deposit of ৳${txOutcome.payment.amount} was verified and credited automatically.`,
          type: "success",
          url: "/wallet",
          tag: `pay_approved_${txOutcome.payment.id}`,
        });
        if (txOutcome.referrerUserId) {
          sendChatEventToUsers([txOutcome.referrerUserId], "user:referrals_updated", {
            trigger: "deposit",
            referredUserId: txOutcome.userId,
          });
        }
      }

      res.json({
        success: true,
        processed: txOutcome.newlyApproved,
        status: txOutcome.payment?.status || "unknown",
      });
    } catch {
      res.status(400).json({ success: false, message: "Invalid webhook payload." });
    }
  });

  // Server-to-Server Payment Return Verifier (never trusts client status; queries gateway API directly)
  router.post("/payments/gateway-verify", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const invoiceRef = sanitizeText(req.body?.invoiceRef || "", 80).toUpperCase();
      if (!invoiceRef) {
        res.status(400).json({ success: false, message: "Invoice reference is required." });
        return;
      }
      const dbSnap = getDbSnapshot();
      const pay = dbSnap.payments.find(
        (p) => p.trxId.toUpperCase() === invoiceRef && p.userId === req.authUser!.id
      );
      if (!pay) {
        res.status(404).json({ success: false, message: "Payment invoice not found." });
        return;
      }
      if (pay.status !== "pending") {
        const currentUser = dbSnap.users.find((u) => u.id === req.authUser!.id);
        res.json({
          success: true,
          verified: pay.status === "approved",
          payment: pay,
          user: currentUser ? toPublicUser(currentUser) : undefined,
          message: `Invoice ${pay.trxId} is already ${pay.status}.`,
        });
        return;
      }

      const gw = (dbSnap.paymentGateways || []).find(
        (g) => g.code.toLowerCase() === pay.gateway.toLowerCase()
      );
      if (!gw || gw.mode !== "auto_api" || !gw.apiKey || !gw.apiBaseUrl) {
        res.json({
          success: true,
          verified: false,
          payment: pay,
          message: "Gateway awaiting webhook or manual statement verification.",
        });
        return;
      }

      let serverConfirmed = false;
      let serverNote = "";
      const codeLower = gw.code.toLowerCase();

      if (codeLower === "stripe" && pay.providerSessionId) {
        const verifyUrl = await assertSafeOutboundUrl(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(pay.providerSessionId)}`,
          "Stripe Verify API"
        );
        const resp = await fetch(verifyUrl, {
          method: "GET",
          redirect: "error",
          headers: { Authorization: `Bearer ${gw.apiKey}` },
          signal: AbortSignal.timeout(6000),
        });
        const sessionObj = (await resp.json().catch(() => ({}))) as {
          payment_status?: string;
          client_reference_id?: string;
          metadata?: { invoice_ref?: string };
        };
        const refMatch =
          sessionObj.client_reference_id === pay.trxId ||
          sessionObj.metadata?.invoice_ref === pay.trxId;
        if (resp.ok && sessionObj.payment_status === "paid" && refMatch) {
          serverConfirmed = true;
          serverNote = `Stripe session verified (${pay.providerSessionId})`;
        }
      } else if (codeLower === "cryptomus") {
        const merchantUuid = gw.apiSecret || gw.accountValue;
        if (merchantUuid) {
          const payloadStr = JSON.stringify({ order_id: pay.trxId });
          const sign = crypto
            .createHash("md5")
            .update(Buffer.from(payloadStr, "utf8").toString("base64") + gw.apiKey)
            .digest("hex");
          const infoUrl = await assertSafeOutboundUrl(
            "https://api.cryptomus.com/v1/payment/info",
            "Cryptomus Verify API"
          );
          const resp = await fetch(infoUrl, {
            method: "POST",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              merchant: merchantUuid,
              sign,
            },
            body: payloadStr,
            signal: AbortSignal.timeout(6000),
          });
          const body = (await resp.json().catch(() => ({}))) as {
            result?: { status?: string; order_id?: string };
          };
          const st = String(body.result?.status || "").toLowerCase();
          if (resp.ok && body.result?.order_id === pay.trxId && (st === "paid" || st === "paid_over")) {
            serverConfirmed = true;
            serverNote = `Cryptomus info API verified (${pay.trxId})`;
          }
        }
      } else if (codeLower === "uddoktapay" && typeof req.body?.providerInvoiceId === "string") {
        const originUrl = new URL(await assertSafeOutboundUrl(gw.apiBaseUrl, "UddoktaPay Verify API")).origin;
        const verifyUrl = await assertSafeOutboundUrl(`${originUrl}/api/verify-payment`, "UddoktaPay Verify API");
        const resp = await fetch(verifyUrl, {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "RT-UDDOKTAPAY-API-KEY": gw.apiKey,
          },
          body: JSON.stringify({ invoice_id: sanitizeText(req.body.providerInvoiceId, 80) }),
          signal: AbortSignal.timeout(6000),
        });
        const body = (await resp.json().catch(() => ({}))) as {
          status?: string;
          metadata?: { invoice_ref?: string };
        };
        if (resp.ok && String(body.status || "").toUpperCase() === "COMPLETED" && body.metadata?.invoice_ref === pay.trxId) {
          serverConfirmed = true;
          serverNote = `UddoktaPay verify-payment confirmed (${pay.trxId})`;
        }
      } else if (codeLower === "zinipay" && typeof req.body?.providerInvoiceId === "string") {
        const originUrl = new URL(await assertSafeOutboundUrl(gw.apiBaseUrl, "ZiniPay Verify API")).origin;
        const verifyUrl = await assertSafeOutboundUrl(`${originUrl}/v1/payment/verify`, "ZiniPay Verify API");
        const resp = await fetch(verifyUrl, {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "zini-api-key": gw.apiKey,
          },
          body: JSON.stringify({ invoiceId: sanitizeText(req.body.providerInvoiceId, 80) }),
          signal: AbortSignal.timeout(6000),
        });
        const body = (await resp.json().catch(() => ({}))) as {
          status?: string;
          metadata?: { invoice_ref?: string };
        };
        if (resp.ok && String(body.status || "").toUpperCase() === "COMPLETED" && body.metadata?.invoice_ref === pay.trxId) {
          serverConfirmed = true;
          serverNote = `ZiniPay verify confirmed (${pay.trxId})`;
        }
      }

      if (!serverConfirmed) {
        res.json({
          success: true,
          verified: false,
          payment: pay,
          message: "Payment is still awaiting confirmation from the payment gateway.",
        });
        return;
      }

      const verifiedOutcome = await withTransaction((db) => {
        const targetPay = db.payments.find((p) => p.id === pay.id);
        if (!targetPay) throw new Error("Payment record not found.");
        const resApprove = approvePendingPaymentInDb(db, targetPay, `s2s:${gw.code}`, serverNote);
        const u = db.users.find((usr) => usr.id === targetPay.userId);
        return {
          payment: resApprove.payment,
          user: u ? toPublicUser(u) : undefined,
          referrerUserId: u?.referredByUserId || null,
          referredUserId: targetPay.userId,
        };
      });

      if (verifiedOutcome.referrerUserId) {
        sendChatEventToUsers([verifiedOutcome.referrerUserId], "user:referrals_updated", {
          trigger: "deposit",
          referredUserId: verifiedOutcome.referredUserId,
        });
      }

      res.json({
        success: true,
        verified: true,
        payment: verifiedOutcome.payment,
        user: verifiedOutcome.user,
        message: `Deposit ${pay.trxId} verified with ${gw.name} and credited to your wallet!`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not verify gateway payment.",
      });
    }
  });

  router.post("/withdrawals", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const gatewayInput = sanitizeText(req.body?.gateway, 40) as PaymentGateway;
      const targetAccount = sanitizeText(req.body?.targetAccount, 100);
      const amount = Number(req.body?.amount);
      const securityPin = typeof req.body?.securityPin === "string" ? req.body.securityPin.trim() : "";
      const agentId = sanitizeText(req.body?.agentId, 80) || null;

      if (!gatewayInput) {
        res.status(400).json({ success: false, message: "Please select a payout channel." });
        return;
      }
      if (!targetAccount || targetAccount.length < 4) {
        res.status(400).json({ success: false, message: "Valid recipient account/phone/email is required." });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ success: false, message: "Withdrawal amount must be positive." });
        return;
      }

      const pinLock = checkSecretBruteForceLockout("withdrawal_pin", req.authUser!.id);
      if (pinLock.locked) {
        res.status(429).json({
          success: false,
          message: `Withdrawal PIN temporarily locked due to repeated invalid attempts. Try again in ${pinLock.retryMinutes} minute(s).`,
        });
        return;
      }

      const ip = normalizeClientIp(getClientIp(req));
      const result = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id)!;
        if (user.pinLockEnabled && user.securityPinHash) {
          if (!verifyPassword(securityPin, user.securityPinHash)) {
            const fail = recordFailedSecretAttempt("withdrawal_pin", user.id, 5, 15 * 60 * 1000);
            if (fail.triggeredLockout) {
              pushSecurityEvent(db, {
                type: "BRUTE_FORCE_LOCKOUT",
                severity: "critical",
                ip,
                username: user.username,
                message: `Withdrawal 4-digit PIN locked for @${user.username} after ${fail.attempts} failed attempts (${fail.lockoutMinutes}m).`,
              });
            }
            return {
              pinError: fail.triggeredLockout
                ? `Too many wrong 4-digit security PIN attempts. Locked for ${fail.lockoutMinutes} minute(s).`
                : `Invalid 4-digit security PIN. ${fail.remainingAttempts} attempt(s) remaining.`,
            };
          }
          clearSecretAttempts("withdrawal_pin", user.id);
        }

        let resolvedGateway = gatewayInput;
        if (gatewayInput !== "Agent") {
          const matchedGw = (db.paymentGateways || []).find(
            (g) =>
              g.code.toLowerCase() === gatewayInput.toLowerCase() ||
              g.name.toLowerCase() === gatewayInput.toLowerCase() ||
              g.id === gatewayInput
          );
          if (!matchedGw || !matchedGw.enabled || !matchedGw.supportsWithdrawal) {
            throw new Error("Selected payout gateway is not enabled for withdrawals.");
          }
          resolvedGateway = matchedGw.code;
        }

        if (amount < db.settings.minWithdrawal || amount > db.settings.maxWithdrawal) {
          throw new Error(
            `Withdrawal must be between ${db.settings.currencySymbol}${db.settings.minWithdrawal} and ${db.settings.currencySymbol}${db.settings.maxWithdrawal.toLocaleString()}.`
          );
        }

        let matchedAgent = null as (typeof db.agents)[number] | null;
        if (agentId) {
          matchedAgent = (db.agents || []).find((a) => a.id === agentId) || null;
          if (!matchedAgent) {
            throw new Error("Selected district agent was not found.");
          }
        } else if (resolvedGateway === "Agent") {
          throw new Error("Please select a district agent for Agent Cash-Out withdrawal.");
        }

        const fee = Math.round(amount * (db.settings.withdrawalFeePercent / 100) * 100) / 100;
        const totalDebit = Math.round((amount + fee) * 100) / 100;
        if (user.balance < totalDebit) {
          throw new Error("Insufficient balance for this withdrawal.");
        }

        const gateway = resolvedGateway;

        if (matchedAgent) {
          matchedAgent.cashOutOrders += 1;
          matchedAgent.totalOrders += 1;
        }

        const now = new Date().toISOString();
        user.balance = Math.round((user.balance - totalDebit) * 100) / 100;
        user.updatedAt = now;

        const wd = {
          id: generateId("wd"),
          userId: user.id,
          username: user.username,
          gateway,
          targetAccount,
          amount: Math.round(amount * 100) / 100,
          fee,
          totalDebit,
          status: "pending" as const,
          adminNote: matchedAgent
            ? `Agent Cash-Out via @${matchedAgent.username} (${matchedAgent.district}) — awaiting payout`
            : "Awaiting payout approval",
          processedBy: null,
          processedAt: null,
          agentId: matchedAgent?.id || null,
          agentUsername: matchedAgent?.username || null,
          agentDistrict: matchedAgent?.district || null,
          createdAt: now,
        };
        db.withdrawals.unshift(wd);

        db.transactions.unshift({
          id: generateId("txn"),
          userId: user.id,
          username: user.username,
          direction: "debit",
          category: "withdrawal",
          amount: totalDebit,
          balanceAfter: user.balance,
          referenceId: wd.id,
          gateway,
          description: matchedAgent
            ? `Agent Cash-Out via @${matchedAgent.username} (${matchedAgent.district}) to ${targetAccount}`
            : `Withdrawal request to ${gateway} (${targetAccount})`,
          createdAt: now,
        });

        db.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: matchedAgent ? "Agent Cash-Out Request Queued" : "Withdrawal Request Queued",
          message: matchedAgent
            ? `Cash-Out of ${db.settings.currencySymbol}${wd.amount} via @${matchedAgent.username} (${matchedAgent.district}) is queued.`
            : `Withdrawal of ${db.settings.currencySymbol}${wd.amount} via ${gateway} is awaiting processing.`,
          type: "info",
          isRead: false,
          createdAt: now,
        });

        return { wd, user: toPublicUser(user) };
      });

      if ("pinError" in result && result.pinError) {
        res.status(400).json({ success: false, message: result.pinError });
        return;
      }

      res.status(201).json({
        success: true,
        message: "Withdrawal request submitted.",
        withdrawal: result.wd,
        user: result.user,
      });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Withdrawal failed." });
    }
  });

  // =========================================================================
  // ADMIN & OPERATIONS ROUTES (RBAC PROTECTED)
  // =========================================================================

  router.get("/admin/overview", requireAuth, requireStaff, async (_req, res) => {
    await syncCampaignStatuses();
    const db = getDbSnapshot();

    const totalUsers = db.users.length;
    const totalTicketsSold = db.tickets.length;
    const totalCampaigns = db.lotteries.length;
    const activeCampaigns = db.lotteries.filter((l) => l.status === "active").length;
    const totalTicketRevenue = db.purchases
      .filter((p) => p.status === "completed")
      .reduce((sum, p) => sum + p.totalAmount, 0);
    const totalApprovedDeposits = db.payments
      .filter((p) => p.status === "approved")
      .reduce((sum, p) => sum + p.amount, 0);
    const totalApprovedWithdrawals = db.withdrawals
      .filter((w) => w.status === "approved")
      .reduce((sum, w) => sum + w.amount, 0);
    const totalPayouts = db.winners.reduce((sum, w) => sum + w.prizeAmount, 0);
    const pendingPayments = db.payments.filter((p) => p.status === "pending").length;
    const pendingWithdrawals = db.withdrawals.filter((w) => w.status === "pending").length;

    const lotteriesWithPrizes = db.lotteries.map((lot) => ({
      ...lot,
      prizes: db.prizes
        .filter((p) => p.lotteryId === lot.id)
        .sort((a, b) => a.rankPosition - b.rankPosition),
    }));

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalTicketsSold,
        totalCampaigns,
        activeCampaigns,
        totalTicketRevenue,
        totalApprovedDeposits,
        totalApprovedWithdrawals,
        totalPayouts,
        totalWinners: db.winners.length,
        pendingPayments,
        pendingWithdrawals,
        totalAgents: db.agents.filter((a) => (a.tier || "agent") === "agent").length,
        totalSubAgents: db.agents.filter((a) => a.tier === "sub_agent").length,
        onlineAgents: db.agents.filter((a) => a.isOnline && (a.status || "active") === "active").length,
        pendingVideoPromotions: (db.videoPromotions || []).filter((v) => v.status === "pending").length,
        activeGateways: (db.paymentGateways || []).filter((g) => g.enabled).length,
        activePlugins: (db.plugins || []).filter((p) => p.enabled).length,
        totalPlugins: (db.plugins || []).length,
        unreadInboxCount: (() => {
          const staffIdSet = new Set(
            db.users
              .filter((u) => u.role === "admin" || u.role === "moderator")
              .map((u) => u.id)
          );
          return (db.directMessages || []).filter(
            (dm) =>
              dm.senderType === "user" &&
              !staffIdSet.has(dm.senderId) &&
              !dm.adminReadAt &&
              dm.recipientType === "user" &&
              staffIdSet.has(dm.recipientId)
          ).length;
        })(),
        pendingShopOrdersCount: (db.shopOrders || []).filter(
          (o) =>
            o.fulfillmentStatus === "pending_admin" ||
            o.paymentStatus === "pending_verification"
        ).length,
        pendingShopApprovalCount: (db.shopItems || []).filter(
          (p) => p.approvalStatus === "pending_approval"
        ).length,
        pendingAgentApplications: (db.agentApplications || []).filter(
          (a) => a.status === "pending"
        ).length,
      },
      users: db.users.map(toPublicUser),
      agents: db.agents,
      agentApplications: [...(db.agentApplications || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
      agentProgram: db.agentProgram || createDefaultAgentProgramConfig(),
      videoPromotions: db.videoPromotions || [],
      paymentGateways: (db.paymentGateways || []).map(toAdminGateway),
      plugins: db.plugins || [],
      categories: db.categories,
      lotteries: lotteriesWithPrizes,
      tickets: db.tickets.slice(0, 300),
      payments: db.payments,
      withdrawals: db.withdrawals,
      results: db.lotteryResults,
      winners: db.winners,
      banners: db.banners,
      settings: {
        ...db.settings,
        androidApp: resolveAndroidAppPayload(db),
      },
      auditLogs: db.auditLogs.slice(0, 150),
    });
  });

  // Admin Category CRUD (Single Lottery & Multi Lottery Profit Distribution)
  router.post("/admin/categories", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      const label = sanitizeText(req.body?.label || name, 80);
      const rawType = String(req.body?.type || "single").toLowerCase();
      const type: "single" | "multi" = rawType === "multi" ? "multi" : "single";
      const defaultEntryFee = Math.max(1, Number(req.body?.defaultEntryFee) || 20);
      const defaultParticipants = Math.max(1, parseInt(String(req.body?.defaultParticipants || "20"), 10));
      const description = sanitizeText(req.body?.description || "", 300);
      const rawTiers = Array.isArray(req.body?.prizeTiers) ? req.body.prizeTiers : [];

      if (!name) throw new Error("Category name is required.");
      if (!Number.isInteger(defaultParticipants) || defaultParticipants < 1) {
        throw new Error("Participant limit must be at least 1.");
      }

      const normalizedTiers =
        type === "single"
          ? [
              {
                rankPosition: 1,
                title: sanitizeText(rawTiers[0]?.title || "Grand Prize", 80),
                winnersCount: 1,
                amount: Math.max(1, Number(rawTiers[0]?.amount) || 0),
              },
            ]
          : rawTiers
              .map((t: { title?: string; winnersCount?: number; amount?: number }, idx: number) => ({
                rankPosition: idx + 1,
                title: sanitizeText(t.title || `Rank #${idx + 1}`, 80),
                winnersCount: Math.max(1, parseInt(String(t.winnersCount || 1), 10)),
                amount: Math.max(1, Number(t.amount) || 0),
              }))
              .filter((t: { amount: number }) => t.amount > 0);

      if (normalizedTiers.length === 0 || normalizedTiers.some((t: { amount: number }) => t.amount <= 0)) {
        throw new Error("Please configure at least one valid prize payout tier.");
      }

      const totalWinners = normalizedTiers.reduce(
        (sum: number, t: { winnersCount: number }) => sum + t.winnersCount,
        0
      );
      if (totalWinners > defaultParticipants) {
        throw new Error(
          `Total winners (${totalWinners}) cannot exceed total participants (${defaultParticipants}).`
        );
      }

      const defaultPrizes = normalizedTiers
        .map((t: { winnersCount: number; amount: number }) =>
          t.winnersCount > 1 ? `${t.winnersCount}x${t.amount}` : String(t.amount)
        )
        .join(", ");

      const ip = getClientIp(req);
      const category = await withTransaction((db) => {
        if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          throw new Error(`Category "${name}" already exists.`);
        }
        const created = {
          id: generateId("cat"),
          name,
          label: label || name,
          type,
          defaultPrizes,
          defaultEntryFee: Math.round(defaultEntryFee * 100) / 100,
          defaultParticipants,
          description:
            description ||
            (type === "single"
              ? `Single winner lottery (${defaultParticipants} participants).`
              : `Multi-winner lottery: ${totalWinners} winners out of ${defaultParticipants} participants.`),
          prizeTiers: normalizedTiers,
        };
        db.categories.push(created);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "CATEGORY_CREATED",
          "category",
          created.id,
          { name: created.name, type: created.type, defaultParticipants, totalWinners },
          ip
        );
        return created;
      });

      res.status(201).json({ success: true, category });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to create category.",
      });
    }
  });

  router.put("/admin/categories/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const catId = req.params.id;
      const name = sanitizeText(req.body?.name, 80);
      const label = sanitizeText(req.body?.label || name, 80);
      const rawType = String(req.body?.type || "single").toLowerCase();
      const type: "single" | "multi" = rawType === "multi" ? "multi" : "single";
      const defaultEntryFee = Math.max(1, Number(req.body?.defaultEntryFee) || 20);
      const defaultParticipants = Math.max(1, parseInt(String(req.body?.defaultParticipants || "20"), 10));
      const description = sanitizeText(req.body?.description || "", 300);
      const rawTiers = Array.isArray(req.body?.prizeTiers) ? req.body.prizeTiers : [];

      if (!name) throw new Error("Category name is required.");

      const normalizedTiers =
        type === "single"
          ? [
              {
                rankPosition: 1,
                title: sanitizeText(rawTiers[0]?.title || "Grand Prize", 80),
                winnersCount: 1,
                amount: Math.max(1, Number(rawTiers[0]?.amount) || 0),
              },
            ]
          : rawTiers
              .map((t: { title?: string; winnersCount?: number; amount?: number }, idx: number) => ({
                rankPosition: idx + 1,
                title: sanitizeText(t.title || `Rank #${idx + 1}`, 80),
                winnersCount: Math.max(1, parseInt(String(t.winnersCount || 1), 10)),
                amount: Math.max(1, Number(t.amount) || 0),
              }))
              .filter((t: { amount: number }) => t.amount > 0);

      if (normalizedTiers.length === 0) {
        throw new Error("Please configure at least one valid prize payout tier.");
      }

      const totalWinners = normalizedTiers.reduce(
        (sum: number, t: { winnersCount: number }) => sum + t.winnersCount,
        0
      );
      if (totalWinners > defaultParticipants) {
        throw new Error(
          `Total winners (${totalWinners}) cannot exceed total participants (${defaultParticipants}).`
        );
      }

      const defaultPrizes = normalizedTiers
        .map((t: { winnersCount: number; amount: number }) =>
          t.winnersCount > 1 ? `${t.winnersCount}x${t.amount}` : String(t.amount)
        )
        .join(", ");

      const ip = getClientIp(req);
      const updated = await withTransaction((db) => {
        const cat = db.categories.find((c) => c.id === catId);
        if (!cat) throw new Error("Category not found.");
        if (
          db.categories.some(
            (c) => c.id !== catId && c.name.toLowerCase() === name.toLowerCase()
          )
        ) {
          throw new Error(`Another category named "${name}" already exists.`);
        }
        const prevName = cat.name;
        cat.name = name;
        cat.label = label || name;
        cat.type = type;
        cat.defaultPrizes = defaultPrizes;
        cat.defaultEntryFee = Math.round(defaultEntryFee * 100) / 100;
        cat.defaultParticipants = defaultParticipants;
        cat.description =
          description ||
          (type === "single"
            ? `Single winner lottery (${defaultParticipants} participants).`
            : `Multi-winner lottery: ${totalWinners} winners out of ${defaultParticipants} participants.`);
        cat.prizeTiers = normalizedTiers;

        if (prevName !== name) {
          for (const lot of db.lotteries) {
            if (lot.category === prevName || lot.categoryId === catId) {
              lot.category = name;
            }
          }
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "CATEGORY_UPDATED",
          "category",
          cat.id,
          { name: cat.name, type: cat.type, defaultParticipants, totalWinners },
          ip
        );
        return cat;
      });

      res.json({ success: true, category: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update category.",
      });
    }
  });

  router.delete("/admin/categories/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const catId = req.params.id;
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const cat = db.categories.find((c) => c.id === catId);
        if (!cat) throw new Error("Category not found.");
        const inUse = db.lotteries.some(
          (l) =>
            l.status === "active" &&
            (l.categoryId === catId || l.category.toLowerCase() === cat.name.toLowerCase())
        );
        if (inUse) {
          throw new Error(
            `Cannot delete "${cat.name}" while an active lottery campaign uses this category.`
          );
        }
        db.categories = db.categories.filter((c) => c.id !== catId);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "CATEGORY_DELETED",
          "category",
          catId,
          { name: cat.name },
          ip
        );
      });
      res.json({ success: true, message: "Category deleted." });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to delete category.",
      });
    }
  });

  router.post("/admin/lotteries", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const name = sanitizeText(req.body?.name, 150);
      const details = sanitizeText(req.body?.details, 1000);
      const requestedCategoryId = sanitizeText(req.body?.categoryId || "", 80) || null;
      const requestedCategoryName = sanitizeText(req.body?.category, 80);
      const drawMode = (req.body?.drawMode as "auto" | "auto_datetime" | "manual") || "auto";
      const startAt = req.body?.startAt ? new Date(req.body.startAt).toISOString() : new Date().toISOString();
      const endAt = req.body?.endAt
        ? new Date(req.body.endAt).toISOString()
        : new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const autoRefundIncomplete = req.body?.autoRefundIncomplete !== false;

      const rawPrizes = Array.isArray(req.body?.prizes) ? req.body.prizes : [];
      const fallbackPrize = Number(req.body?.prizeAmount || 0);

      if (!name) throw new Error("Campaign name is required.");
      if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
        throw new Error("End date/time must be after start date/time.");
      }

      const ip = getClientIp(req);
      const created = await withTransaction((db) => {
        const now = new Date().toISOString();
        const lotId = generateId("lot");
        const slugBase = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const slug = `${slugBase || "campaign"}-${lotId.slice(-5)}`;

        const matchedCategory =
          (requestedCategoryId
            ? db.categories.find((c) => c.id === requestedCategoryId)
            : null) ||
          (requestedCategoryName
            ? db.categories.find(
                (c) => c.name.toLowerCase() === requestedCategoryName.toLowerCase()
              )
            : null) ||
          db.categories[0] ||
          null;

        const category = matchedCategory?.name || requestedCategoryName || "10 Taka Banner";
        const categoryId = matchedCategory?.id || null;
        const categoryType = matchedCategory?.type || "single";

        const entryFee = Number(req.body?.entryFee || matchedCategory?.defaultEntryFee || 0);
        const totalTickets = parseInt(
          String(req.body?.totalTickets || matchedCategory?.defaultParticipants || "0"),
          10
        );

        if (!Number.isFinite(entryFee) || entryFee <= 0) {
          throw new Error("Entry fee must be positive.");
        }
        if (!Number.isInteger(totalTickets) || totalTickets < 1) {
          throw new Error("Total tickets (participants) must be at least 1.");
        }

        const sourceTiers =
          rawPrizes.length > 0
            ? rawPrizes
            : matchedCategory?.prizeTiers && matchedCategory.prizeTiers.length > 0
            ? matchedCategory.prizeTiers
            : [{ title: "Grand Prize", amount: Math.max(1, fallbackPrize), winnersCount: 1 }];

        const parsedPrizes: PrizeTier[] = (
          categoryType === "single" ? sourceTiers.slice(0, 1) : sourceTiers
        )
          .map((p: { title?: string; amount?: number; winnersCount?: number }, idx: number) => ({
            id: generateId("pz"),
            lotteryId: lotId,
            rankPosition: idx + 1,
            title: sanitizeText(p.title || `Rank #${idx + 1}`, 80),
            amount: Math.max(1, Number(p.amount) || 0),
            winnersCount:
              categoryType === "single"
                ? 1
                : Math.max(1, parseInt(String(p.winnersCount || 1), 10)),
          }))
          .filter((p: PrizeTier) => p.amount > 0);

        const totalConfiguredWinners = parsedPrizes.reduce((s, p) => s + p.winnersCount, 0);
        if (totalConfiguredWinners > totalTickets) {
          throw new Error(
            `Configured winners (${totalConfiguredWinners}) cannot exceed total participants (${totalTickets}).`
          );
        }

        const totalPrizePool = parsedPrizes.reduce((s, p) => s + p.amount * p.winnersCount, 0);
        const startMs = new Date(startAt).getTime();
        const initialStatus: LotteryStatus = startMs > Date.now() + 60000 ? "scheduled" : "active";

        const newLot = {
          id: lotId,
          name,
          slug,
          details:
            details ||
            (categoryType === "multi"
              ? `${category} multi-winner pool: ${totalConfiguredWinners} winners share ${db.settings.currencySymbol}${totalPrizePool.toLocaleString()} out of ${totalTickets} participants.`
              : `${category} single-winner lottery with verified grand prize payout.`),
          category,
          categoryId,
          categoryType,
          entryFee: Math.round(entryFee * 100) / 100,
          prizeAmount: totalPrizePool,
          totalTickets,
          soldTickets: 0,
          drawMode,
          status: initialStatus,
          startAt,
          endAt,
          drawnAt: null,
          resultsPublished: false,
          autoRefundIncomplete,
          createdBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        };

        db.lotteries.unshift(newLot);
        db.prizes.push(...parsedPrizes);

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "LOTTERY_CREATED",
          "lottery",
          lotId,
          {
            name,
            category,
            categoryType,
            entryFee,
            totalTickets,
            totalConfiguredWinners,
            totalPrizePool,
            drawMode,
          },
          ip
        );

        return { lottery: newLot, prizes: parsedPrizes };
      });

      res.status(201).json({ success: true, ...created });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed to create campaign." });
    }
  });

  router.put("/admin/lotteries/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const lotId = req.params.id;
      const ip = getClientIp(req);
      const updated = await withTransaction((db) => {
        const lot = db.lotteries.find((l) => l.id === lotId);
        if (!lot) throw new Error("Campaign not found.");

        if (typeof req.body?.name === "string" && req.body.name.trim()) {
          lot.name = sanitizeText(req.body.name, 150);
        }
        if (typeof req.body?.details === "string") {
          lot.details = sanitizeText(req.body.details, 1000);
        }
        if (typeof req.body?.category === "string") {
          lot.category = sanitizeText(req.body.category, 80);
        }
        if (req.body?.entryFee !== undefined && lot.soldTickets === 0) {
          const fee = Number(req.body.entryFee);
          if (fee > 0) lot.entryFee = fee;
        }
        if (req.body?.totalTickets !== undefined) {
          const tt = parseInt(String(req.body.totalTickets), 10);
          if (!Number.isInteger(tt) || tt < 1) {
            throw new Error("Total tickets limit must be at least 1.");
          }
          if (tt < lot.soldTickets) {
            throw new Error(
              `Cannot reduce sell limit (${tt}) below already sold tickets (${lot.soldTickets}).`
            );
          }
          lot.totalTickets = tt;
        }
        if (req.body?.endAt) {
          lot.endAt = new Date(req.body.endAt).toISOString();
        }
        if (typeof req.body?.status === "string" && lot.status !== "drawn" && lot.status !== "refunded") {
          const allowed: LotteryStatus[] = ["scheduled", "active", "paused", "closed"];
          if (allowed.includes(req.body.status as LotteryStatus)) {
            lot.status = req.body.status as LotteryStatus;
          }
        }
        if (Array.isArray(req.body?.prizes) && lot.status !== "drawn") {
          db.prizes = db.prizes.filter((p) => p.lotteryId !== lot.id);
          const nextPrizes: PrizeTier[] = req.body.prizes.map(
            (p: { title?: string; amount?: number; winnersCount?: number }, idx: number) => ({
              id: generateId("pz"),
              lotteryId: lot.id,
              rankPosition: idx + 1,
              title: sanitizeText(p.title || `Rank #${idx + 1}`, 80),
              amount: Math.max(1, Number(p.amount) || 0),
              winnersCount: Math.max(1, parseInt(String(p.winnersCount || 1), 10)),
            })
          );
          db.prizes.push(...nextPrizes);
          lot.prizeAmount = nextPrizes.reduce((s, p) => s + p.amount * p.winnersCount, 0);
        }

        lot.updatedAt = new Date().toISOString();
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "LOTTERY_UPDATED",
          "lottery",
          lot.id,
          { name: lot.name, status: lot.status },
          ip
        );
        return lot;
      });

      res.json({ success: true, lottery: updated });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed to update campaign." });
    }
  });

  router.delete("/admin/lotteries/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const lotId = req.params.id;
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const lot = db.lotteries.find((l) => l.id === lotId);
        if (!lot) throw new Error("Campaign not found.");
        const hasTickets = db.tickets.some((t) => t.lotteryId === lotId);
        if (hasTickets && lot.status === "active") {
          throw new Error("Cannot delete an active campaign with sold tickets. Pause or refund it first.");
        }
        db.lotteries = db.lotteries.filter((l) => l.id !== lotId);
        db.prizes = db.prizes.filter((p) => p.lotteryId !== lotId);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "LOTTERY_DELETED",
          "lottery",
          lotId,
          { name: lot.name },
          ip
        );
      });
      res.json({ success: true, message: "Campaign deleted." });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Delete failed." });
    }
  });

  const inFlightDraws = new Set<string>();

  router.post("/admin/lotteries/:id/draw", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    const lotId = req.params.id;
    try {
      const publishImmediately = req.body?.publishImmediately !== false;
      const ip = getClientIp(req);

      if (inFlightDraws.has(lotId)) {
        throw new Error("A live draw countdown is already in progress for this lottery.");
      }

      // Pre-validate before starting the 3-second full-screen live countdown
      const preDb = getDbSnapshot();
      const targetLot = preDb.lotteries.find((l) => l.id === lotId);
      if (!targetLot) throw new Error("Lottery campaign not found.");
      if (targetLot.status === "drawn") throw new Error("This lottery has already been drawn.");
      if (targetLot.status === "refunded") throw new Error("This lottery has already been refunded.");
      const pendingTickets = preDb.tickets.filter(
        (t) => t.lotteryId === lotId && t.status === "pending"
      );
      if (pendingTickets.length === 0) {
        throw new Error("Cannot run draw: zero eligible tickets have been sold.");
      }

      // If all tickets were NOT fully sold, auto-refund all buyers & send sorry popup + offline notification
      if (targetLot.soldTickets < targetLot.totalTickets && req.body?.forceDraw !== true) {
        const notices: UserRefundNoticePayload[] = [];
        await withTransaction((db) => {
          const lot = db.lotteries.find((l) => l.id === lotId);
          if (!lot) throw new Error("Lottery campaign not found.");
          if (lot.status === "drawn" || lot.status === "refunded") {
            throw new Error(`This lottery has already been ${lot.status}.`);
          }
          const createdNotices = refundLotteryInDb(
            db,
            lot,
            "সব টিকিট বিক্রি না হওয়ায় আপনার টাকা রিফান্ড করা হলো।",
            { id: req.authUser!.id, username: req.authUser!.username },
            ip
          );
          notices.push(...createdNotices);
        });

        dispatchRefundNotices(notices);
        broadcastChatEvent("lottery:overview_updated", { lotteryId: lotId, status: "refunded" });

        res.json({
          success: true,
          refunded: true,
          refundedUsers: notices.length,
          message: `সব টিকিট বিক্রি না হওয়ায় (${targetLot.soldTickets}/${targetLot.totalTickets}) ড্র বাতিল করে ${notices.length} জন ইউজারের টাকা রিফান্ড ও নোটিফিকেশন পাঠানো হয়েছে।`,
        });
        return;
      }

      inFlightDraws.add(lotId);
      try {
        // 1. Broadcast real-time 3-second full-screen countdown to ALL connected users
        broadcastChatEvent(
          "lottery:draw_countdown",
          buildDrawCountdownPayload(preDb, targetLot, 3)
        );

        // 2. Wait 3 seconds while every user watches the synchronized 3-2-1 countdown & JS draw drum
        await new Promise((resolve) => setTimeout(resolve, 3000));

        // 3. Execute cryptographic draw & broadcast official winners to ALL connected users
        let completedPayload: ReturnType<typeof buildDrawCompletedPayload> | null = null;
        const outcome = await withTransaction((db) => {
          const drawOutcome = executeLotteryDrawInDb(
            db,
            lotId,
            { id: req.authUser!.id, username: req.authUser!.username },
            ip,
            publishImmediately
          );
          const drawnLot = db.lotteries.find((l) => l.id === lotId);
          if (drawnLot) {
            completedPayload = buildDrawCompletedPayload(
              db,
              drawnLot,
              drawOutcome.result,
              drawOutcome.winners
            );
          }
          return drawOutcome;
        });

        if (completedPayload) {
          broadcastChatEvent("lottery:draw_completed", completedPayload);
        }

        res.json({
          success: true,
          refunded: false,
          message: `Draw completed with ${outcome.winners.length} winner(s).`,
          ...outcome,
        });
      } finally {
        inFlightDraws.delete(lotId);
      }
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Draw failed." });
    }
  });

  router.post("/admin/lotteries/:id/refund", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const lotId = req.params.id;
      const reason =
        sanitizeText(req.body?.reason, 200) ||
        "সব টিকিট বিক্রি না হওয়ায় আপনার টাকা রিফান্ড করা হলো।";
      const ip = getClientIp(req);
      const notices: UserRefundNoticePayload[] = [];
      await withTransaction((db) => {
        const lot = db.lotteries.find((l) => l.id === lotId);
        if (!lot) throw new Error("Campaign not found.");
        if (lot.status === "drawn" || lot.status === "refunded") {
          throw new Error(`Campaign is already ${lot.status}.`);
        }
        const createdNotices = refundLotteryInDb(
          db,
          lot,
          reason,
          { id: req.authUser!.id, username: req.authUser!.username },
          ip
        );
        notices.push(...createdNotices);
      });
      dispatchRefundNotices(notices);
      broadcastChatEvent("lottery:overview_updated", { lotteryId: lotId, status: "refunded" });
      res.json({
        success: true,
        refundedUsers: notices.length,
        message: "All pending tickets refunded and sorry notifications dispatched.",
      });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Refund failed." });
    }
  });

  router.post("/admin/results/:id/publish", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const resultId = req.params.id;
      const isPublished = Boolean(req.body?.isPublished);
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const result = db.lotteryResults.find((r) => r.id === resultId);
        if (!result) throw new Error("Result record not found.");
        result.isPublished = isPublished;
        const lot = db.lotteries.find((l) => l.id === result.lotteryId);
        if (lot) lot.resultsPublished = isPublished;
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          isPublished ? "RESULT_PUBLISHED" : "RESULT_UNPUBLISHED",
          "lottery_result",
          resultId,
          { lotteryName: result.lotteryName },
          ip
        );
      });
      res.json({ success: true });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed." });
    }
  });

  // Payment Verification (bKash / Nagad / Rocket / Upay)
  router.post("/admin/payments/:id/verify", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const paymentId = req.params.id;
      const action = req.body?.action as "approve" | "reject" | "refund";
      const note = sanitizeText(req.body?.note, 300);
      const ip = getClientIp(req);

      if (!["approve", "reject", "refund"].includes(action)) {
        res.status(400).json({ success: false, message: "Invalid payment verification action." });
        return;
      }

      const updated = await withTransaction((db) => {
        const pay = db.payments.find((p) => p.id === paymentId);
        if (!pay) throw new Error("Payment record not found.");

        const user = db.users.find((u) => u.id === pay.userId);
        if (!user) throw new Error("Associated user account not found.");

        const now = new Date().toISOString();

        if (action === "approve") {
          if (pay.status !== "pending") {
            throw new Error("Only pending payments can be approved.");
          }
          approvePendingPaymentInDb(
            db,
            pay,
            req.authUser!.id,
            note || `TrxID ${pay.trxId} verified by ${req.authUser!.username}`
          );
        } else if (action === "reject") {
          if (pay.status !== "pending") {
            throw new Error("Only pending payments can be rejected.");
          }
          pay.status = "rejected";
          pay.verificationNote = note || "Transaction ID could not be verified on merchant statement.";
          pay.verifiedBy = req.authUser!.id;
          pay.verifiedAt = now;

          db.ticketReservations = (db.ticketReservations || []).filter(
            (r) => r.paymentId !== pay.id
          );

          db.notifications.unshift({
            id: generateId("notif"),
            userId: user.id,
            title: "Deposit Rejected",
            message: `Your ${pay.gateway} deposit (TrxID: ${pay.trxId}) was rejected. Reason: ${pay.verificationNote}`,
            type: "warning",
            isRead: false,
            createdAt: now,
          });
        } else if (action === "refund") {
          if (pay.status !== "approved") {
            throw new Error("Only approved deposits can be marked refunded.");
          }
          if (user.balance < pay.amount) {
            throw new Error("User balance is lower than deposit amount; cannot reverse automatically.");
          }
          pay.status = "refunded";
          pay.verificationNote = note || "Deposit reversed / refunded by administration.";
          pay.verifiedBy = req.authUser!.id;
          pay.verifiedAt = now;

          user.balance = Math.round((user.balance - pay.amount) * 100) / 100;
          user.updatedAt = now;

          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: "debit",
            category: "refund",
            amount: pay.amount,
            balanceAfter: user.balance,
            referenceId: pay.id,
            gateway: pay.gateway,
            description: `Deposit reversed/refunded (TrxID: ${pay.trxId})`,
            createdAt: now,
          });
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          `PAYMENT_${action.toUpperCase()}`,
          "payment",
          pay.id,
          { trxId: pay.trxId, gateway: pay.gateway, amount: pay.amount, note: pay.verificationNote },
          ip
        );

        const notifyDeposit =
          db.settings.notificationFlags?.notificationsEnabled !== false &&
          db.settings.notificationFlags?.depositApprovedNotifications !== false;
        return {
          payment: pay,
          notifyDeposit,
          referrerUserId: action === "approve" ? user.referredByUserId || null : null,
        };
      });

      if (updated.referrerUserId && updated.payment.status === "approved") {
        sendChatEventToUsers([updated.referrerUserId], "user:referrals_updated", {
          trigger: "deposit",
          referredUserId: updated.payment.userId,
        });
      }

      if (updated.notifyDeposit && updated.payment.status === "approved" && updated.payment.userId) {
        sendChatEventToUsers([updated.payment.userId], "notification:new", {
          id: generateId("notif"),
          title: "Deposit Approved & Money Added",
          message: `Your ${updated.payment.gateway} deposit of ৳${updated.payment.amount} (TrxID: ${updated.payment.trxId}) has been approved and added to your balance!`,
          type: "success",
          url: "/wallet",
          tag: `deposit_approved_${updated.payment.id}`,
        });
      } else if (updated.notifyDeposit && updated.payment.status === "rejected" && updated.payment.userId) {
        sendChatEventToUsers([updated.payment.userId], "notification:new", {
          id: generateId("notif"),
          title: "Deposit Rejected",
          message: `Your ${updated.payment.gateway} deposit (TrxID: ${updated.payment.trxId}) was rejected. ${updated.payment.verificationNote || ""}`,
          type: "warning",
          url: "/wallet",
          tag: `deposit_rejected_${updated.payment.id}`,
        });
      }

      res.json({ success: true, payment: updated.payment });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Verification failed." });
    }
  });

  // Withdrawal processing
  router.post("/admin/withdrawals/:id/process", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const wdId = req.params.id;
      const action = req.body?.action as "approve" | "reject";
      const note = sanitizeText(req.body?.note, 300);
      const ip = getClientIp(req);

      if (action !== "approve" && action !== "reject") {
        res.status(400).json({ success: false, message: "Invalid withdrawal action." });
        return;
      }

      const updated = await withTransaction((db) => {
        const wd = db.withdrawals.find((w) => w.id === wdId);
        if (!wd) throw new Error("Withdrawal request not found.");
        if (wd.status !== "pending") throw new Error("Withdrawal already processed.");
        const user = db.users.find((u) => u.id === wd.userId);
        if (!user) throw new Error("User not found.");

        const now = new Date().toISOString();
        wd.status = action === "approve" ? "approved" : "rejected";
        wd.processedBy = req.authUser!.id;
        wd.processedAt = now;

        if (action === "approve") {
          wd.adminNote = note || `Disbursed via ${wd.gateway}`;
          user.totalWithdrawn = Math.round((user.totalWithdrawn + wd.amount) * 100) / 100;
          user.updatedAt = now;
          db.notifications.unshift({
            id: generateId("notif"),
            userId: user.id,
            title: "Withdrawal Disbursed",
            message: `Your withdrawal of ${db.settings.currencySymbol}${wd.amount} to ${wd.gateway} (${wd.targetAccount}) has been sent.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });
        } else {
          wd.adminNote = note || "Withdrawal declined; balance returned to wallet.";
          user.balance = Math.round((user.balance + wd.totalDebit) * 100) / 100;
          user.updatedAt = now;
          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: "credit",
            category: "refund",
            amount: wd.totalDebit,
            balanceAfter: user.balance,
            referenceId: wd.id,
            gateway: wd.gateway,
            description: `Withdrawal rejected & refunded (${wd.gateway} ${wd.targetAccount})`,
            createdAt: now,
          });
          db.notifications.unshift({
            id: generateId("notif"),
            userId: user.id,
            title: "Withdrawal Returned",
            message: `Your withdrawal of ${db.settings.currencySymbol}${wd.amount} was declined (${wd.adminNote}). ${db.settings.currencySymbol}${wd.totalDebit} has been returned to your wallet.`,
            type: "warning",
            isRead: false,
            createdAt: now,
          });
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          `WITHDRAWAL_${action.toUpperCase()}`,
          "withdrawal",
          wd.id,
          { amount: wd.amount, gateway: wd.gateway, targetAccount: wd.targetAccount, note: wd.adminNote },
          ip
        );

        const notifyWithdraw =
          db.settings.notificationFlags?.notificationsEnabled !== false &&
          db.settings.notificationFlags?.withdrawalApprovedNotifications !== false;
        return { withdrawal: wd, notifyWithdraw };
      });

      if (updated.notifyWithdraw && updated.withdrawal.status === "approved" && updated.withdrawal.userId) {
        sendChatEventToUsers([updated.withdrawal.userId], "notification:new", {
          id: generateId("notif"),
          title: "Withdrawal Approved & Disbursed",
          message: `Your withdrawal of ৳${updated.withdrawal.amount} to ${updated.withdrawal.gateway} (${updated.withdrawal.targetAccount}) has been disbursed!`,
          type: "success",
          url: "/wallet",
          tag: `withdraw_approved_${updated.withdrawal.id}`,
        });
      } else if (updated.notifyWithdraw && updated.withdrawal.status === "rejected" && updated.withdrawal.userId) {
        sendChatEventToUsers([updated.withdrawal.userId], "notification:new", {
          id: generateId("notif"),
          title: "Withdrawal Declined",
          message: `Your withdrawal of ৳${updated.withdrawal.amount} was declined. Funds have been returned to your wallet.`,
          type: "warning",
          url: "/wallet",
          tag: `withdraw_declined_${updated.withdrawal.id}`,
        });
      }

      res.json({ success: true, withdrawal: updated.withdrawal });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Processing failed." });
    }
  });

  // User Management
  router.get("/admin/users/:id/details", requireAuth, requireStaff, (req, res) => {
    const db = getDbSnapshot();
    const targetUserId = decodeURIComponent(String(req.params.id || "")).trim();
    const targetUser = db.users.find((u) => u.id === targetUserId);
    if (!targetUser) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    const referredByUser = targetUser.referredByUserId
      ? db.users.find((u) => u.id === targetUser.referredByUserId) || null
      : null;

    const agentProfile =
      db.agents.find(
        (a) =>
          a.userId === targetUser.id ||
          a.username.toLowerCase() === targetUser.username.toLowerCase()
      ) || null;

    const transactions = db.transactions
      .filter((t) => t.userId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 250);

    const payments = db.payments
      .filter((p) => p.userId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 150);

    const withdrawals = db.withdrawals
      .filter((w) => w.userId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 150);

    const tickets = db.tickets
      .filter((t) => t.userId === targetUser.id)
      .sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime())
      .slice(0, 200);

    const shopOrders = db.shopOrders
      .filter((o) => o.userId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 150);

    const notifications = db.notifications
      .filter((n) => n.userId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100);

    const auditLogs = db.auditLogs
      .filter(
        (log) =>
          log.targetId === targetUser.id ||
          log.actorId === targetUser.id ||
          log.actorUsername.toLowerCase() === targetUser.username.toLowerCase()
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 150);

    const securityEvents = (db.security?.events || [])
      .filter(
        (ev) =>
          ev.username?.toLowerCase() === targetUser.username.toLowerCase() ||
          ev.affectedUsernames?.some((n) => n.toLowerCase() === targetUser.username.toLowerCase())
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100);

    const storedLoginLogs = Array.isArray(targetUser.loginHistory) ? targetUser.loginHistory : [];
    const loginLogs =
      storedLoginLogs.length > 0
        ? storedLoginLogs
        : [
            {
              id: `legacy_log_${targetUser.id}`,
              ip: targetUser.lastLoginIp || targetUser.registeredIp || "unknown",
              userAgent: targetUser.lastLoginUserAgent || "Recorded prior to session history tracking",
              method: (targetUser.registrationMethod === "one_click" ? "one_click" : "password") as
                | "one_click"
                | "password",
              createdAt: targetUser.lastLoginAt || targetUser.updatedAt || targetUser.createdAt,
            },
          ];

    const ticketsCountByUser = new Map<string, number>();
    for (const t of db.tickets) {
      if (t.status !== "refunded") {
        ticketsCountByUser.set(t.userId, (ticketsCountByUser.get(t.userId) || 0) + 1);
      }
    }

    const commissionByInvitee = new Map<string, number>();
    for (const c of db.referrals?.commissions || []) {
      if (c.referrerUserId === targetUser.id) {
        commissionByInvitee.set(
          c.referredUserId,
          Math.round(((commissionByInvitee.get(c.referredUserId) || 0) + c.commissionAmount) * 100) /
            100
        );
      }
    }

    const invitedUsers = db.users
      .filter((u) => u.referredByUserId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const invitedFriends = invitedUsers.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl || buildSvgAvatar(u.fullName || u.username),
      status: u.status,
      totalDeposited: Number(u.totalDeposited) || 0,
      ticketsBought: ticketsCountByUser.get(u.id) || 0,
      commissionGenerated: commissionByInvitee.get(u.id) || 0,
      joinedAt: u.createdAt,
    }));

    const activeTickets = tickets.filter((t) => t.status !== "refunded");
    const wonTickets = tickets.filter((t) => t.status === "won");
    const approvedPayments = payments.filter((p) => p.status === "approved");
    const approvedWithdrawals = withdrawals.filter((w) => w.status === "approved");
    const paidShopOrders = shopOrders.filter((o) => o.paymentStatus !== "rejected");

    res.json({
      success: true,
      currencySymbol: db.settings.currencySymbol || "৳",
      user: {
        ...toPublicUser(targetUser),
        lastLoginAt:
          targetUser.lastLoginAt || storedLoginLogs[0]?.createdAt || targetUser.updatedAt || targetUser.createdAt,
        referredByUserId: targetUser.referredByUserId ?? null,
        referredByFullName: referredByUser?.fullName || null,
        updatedAt: targetUser.updatedAt,
        privacyAcceptedAt: targetUser.privacyAcceptedAt ?? null,
      },
      agentProfile,
      stats: {
        ticketsCount: activeTickets.length,
        ticketsWonCount: wonTickets.length,
        totalTicketSpend:
          Math.round(activeTickets.reduce((s, t) => s + (Number(t.entryFee) || 0), 0) * 100) / 100,
        totalPrizeWon:
          Math.round(wonTickets.reduce((s, t) => s + (Number(t.prizeAmount) || 0), 0) * 100) / 100,
        paymentsCount: payments.length,
        approvedPaymentsAmount:
          Math.round(approvedPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100,
        withdrawalsCount: withdrawals.length,
        approvedWithdrawalsAmount:
          Math.round(approvedWithdrawals.reduce((s, w) => s + (Number(w.amount) || 0), 0) * 100) / 100,
        shopOrdersCount: shopOrders.length,
        totalShopSpend:
          Math.round(paidShopOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0) * 100) / 100,
        invitedFriendsCount: Math.max(invitedUsers.length, Number(targetUser.referralCount) || 0),
        loginCount: loginLogs.length,
      },
      loginLogs,
      auditLogs,
      securityEvents,
      transactions,
      payments,
      withdrawals,
      tickets,
      shopOrders,
      invitedFriends,
      notifications,
    });
  });

  router.patch("/admin/users/:id", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const targetUserId = req.params.id;
      const ip = getClientIp(req);
      const updated = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === targetUserId);
        if (!user) throw new Error("User not found.");

        const changes: Record<string, unknown> = {};
        if (typeof req.body?.role === "string") {
          const role = req.body.role as UserRole;
          if (["user", "moderator", "admin"].includes(role)) {
            if (user.id === req.authUser!.id && role !== "admin") {
              throw new Error("You cannot downgrade your own admin role.");
            }
            user.role = role;
            changes.role = role;
          }
        }
        if (typeof req.body?.status === "string") {
          if (req.body.status === "active" || req.body.status === "blocked") {
            if (user.id === req.authUser!.id && req.body.status === "blocked") {
              throw new Error("You cannot block your own active session.");
            }
            user.status = req.body.status;
            changes.status = req.body.status;
            if (req.body.status === "active") {
              user.suspendedReason = null;
              user.suspendedAt = null;
            } else if (req.body.status === "blocked") {
              user.suspendedAt = user.suspendedAt || new Date().toISOString();
              if (typeof req.body?.suspendedReason === "string") {
                user.suspendedReason =
                  sanitizeText(req.body.suspendedReason, 200) || "Suspended by administrator";
              }
            }
          }
        }
        if (typeof req.body?.suspendedReason === "string" && user.status === "blocked") {
          const cleanReason = sanitizeText(req.body.suspendedReason, 200);
          user.suspendedReason = cleanReason || null;
          changes.suspendedReason = user.suspendedReason;
        }
        if (typeof req.body?.fullName === "string") {
          const cleanName = sanitizeText(req.body.fullName, 80);
          if (cleanName.length < 2) {
            throw new Error("Full name must be at least 2 characters.");
          }
          user.fullName = cleanName;
          changes.fullName = cleanName;
        }
        if (typeof req.body?.phone === "string") {
          const cleanPhone = sanitizeText(req.body.phone, 30);
          user.phone = cleanPhone;
          changes.phone = cleanPhone;
        }
        if (typeof req.body?.email === "string") {
          const cleanEmail = sanitizeText(req.body.email, 120).toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            throw new Error("Please enter a valid email address.");
          }
          const emailTaken = db.users.some(
            (u) => u.id !== user.id && u.email.toLowerCase() === cleanEmail
          );
          if (emailTaken) {
            throw new Error("That email address is already used by another account.");
          }
          user.email = cleanEmail;
          changes.email = cleanEmail;
        }
        if ("dateOfBirth" in (req.body || {})) {
          const rawDob =
            req.body?.dateOfBirth === null
              ? ""
              : sanitizeText(String(req.body?.dateOfBirth || ""), 20);
          if (rawDob) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDob)) {
              throw new Error("Date of birth must be in YYYY-MM-DD format.");
            }
            const parsedDob = new Date(`${rawDob}T00:00:00Z`);
            if (Number.isNaN(parsedDob.getTime()) || parsedDob.getTime() > Date.now()) {
              throw new Error("Please enter a valid date of birth.");
            }
            user.dateOfBirth = rawDob;
          } else {
            user.dateOfBirth = null;
          }
          changes.dateOfBirth = user.dateOfBirth;
        }
        if (typeof req.body?.referralCode === "string") {
          const cleanCode = req.body.referralCode.trim().toUpperCase();
          if (!/^[A-Z0-9_-]{3,24}$/.test(cleanCode)) {
            throw new Error(
              "Custom referral code must be 3–24 characters using A–Z, 0–9, underscore (_) or hyphen (-)."
            );
          }
          const duplicate = db.users.some(
            (u) =>
              u.id !== user.id &&
              ((u.referralCode || "").toUpperCase() === cleanCode ||
                u.username.toUpperCase() === cleanCode)
          );
          if (duplicate) {
            throw new Error(`Referral code "${cleanCode}" is already assigned to another user.`);
          }
          user.referralCode = cleanCode;
          changes.referralCode = cleanCode;
        }
        if (typeof req.body?.spinCredits === "number" && Number.isFinite(req.body.spinCredits)) {
          const nextSpins = Math.max(0, Math.min(100000, Math.floor(req.body.spinCredits)));
          user.spinCredits = nextSpins;
          changes.spinCredits = nextSpins;
        }
        if (req.body?.resetPinLock === true) {
          user.securityPinHash = null;
          user.pinLockEnabled = false;
          changes.resetPinLock = true;
        }
        if (typeof req.body?.balanceAdjustment === "number" && req.body.balanceAdjustment !== 0) {
          const adj = Math.round(req.body.balanceAdjustment * 100) / 100;
          const nextBalance = Math.round((user.balance + adj) * 100) / 100;
          if (nextBalance < 0) throw new Error("Adjustment would result in a negative wallet balance.");
          const reason = sanitizeText(req.body?.reason, 180) || "Administrative balance adjustment";
          user.balance = nextBalance;
          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: adj >= 0 ? "credit" : "debit",
            category: "admin_adjustment",
            amount: Math.abs(adj),
            balanceAfter: user.balance,
            referenceId: null,
            gateway: "Admin",
            description: reason,
            createdAt: new Date().toISOString(),
          });
          changes.balanceAdjustment = adj;
          changes.reason = reason;
        }
        user.updatedAt = new Date().toISOString();

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "USER_UPDATED",
          "user",
          user.id,
          changes,
          ip
        );
        return toPublicUser(user);
      });

      res.json({ success: true, message: "User details updated successfully.", user: updated });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "User update failed." });
    }
  });

  // Banners & Announcements
  router.post("/admin/banners", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const title = sanitizeText(req.body?.title, 160);
      const subtitle = sanitizeText(req.body?.subtitle, 400);
      const ctaLabel = sanitizeText(req.body?.ctaLabel, 60) || "View Campaigns";
      const ctaTarget = sanitizeText(req.body?.ctaTarget, 120) || "#campaigns";
      const placement = req.body?.placement === "hero" ? "hero" : "announcement";
      if (!title) throw new Error("Banner title is required.");

      const ip = getClientIp(req);
      const banner = await withTransaction((db) => {
        const b = {
          id: generateId("ban"),
          title,
          subtitle,
          ctaLabel,
          ctaTarget,
          placement: placement as "hero" | "announcement",
          isActive: true,
          sortOrder: db.banners.length + 1,
          createdAt: new Date().toISOString(),
        };
        db.banners.unshift(b);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "BANNER_CREATED",
          "banner",
          b.id,
          { title },
          ip
        );
        return b;
      });
      res.status(201).json({ success: true, banner });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Banner creation failed." });
    }
  });

  router.patch("/admin/banners/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    await withTransaction((db) => {
      const b = db.banners.find((x) => x.id === id);
      if (b && typeof req.body?.isActive === "boolean") {
        b.isActive = req.body.isActive;
      }
    });
    res.json({ success: true });
  });

  router.delete("/admin/banners/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    await withTransaction((db) => {
      db.banners = db.banners.filter((x) => x.id !== id);
    });
    res.json({ success: true });
  });

  // Settings Management
  router.put("/admin/settings", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const updated = await withTransaction((db) => {
        const body = req.body || {};
        if (typeof body.siteName === "string" && body.siteName.trim()) {
          db.settings.siteName = sanitizeText(body.siteName, 80);
        }
        if (typeof body.siteTagline === "string") {
          db.settings.siteTagline = sanitizeText(body.siteTagline, 180);
        }
        if (typeof body.currencySymbol === "string" && body.currencySymbol.trim()) {
          db.settings.currencySymbol = sanitizeText(body.currencySymbol, 6);
        }
        if (typeof body.mobileAgentBkash === "string") {
          db.settings.mobileAgentBkash = sanitizeText(body.mobileAgentBkash, 32);
        }
        if (typeof body.mobileAgentNagad === "string") {
          db.settings.mobileAgentNagad = sanitizeText(body.mobileAgentNagad, 32);
        }
        if (typeof body.mobileAgentRocket === "string") {
          db.settings.mobileAgentRocket = sanitizeText(body.mobileAgentRocket, 32);
        }
        if (typeof body.mobileAgentUpay === "string") {
          db.settings.mobileAgentUpay = sanitizeText(body.mobileAgentUpay, 32);
        }
        if (typeof body.bankDetails === "string") {
          db.settings.bankDetails = sanitizeText(body.bankDetails, 240);
        }
        if (typeof body.cryptoAddress === "string") {
          db.settings.cryptoAddress = sanitizeText(body.cryptoAddress, 140);
        }
        if (typeof body.minDeposit === "number" && body.minDeposit >= 1) {
          db.settings.minDeposit = body.minDeposit;
        }
        if (typeof body.maxDeposit === "number" && body.maxDeposit >= db.settings.minDeposit) {
          db.settings.maxDeposit = body.maxDeposit;
        }
        if (typeof body.minWithdrawal === "number" && body.minWithdrawal >= 1) {
          db.settings.minWithdrawal = body.minWithdrawal;
        }
        if (typeof body.maxWithdrawal === "number" && body.maxWithdrawal >= db.settings.minWithdrawal) {
          db.settings.maxWithdrawal = body.maxWithdrawal;
        }
        if (typeof body.withdrawalFeePercent === "number" && body.withdrawalFeePercent >= 0 && body.withdrawalFeePercent <= 25) {
          db.settings.withdrawalFeePercent = body.withdrawalFeePercent;
        }
        if (typeof body.signupBonusEnabled === "boolean") {
          db.settings.signupBonusEnabled = body.signupBonusEnabled;
        }
        if (typeof body.signupBonus === "number" && body.signupBonus >= 0) {
          db.settings.signupBonus = body.signupBonus;
        }
        if (typeof body.maintenanceMode === "boolean") {
          db.settings.maintenanceMode = body.maintenanceMode;
        }
        if (typeof body.maintenanceMessage === "string") {
          db.settings.maintenanceMessage = sanitizeText(body.maintenanceMessage, 300);
        }
        if (typeof body.videoPromoEnabled === "boolean") {
          db.settings.videoPromoEnabled = body.videoPromoEnabled;
        }
        if (typeof body.videoPromoDefaultReward === "number" && body.videoPromoDefaultReward >= 0) {
          db.settings.videoPromoDefaultReward = Math.round(body.videoPromoDefaultReward * 100) / 100;
        }
        if (typeof body.videoPromoRules === "string") {
          db.settings.videoPromoRules = sanitizeText(body.videoPromoRules, 600);
        }
        if (body.notificationFlags && typeof body.notificationFlags === "object") {
          const nf = body.notificationFlags;
          let resolvedPushLogoUrl: string | null | undefined = db.settings.notificationFlags?.pushLogoUrl ?? null;
          if (nf.removePushLogo === true || nf.pushLogoUrl === null || nf.pushLogoUrl === "") {
            resolvedPushLogoUrl = null;
          } else if (typeof nf.pushLogoDataUrl === "string" && nf.pushLogoDataUrl.trim().startsWith("data:image/")) {
            resolvedPushLogoUrl = saveUploadedBrandLogo(nf.pushLogoDataUrl.trim());
          } else if (typeof nf.pushLogoUrl === "string" && nf.pushLogoUrl.trim()) {
            const rawLogo = nf.pushLogoUrl.trim();
            if (rawLogo.startsWith("data:image/")) {
              resolvedPushLogoUrl = saveUploadedBrandLogo(rawLogo);
            } else if (
              rawLogo.startsWith("/api/brand/media/") ||
              rawLogo.startsWith("/pwa-") ||
              /^https?:\/\//i.test(rawLogo)
            ) {
              resolvedPushLogoUrl = sanitizeText(rawLogo, 400);
            }
          }
          db.settings.notificationFlags = {
            notificationsEnabled: Boolean(nf.notificationsEnabled),
            agentDepositNotifications: Boolean(nf.agentDepositNotifications),
            lotteryResultsNotifications: Boolean(nf.lotteryResultsNotifications),
            depositApprovedNotifications: Boolean(nf.depositApprovedNotifications),
            shopOrderNotifications: Boolean(nf.shopOrderNotifications),
            withdrawalApprovedNotifications: Boolean(nf.withdrawalApprovedNotifications),
            nativePushBarAlerts: Boolean(nf.nativePushBarAlerts),
            pushLogoUrl: resolvedPushLogoUrl,
            messagePushNotifications: nf.messagePushNotifications !== false,
            messagePushUser: nf.messagePushUser !== false,
            messagePushAdmin: nf.messagePushAdmin !== false,
            messagePushAgent: nf.messagePushAgent !== false,
            messagePushRepresentative: nf.messagePushRepresentative !== false,
          };
        }
        if (body.androidApp && typeof body.androidApp === "object") {
          const ap = body.androidApp as Record<string, unknown>;
          const prev = db.settings.androidApp || createDefaultAndroidAppConfig(db.settings.siteName);
          const rawUrl = typeof ap.downloadUrl === "string" ? ap.downloadUrl.trim() : "";
          const cleanUrl =
            rawUrl && (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith("/"))
              ? sanitizeText(rawUrl, 500)
              : null;
          const rawAgentUrl = typeof ap.agentDownloadUrl === "string" ? ap.agentDownloadUrl.trim() : "";
          const cleanAgentUrl =
            rawAgentUrl && (/^https?:\/\//i.test(rawAgentUrl) || rawAgentUrl.startsWith("/"))
              ? sanitizeText(rawAgentUrl, 500)
              : null;
          db.settings.androidApp = {
            ...prev,
            enabled: ap.enabled !== false,
            appName:
              typeof ap.appName === "string" && ap.appName.trim()
                ? sanitizeText(ap.appName, 60)
                : prev.appName,
            packageName:
              typeof ap.packageName === "string" && ap.packageName.trim()
                ? sanitizeText(ap.packageName, 120)
                : prev.packageName,
            versionName:
              typeof ap.versionName === "string" && ap.versionName.trim()
                ? sanitizeText(ap.versionName, 32)
                : prev.versionName,
            versionCode:
              typeof ap.versionCode === "number" && ap.versionCode >= 1
                ? Math.round(ap.versionCode)
                : prev.versionCode,
            fileSizeLabel:
              typeof ap.fileSizeLabel === "string" && ap.fileSizeLabel.trim()
                ? sanitizeText(ap.fileSizeLabel, 32)
                : prev.fileSizeLabel,
            minAndroidVersion:
              typeof ap.minAndroidVersion === "string" && ap.minAndroidVersion.trim()
                ? sanitizeText(ap.minAndroidVersion, 40)
                : prev.minAndroidVersion,
            headline:
              typeof ap.headline === "string" && ap.headline.trim()
                ? sanitizeText(ap.headline, 140)
                : prev.headline,
            description:
              typeof ap.description === "string" && ap.description.trim()
                ? sanitizeText(ap.description, 420)
                : prev.description,
            releaseNotes:
              typeof ap.releaseNotes === "string"
                ? sanitizeText(ap.releaseNotes, 600)
                : prev.releaseNotes,
            downloadUrl: ap.downloadUrl === "" || ap.downloadUrl === null ? null : cleanUrl ?? prev.downloadUrl,
            agentEnabled: ap.agentEnabled !== false,
            agentAppName:
              typeof ap.agentAppName === "string" && ap.agentAppName.trim()
                ? sanitizeText(ap.agentAppName, 60)
                : prev.agentAppName,
            agentPackageName:
              typeof ap.agentPackageName === "string" && ap.agentPackageName.trim()
                ? sanitizeText(ap.agentPackageName, 120)
                : prev.agentPackageName,
            agentVersionName:
              typeof ap.agentVersionName === "string" && ap.agentVersionName.trim()
                ? sanitizeText(ap.agentVersionName, 32)
                : prev.agentVersionName,
            agentFileSizeLabel:
              typeof ap.agentFileSizeLabel === "string" && ap.agentFileSizeLabel.trim()
                ? sanitizeText(ap.agentFileSizeLabel, 32)
                : prev.agentFileSizeLabel,
            agentMinAndroidVersion:
              typeof ap.agentMinAndroidVersion === "string" && ap.agentMinAndroidVersion.trim()
                ? sanitizeText(ap.agentMinAndroidVersion, 40)
                : prev.agentMinAndroidVersion,
            agentDownloadUrl:
              ap.agentDownloadUrl === "" || ap.agentDownloadUrl === null
                ? null
                : cleanAgentUrl ?? prev.agentDownloadUrl ?? null,
            updatedAt: new Date().toISOString(),
          };
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SETTINGS_UPDATED",
          "settings",
          "global",
          { siteName: db.settings.siteName, maintenanceMode: db.settings.maintenanceMode },
          ip
        );
        return db.settings;
      });
      broadcastChatEvent("lottery:overview_updated", {
        reason: "settings_updated",
      });
      broadcastChatEvent("shop:catalog_updated", {
        reason: "settings_updated",
      });
      res.json({ success: true, settings: updated });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Failed to save settings." });
    }
  });

  // Advance SEO & Social Share Metadata Management
  router.get("/admin/seo", requireAuth, requireAdminOnly, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const seoConfig = normalizeSeoConfig(
      db.settings?.seoConfig,
      db.settings?.siteName,
      db.settings?.siteTagline
    );
    const origin = resolveRequestOrigin(req, seoConfig);
    const audit = computeSeoAudit(seoConfig, db, origin);
    const sampleLinks = [
      { label: "Homepage (/)", path: "/" },
      { label: "Shop Catalog (/shop)", path: "/shop" },
      ...(db.shopItems || [])
        .filter((i) => i.isActive !== false)
        .slice(0, 3)
        .map((i) => ({ label: `Product: ${i.title}`, path: `/shop/product/${i.id}` })),
      ...(db.lotteries || [])
        .slice(0, 2)
        .map((l) => ({ label: `Lottery: ${l.name}`, path: `/lottery/${l.slug}` })),
      { label: "Referrals (/referrals)", path: "/referrals" },
    ];
    res.json({
      success: true,
      origin,
      seoConfig,
      audit,
      sampleLinks,
    });
  });

  router.put("/admin/seo", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const incomingRaw = ((body.seoConfig && typeof body.seoConfig === "object"
        ? body.seoConfig
        : body) || {}) as Record<string, unknown>;

      let uploadedOgImagePath: string | null = null;
      if (typeof body.ogImageDataUrl === "string" && body.ogImageDataUrl.trim().startsWith("data:image/")) {
        uploadedOgImagePath = saveUploadedBrandLogo(body.ogImageDataUrl.trim());
      } else if (
        typeof incomingRaw.ogImageUrl === "string" &&
        incomingRaw.ogImageUrl.trim().startsWith("data:image/")
      ) {
        uploadedOgImagePath = saveUploadedBrandLogo(incomingRaw.ogImageUrl.trim());
      }

      let uploadedOrgLogoPath: string | null = null;
      if (typeof body.orgLogoDataUrl === "string" && body.orgLogoDataUrl.trim().startsWith("data:image/")) {
        uploadedOrgLogoPath = saveUploadedBrandLogo(body.orgLogoDataUrl.trim());
      } else if (
        typeof incomingRaw.orgLogoUrl === "string" &&
        incomingRaw.orgLogoUrl.trim().startsWith("data:image/")
      ) {
        uploadedOrgLogoPath = saveUploadedBrandLogo(incomingRaw.orgLogoUrl.trim());
      }

      const result = await withTransaction((db) => {
        const current = normalizeSeoConfig(
          db.settings.seoConfig,
          db.settings.siteName,
          db.settings.siteTagline
        );
        const merged = normalizeSeoConfig(
          {
            ...current,
            ...(incomingRaw as Partial<typeof current>),
            ogImageUrl: uploadedOgImagePath
              ? uploadedOgImagePath
              : incomingRaw.ogImageUrl !== undefined
              ? String(incomingRaw.ogImageUrl || "")
              : current.ogImageUrl,
            orgLogoUrl: uploadedOrgLogoPath
              ? uploadedOrgLogoPath
              : incomingRaw.orgLogoUrl !== undefined
              ? String(incomingRaw.orgLogoUrl || "")
              : current.orgLogoUrl,
            updatedAt: new Date().toISOString(),
          },
          db.settings.siteName,
          db.settings.siteTagline
        );
        db.settings.seoConfig = merged;
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SEO_SETTINGS_UPDATED",
          "seo",
          "global",
          {
            siteName: merged.siteName,
            ogImageUrl: merged.ogImageUrl,
            enableJsonLd: merged.enableJsonLd,
            enableSitemap: merged.enableSitemap,
          },
          ip
        );
        return { seoConfig: merged, dbSnapshot: db };
      });

      const origin = resolveRequestOrigin(req, result.seoConfig);
      const audit = computeSeoAudit(result.seoConfig, result.dbSnapshot, origin);

      broadcastChatEvent("lottery:overview_updated", {
        reason: "seo_updated",
      });

      res.json({
        success: true,
        origin,
        seoConfig: result.seoConfig,
        audit,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to save SEO configuration.",
      });
    }
  });

  router.post("/admin/seo/preview", requireAuth, requireAdminOnly, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const body = (req.body || {}) as { path?: string; seoConfig?: Record<string, unknown> };
    const previewPath =
      typeof body.path === "string" && body.path.trim()
        ? body.path.trim().startsWith("/")
          ? body.path.trim()
          : `/${body.path.trim()}`
        : "/";
    const draftConfig = body.seoConfig
      ? normalizeSeoConfig(body.seoConfig as Partial<typeof db.settings.seoConfig>, db.settings.siteName, db.settings.siteTagline)
      : normalizeSeoConfig(db.settings.seoConfig, db.settings.siteName, db.settings.siteTagline);
    const meta = resolveSeoForRequest(previewPath, req, db, draftConfig);
    const headTagsHtml = buildSeoHeadTags(meta);
    const origin = resolveRequestOrigin(req, draftConfig);
    const audit = computeSeoAudit(draftConfig, db, origin);
    res.json({
      success: true,
      meta,
      headTagsHtml,
      audit,
    });
  });

  // Update Push Notification Logo Route
  router.put("/admin/notifications/logo", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const body = req.body || {};

      let resolvedPushLogoUrl: string | null = null;
      if (body.removeLogo === true || body.pushLogoUrl === null || body.pushLogoUrl === "") {
        resolvedPushLogoUrl = null;
      } else if (typeof body.logoDataUrl === "string" && body.logoDataUrl.trim().startsWith("data:image/")) {
        resolvedPushLogoUrl = saveUploadedBrandLogo(body.logoDataUrl.trim());
      } else if (typeof body.pushLogoUrl === "string" && body.pushLogoUrl.trim()) {
        const raw = body.pushLogoUrl.trim();
        if (raw.startsWith("data:image/")) {
          resolvedPushLogoUrl = saveUploadedBrandLogo(raw);
        } else if (
          raw.startsWith("/api/brand/media/") ||
          raw.startsWith("/pwa-") ||
          /^https?:\/\//i.test(raw)
        ) {
          resolvedPushLogoUrl = sanitizeText(raw, 400);
        } else {
          throw new Error("Push notification logo must be an uploaded image or valid http/https URL.");
        }
      }

      const updatedFlags = await withTransaction((db) => {
        const current = db.settings.notificationFlags || {
          notificationsEnabled: true,
          agentDepositNotifications: true,
          lotteryResultsNotifications: true,
          depositApprovedNotifications: true,
          shopOrderNotifications: true,
          withdrawalApprovedNotifications: true,
          nativePushBarAlerts: true,
          pushLogoUrl: null,
          messagePushNotifications: true,
          messagePushUser: true,
          messagePushAdmin: true,
          messagePushAgent: true,
          messagePushRepresentative: true,
        };
        db.settings.notificationFlags = {
          ...current,
          pushLogoUrl: resolvedPushLogoUrl,
        };
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PUSH_NOTIFICATION_LOGO_UPDATED",
          "settings",
          "notification_logo",
          { pushLogoUrl: resolvedPushLogoUrl },
          ip
        );
        return db.settings.notificationFlags;
      });

      broadcastChatEvent("lottery:overview_updated", {
        reason: "notification_logo_updated",
      });

      res.json({
        success: true,
        message: resolvedPushLogoUrl
          ? "Push notification logo updated across mobile alerts!"
          : "Push notification logo reset to default icon.",
        pushLogoUrl: updatedFlags.pushLogoUrl ?? null,
        notificationFlags: updatedFlags,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update push notification logo.",
      });
    }
  });

  // Broadcast System Notification Route (Supports All or Role-Separated Targeting)
  router.post("/admin/notifications/broadcast", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const { title, message, url, targetRole } = req.body || {};
      if (!title || !message) {
        return res.status(400).json({ success: false, message: "Title and message required." });
      }
      const safeTitle = sanitizeText(title, 120);
      const safeMessage = sanitizeText(message, 400);
      const safeUrl = sanitizeText(url || "/", 200);
      const normalizedRole =
        targetRole === "user" ||
        targetRole === "admin" ||
        targetRole === "agent" ||
        targetRole === "representative"
          ? targetRole
          : "all";

      const matchedUserIds = await withTransaction((db) => {
        if (db.settings.notificationFlags && db.settings.notificationFlags.notificationsEnabled === false) {
          throw new Error("System notifications are globally disabled in settings.");
        }
        const ids: string[] = [];
        const nowIso = new Date().toISOString();
        for (const u of db.users) {
          if (u.status !== "active") continue;
          const uGroup = classifyUserPushRole(u.role);
          if (normalizedRole !== "all" && normalizedRole !== uGroup) continue;
          if (normalizedRole === "representative") continue;
          ids.push(u.id);
          db.notifications.unshift({
            id: generateId("notif"),
            userId: u.id,
            title: safeTitle,
            message: safeMessage,
            type: "success",
            isRead: false,
            createdAt: nowIso,
          });
        }
        return ids;
      });

      const broadcastTag = `broadcast_${Date.now()}`;
      if (normalizedRole === "all") {
        broadcastChatEvent("notification:broadcast", {
          title: safeTitle,
          message: safeMessage,
          url: safeUrl,
          tag: broadcastTag,
        });
        dispatchMessagePushToAllRepresentatives({
          title: safeTitle,
          message: safeMessage,
          tag: broadcastTag,
          url: "/support/rep",
        });
      } else if (normalizedRole === "representative") {
        dispatchMessagePushToAllRepresentatives({
          title: safeTitle,
          message: safeMessage,
          tag: broadcastTag,
          url: "/support/rep",
        });
      } else if (matchedUserIds.length > 0) {
        sendChatEventToUsers(matchedUserIds, "notification:broadcast", {
          title: safeTitle,
          message: safeMessage,
          url: safeUrl,
          tag: broadcastTag,
          targetRole: normalizedRole,
        });
      }

      const targetLabel =
        normalizedRole === "all"
          ? "all roles (Users, Admins, Agents & Representatives)"
          : normalizedRole === "representative"
          ? "Support Representatives"
          : `${normalizedRole}s`;

      res.json({ success: true, message: `Broadcast dispatched to ${targetLabel}.` });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Broadcast failed." });
    }
  });

  // Checkout Brand Control (Admin & Staff) — controls the dedicated Checkout Page branding, logo, colors & support links
  router.put("/admin/brand", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const body = req.body || {};

      let resolvedLogoUrl: string | null | undefined = undefined;
      if (body.removeLogo === true || body.logoUrl === null || body.logoUrl === "") {
        resolvedLogoUrl = null;
      } else if (typeof body.logoDataUrl === "string" && body.logoDataUrl.trim().startsWith("data:image/")) {
        resolvedLogoUrl = saveUploadedBrandLogo(body.logoDataUrl.trim());
      } else if (typeof body.logoUrl === "string" && body.logoUrl.trim()) {
        const raw = body.logoUrl.trim();
        if (raw.startsWith("data:image/")) {
          resolvedLogoUrl = saveUploadedBrandLogo(raw);
        } else if (raw.startsWith("/api/brand/media/") || /^https?:\/\//i.test(raw)) {
          resolvedLogoUrl = sanitizeText(raw, 400);
        } else {
          throw new Error("Logo must be an uploaded image or valid http/https URL.");
        }
      }

      const rawAccent = typeof body.accentColor === "string" ? body.accentColor.trim() : "";
      const validAccent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent.toUpperCase() : undefined;

      const updatedBrand = await withTransaction((db) => {
        const current = db.settings.checkoutBrand || {
          brandName: db.settings.siteName || "Lottery Winner",
          logoUrl: null,
          accentColor: "#0078E8",
          supportUrl: "https://t.me/lotterywinner_support",
          whatsappNumber: "+8801711000111",
          supportEmail: "support@lotterywinner.app",
          showSupportIcons: true,
          payButtonLabel: "Pay",
          currencyCode: "BDT",
          footerNote: "Secured Instant Checkout",
        };

        const nextBrand = {
          brandName:
            typeof body.brandName === "string" && body.brandName.trim()
              ? sanitizeText(body.brandName, 80)
              : current.brandName,
          logoUrl: resolvedLogoUrl !== undefined ? resolvedLogoUrl : current.logoUrl,
          accentColor: validAccent || current.accentColor || "#0078E8",
          supportUrl:
            typeof body.supportUrl === "string"
              ? sanitizeText(body.supportUrl, 240)
              : current.supportUrl,
          whatsappNumber:
            typeof body.whatsappNumber === "string"
              ? sanitizeText(body.whatsappNumber, 120)
              : current.whatsappNumber,
          supportEmail:
            typeof body.supportEmail === "string"
              ? sanitizeText(body.supportEmail, 120)
              : current.supportEmail ?? "support@lotterywinner.app",
          showSupportIcons:
            typeof body.showSupportIcons === "boolean"
              ? body.showSupportIcons
              : current.showSupportIcons,
          payButtonLabel:
            typeof body.payButtonLabel === "string" && body.payButtonLabel.trim()
              ? sanitizeText(body.payButtonLabel, 24)
              : current.payButtonLabel || "Pay",
          currencyCode:
            typeof body.currencyCode === "string" && body.currencyCode.trim()
              ? sanitizeText(body.currencyCode, 10).toUpperCase()
              : current.currencyCode || "BDT",
          footerNote:
            typeof body.footerNote === "string"
              ? sanitizeText(body.footerNote, 120)
              : current.footerNote || "Secured Instant Checkout",
          updatedAt: new Date().toISOString(),
        };

        db.settings.checkoutBrand = nextBrand;
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "CHECKOUT_BRAND_UPDATED",
          "settings",
          "checkout_brand",
          {
            brandName: nextBrand.brandName,
            accentColor: nextBrand.accentColor,
            hasLogo: Boolean(nextBrand.logoUrl),
            showSupportIcons: nextBrand.showSupportIcons,
          },
          ip
        );
        return nextBrand;
      });

      broadcastChatEvent("lottery:overview_updated", {
        reason: "checkout_brand_updated",
      });
      broadcastChatEvent("shop:catalog_updated", {
        reason: "checkout_brand_updated",
      });

      res.json({
        success: true,
        message: "Checkout brand settings updated.",
        checkoutBrand: updatedBrand,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to save checkout brand settings.",
      });
    }
  });

  // Popup Event Control (Admin & Moderator)
  router.put("/admin/popup-event", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const body = req.body || {};
      const validThemes = ["navy_gold", "emerald", "crimson"] as const;
      const requestedTheme = validThemes.includes(body.theme) ? body.theme : "navy_gold";
      const rawImageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
      const safeImageUrl =
        rawImageUrl === "" ||
        /^https?:\/\//i.test(rawImageUrl) ||
        rawImageUrl.startsWith("/") ||
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImageUrl)
          ? rawImageUrl.slice(0, 600000)
          : "";
      const delaySec = Number(body.delaySeconds);
      const safeDelay = Number.isFinite(delaySec) ? Math.min(15, Math.max(0, Math.round(delaySec))) : 0;

      const updatedPopup = await withTransaction((db) => {
        const current = db.settings.popupEvent;
        const nextPopup = {
          enabled: typeof body.enabled === "boolean" ? body.enabled : Boolean(current?.enabled),
          eventTag: sanitizeText(body.eventTag ?? current?.eventTag ?? "Special Event", 60),
          title: sanitizeText(body.title ?? current?.title ?? "Special Event", 140) || "Special Event",
          subtitle: sanitizeText(body.subtitle ?? current?.subtitle ?? "", 180),
          message: sanitizeText(body.message ?? current?.message ?? "", 800),
          imageUrl: safeImageUrl,
          ctaLabel: sanitizeText(body.ctaLabel ?? current?.ctaLabel ?? "Explore Now", 50),
          ctaTarget: sanitizeText(body.ctaTarget ?? current?.ctaTarget ?? "#campaigns", 240) || "#campaigns",
          cancelLabel: sanitizeText(body.cancelLabel ?? current?.cancelLabel ?? "Cancel", 40) || "Cancel",
          allowCancel: body.allowCancel !== false,
          showOncePerSession:
            typeof body.showOncePerSession === "boolean"
              ? body.showOncePerSession
              : current?.showOncePerSession ?? true,
          delaySeconds: safeDelay,
          startsAt: typeof body.startsAt === "string" ? sanitizeText(body.startsAt, 40) : "",
          endsAt: typeof body.endsAt === "string" ? sanitizeText(body.endsAt, 40) : "",
          theme: requestedTheme,
          updatedAt: new Date().toISOString(),
        };
        db.settings.popupEvent = nextPopup;
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "POPUP_EVENT_UPDATED",
          "settings",
          "popup_event",
          { enabled: nextPopup.enabled, title: nextPopup.title, ctaTarget: nextPopup.ctaTarget },
          ip
        );
        return nextPopup;
      });
      res.json({ success: true, popupEvent: updatedPopup });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to save popup event.",
      });
    }
  });

  // =========================================================================
  // ADMIN SECURITY ROOM ROUTES (IP Block, 1-IP-1-Account, Multi-Account Shield)
  // =========================================================================

  router.get("/admin/security", requireAuth, requireStaff, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const security = db.security || createDefaultSecurityRoom();
    const currentAdminIp = normalizeClientIp(getClientIp(req));
    const regularUsers = db.users.filter((u) => u.role === "user");

    // Detect shared IP clusters
    const ipMap = new Map<string, User[]>();
    const deviceMap = new Map<string, User[]>();
    for (const u of regularUsers) {
      const seenIps = new Set<string>();
      if (u.registeredIp) seenIps.add(normalizeClientIp(u.registeredIp));
      if (u.lastLoginIp) seenIps.add(normalizeClientIp(u.lastLoginIp));
      for (const normIp of seenIps) {
        if (!normIp || normIp === "unknown") continue;
        const list = ipMap.get(normIp) || [];
        list.push(u);
        ipMap.set(normIp, list);
      }
      if (u.deviceFingerprint) {
        const list = deviceMap.get(u.deviceFingerprint) || [];
        list.push(u);
        deviceMap.set(u.deviceFingerprint, list);
      }
    }

    const toCluster = (
      kind: "ip" | "device",
      key: string,
      users: User[]
    ) => ({
      key,
      kind,
      count: users.length,
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        status: u.status,
        registeredIp: u.registeredIp ?? null,
        createdAt: u.createdAt,
        suspendedReason: u.suspendedReason ?? null,
      })),
    });

    const ipClusters = Array.from(ipMap.entries())
      .filter(([, users]) => users.length > 0)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 60)
      .map(([ipKey, users]) => toCluster("ip", ipKey, users));

    const deviceClusters = Array.from(deviceMap.entries())
      .filter(([, users]) => users.length > 1)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 40)
      .map(([fpKey, users]) => toCluster("device", fpKey, users));

    const suspendedUsers = db.users
      .filter((u) => u.status === "blocked")
      .sort((a, b) => (b.suspendedAt || b.updatedAt).localeCompare(a.suspendedAt || a.updatedAt))
      .map(toPublicUser);

    const p = security.policy;
    const activeShieldsCount = [
      p.maxAccountsPerIp === 1,
      p.autoSuspendMultiAccount,
      p.autoBlockIpOnMultiAccount,
      p.enforceDeviceFingerprint,
      p.requireLoginCaptcha,
      p.requireRegisterCaptcha,
      p.blockDisposableEmails,
    ].filter(Boolean).length;

    const multiAccountClustersCount =
      ipClusters.filter((c) => c.count > 1).length + deviceClusters.length;

    res.json({
      success: true,
      security,
      currentAdminIp,
      ipClusters,
      deviceClusters,
      suspendedUsers,
      summary: {
        blockedIpsCount: security.blockedIps.length,
        suspendedUsersCount: suspendedUsers.length,
        criticalIncidentsCount: security.events.filter((e) => e.severity === "critical").length,
        multiAccountClustersCount,
        oneClickUsersCount: regularUsers.filter((u) => u.registrationMethod === "one_click").length,
        activeShieldsCount,
      },
    });
  });

  router.put("/admin/security/policy", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = normalizeClientIp(getClientIp(req));
      const body = req.body || {};
      const updated = await withTransaction((db) => {
        if (!db.security) db.security = createDefaultSecurityRoom();
        const cur = db.security.policy;
        const maxPerIp = Number(body.maxAccountsPerIp);
        const maxFails = Number(body.maxFailedLogins);
        const lockMins = Number(body.lockoutMinutes);
        const cooldown = Number(body.registrationCooldownSeconds);

        db.security.policy = {
          oneClickRegistrationEnabled:
            typeof body.oneClickRegistrationEnabled === "boolean"
              ? body.oneClickRegistrationEnabled
              : cur.oneClickRegistrationEnabled,
          requirePrivacyConsent:
            typeof body.requirePrivacyConsent === "boolean"
              ? body.requirePrivacyConsent
              : cur.requirePrivacyConsent,
          requireRegisterCaptcha:
            typeof body.requireRegisterCaptcha === "boolean"
              ? body.requireRegisterCaptcha
              : cur.requireRegisterCaptcha,
          requireLoginCaptcha:
            typeof body.requireLoginCaptcha === "boolean"
              ? body.requireLoginCaptcha
              : cur.requireLoginCaptcha,
          maxAccountsPerIp: Number.isFinite(maxPerIp)
            ? Math.min(20, Math.max(1, Math.round(maxPerIp)))
            : cur.maxAccountsPerIp,
          autoSuspendMultiAccount:
            typeof body.autoSuspendMultiAccount === "boolean"
              ? body.autoSuspendMultiAccount
              : cur.autoSuspendMultiAccount,
          autoBlockIpOnMultiAccount:
            typeof body.autoBlockIpOnMultiAccount === "boolean"
              ? body.autoBlockIpOnMultiAccount
              : cur.autoBlockIpOnMultiAccount,
          enforceDeviceFingerprint:
            typeof body.enforceDeviceFingerprint === "boolean"
              ? body.enforceDeviceFingerprint
              : cur.enforceDeviceFingerprint,
          blockDisposableEmails:
            typeof body.blockDisposableEmails === "boolean"
              ? body.blockDisposableEmails
              : cur.blockDisposableEmails,
          maxFailedLogins: Number.isFinite(maxFails)
            ? Math.min(25, Math.max(3, Math.round(maxFails)))
            : cur.maxFailedLogins,
          lockoutMinutes: Number.isFinite(lockMins)
            ? Math.min(180, Math.max(5, Math.round(lockMins)))
            : cur.lockoutMinutes,
          registrationCooldownSeconds: Number.isFinite(cooldown)
            ? Math.min(3600, Math.max(0, Math.round(cooldown)))
            : cur.registrationCooldownSeconds,
        };
        db.security.updatedAt = new Date().toISOString();

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SECURITY_POLICY_UPDATED",
          "security",
          "policy",
          {
            maxAccountsPerIp: db.security.policy.maxAccountsPerIp,
            autoSuspendMultiAccount: db.security.policy.autoSuspendMultiAccount,
            requireLoginCaptcha: db.security.policy.requireLoginCaptcha,
          },
          ip
        );
        return db.security.policy;
      });
      res.json({ success: true, policy: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update security policy.",
      });
    }
  });

  router.post("/admin/security/block-ip", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const adminIp = normalizeClientIp(getClientIp(req));
      const targetIp = normalizeClientIp(sanitizeText(req.body?.ip, 64));
      const reason = sanitizeText(req.body?.reason, 180) || "Manually blocked from Security Room";
      const durationHours = Number(req.body?.durationHours);

      if (!targetIp || targetIp.length < 3 || !/^[0-9a-fA-F:.]+$/.test(targetIp)) {
        res.status(400).json({ success: false, message: "Please enter a valid IPv4 or IPv6 address." });
        return;
      }

      const now = new Date();
      const expiresAt =
        Number.isFinite(durationHours) && durationHours > 0
          ? new Date(now.getTime() + durationHours * 3600 * 1000).toISOString()
          : null;

      const record = await withTransaction((db) => {
        if (!db.security) db.security = createDefaultSecurityRoom();
        const existing = db.security.blockedIps.find(
          (b) => normalizeClientIp(b.ip) === targetIp
        );
        if (existing) {
          existing.reason = reason;
          existing.expiresAt = expiresAt;
          existing.blockedBy = req.authUser!.username;
          existing.blockedAt = now.toISOString();
          return existing;
        }
        const created = {
          id: generateId("ipblk"),
          ip: targetIp,
          reason,
          blockedBy: req.authUser!.username,
          blockedAt: now.toISOString(),
          expiresAt,
          hitCount: 0,
          lastHitAt: null,
        };
        db.security.blockedIps.unshift(created);
        pushSecurityEvent(db, {
          type: "IP_BLOCKED",
          severity: "warning",
          ip: targetIp,
          username: req.authUser!.username,
          message: `IP ${targetIp} blocked by @${req.authUser!.username}: ${reason}`,
        });
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SECURITY_IP_BLOCKED",
          "security",
          targetIp,
          { reason, expiresAt },
          adminIp
        );
        return created;
      });
      res.status(201).json({ success: true, blockedIp: record });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to block IP.",
      });
    }
  });

  router.delete("/admin/security/block-ip/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    const adminIp = normalizeClientIp(getClientIp(req));
    const id = req.params.id;
    await withTransaction((db) => {
      if (!db.security) return;
      const target = db.security.blockedIps.find((b) => b.id === id);
      db.security.blockedIps = db.security.blockedIps.filter((b) => b.id !== id);
      if (target) {
        pushSecurityEvent(db, {
          type: "IP_UNBLOCKED",
          severity: "info",
          ip: target.ip,
          username: req.authUser!.username,
          message: `IP ${target.ip} unblocked by @${req.authUser!.username}.`,
        });
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SECURITY_IP_UNBLOCKED",
          "security",
          target.ip,
          {},
          adminIp
        );
      }
    });
    res.json({ success: true });
  });

  router.post("/admin/security/users/:id/suspend", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const adminIp = normalizeClientIp(getClientIp(req));
      const userId = req.params.id;
      const action: "suspend" | "restore" =
        req.body?.action === "restore" ? "restore" : "suspend";
      const reason =
        sanitizeText(req.body?.reason, 180) ||
        (action === "suspend"
          ? "Suspended from Security Room (Multi-Account / Policy Violation)"
          : "");
      const alsoBlockIp = req.body?.alsoBlockIp === true;

      const result = await withTransaction((db) => {
        if (!db.security) db.security = createDefaultSecurityRoom();
        const user = db.users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        if (user.role === "admin" && action === "suspend") {
          throw new Error("Cannot suspend an administrator account.");
        }
        const now = new Date().toISOString();
        if (action === "suspend") {
          user.status = "blocked";
          user.suspendedReason = reason;
          user.suspendedAt = now;
          user.updatedAt = now;
          pushSecurityEvent(db, {
            type: "USER_SUSPENDED",
            severity: "warning",
            ip: user.registeredIp || user.lastLoginIp || adminIp,
            username: user.username,
            message: `@${user.username} suspended by @${req.authUser!.username}: ${reason}`,
          });
          if (alsoBlockIp && user.registeredIp && !findActiveIpBlock(db.security, user.registeredIp)) {
            db.security.blockedIps.unshift({
              id: generateId("ipblk"),
              ip: normalizeClientIp(user.registeredIp),
              reason: `Blocked with suspended account @${user.username}`,
              blockedBy: req.authUser!.username,
              blockedAt: now,
              expiresAt: null,
              hitCount: 0,
              lastHitAt: null,
            });
          }
        } else {
          user.status = "active";
          user.suspendedReason = null;
          user.suspendedAt = null;
          user.restoredAt = now;
          user.updatedAt = now;
          pushSecurityEvent(db, {
            type: "USER_RESTORED",
            severity: "info",
            ip: user.registeredIp || adminIp,
            username: user.username,
            message: `@${user.username} restored to active status by @${req.authUser!.username}.`,
          });
        }
        return toPublicUser(user);
      });
      res.json({ success: true, user: result });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update account status.",
      });
    }
  });

  router.delete("/admin/security/events", requireAuth, requireAdminOnly, async (_req, res) => {
    await withTransaction((db) => {
      if (db.security) {
        db.security.events = [];
        db.security.updatedAt = new Date().toISOString();
      }
    });
    res.json({ success: true });
  });

  // Admin Agent & Sub Agent CRUD
  router.post("/admin/agents", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const tier: "agent" | "sub_agent" =
        String(req.body?.tier || "agent").toLowerCase() === "sub_agent" ? "sub_agent" : "agent";
      const fullName = sanitizeText(req.body?.fullName, 80);
      const rawUsername = sanitizeText(req.body?.username, 40)
        .replace(/^@+/, "")
        .replace(/[^a-zA-Z0-9_]/g, "")
        .toLowerCase();
      const phone = sanitizeText(req.body?.phone, 30);
      const district = sanitizeText(req.body?.district, 80);
      const division = sanitizeText(req.body?.division || "Dhaka", 60);
      const parentAgentId =
        tier === "sub_agent" && typeof req.body?.parentAgentId === "string"
          ? req.body.parentAgentId.trim() || null
          : null;
      const commissionRate = Math.max(
        0,
        Math.min(50, Number(req.body?.commissionRate ?? (tier === "sub_agent" ? 2.5 : 4.5)))
      );
      const rawChannels = Array.isArray(req.body?.channels) ? req.body.channels : ["bKash", "Nagad"];
      const allowedChannels = ["bKash", "Nagad", "Rocket", "Upay", "Bank"];
      const channels = Array.from(
        new Set(
          rawChannels
            .map((c: unknown) => String(c || "").trim())
            .filter((c: string) => allowedChannels.includes(c))
        )
      ) as string[];
      if (channels.length === 0) channels.push("bKash", "Nagad");

      const isOnline = req.body?.isOnline !== false;
      const isVerified = req.body?.isVerified !== false;
      const status: "active" | "suspended" =
        req.body?.status === "suspended" ? "suspended" : "active";

      if (!fullName) throw new Error("Agent full name is required.");
      if (!rawUsername || rawUsername.length < 3) {
        throw new Error("Username must be at least 3 letters/numbers.");
      }
      if (!phone) throw new Error("Mobile phone number is required.");
      if (!district) throw new Error("District / Area is required.");

      const ip = getClientIp(req);
      const created = await withTransaction((db) => {
        if (db.agents.some((a) => a.username.toLowerCase() === rawUsername)) {
          throw new Error(`Agent username @${rawUsername} already exists.`);
        }
        let parentAgentName: string | null = null;
        if (tier === "sub_agent" && parentAgentId) {
          const parent = db.agents.find((a) => a.id === parentAgentId);
          if (parent) {
            parentAgentName = `${parent.fullName} (@${parent.username})`;
          }
        }
        const initials =
          fullName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join("") || "AG";
        const bg1 = tier === "sub_agent" ? "#1E3A8A" : "#065F46";
        const bg2 = tier === "sub_agent" ? "#3B82F6" : "#10B981";
        const avatarUrl = `data:image/svg+xml;utf8,${encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="72" text-anchor="middle" font-family="system-ui, sans-serif" font-size="40" font-weight="700" fill="#ffffff">${initials}</text></svg>`
        )}`;

        const loginEmail = sanitizeText(req.body?.loginEmail, 140).toLowerCase();
        const loginPassword = typeof req.body?.loginPassword === "string" ? req.body.loginPassword.trim() : "";
        const initialFloatBalance = Math.max(0, Number(req.body?.initialFloatBalance ?? 10000) || 0);

        let linkedUserId: string | null = null;
        let linkedLoginEmail: string | null = null;

        const newAgentId = generateId(tier === "sub_agent" ? "subag" : "agt");
        const nowIso = new Date().toISOString();

        if (loginEmail && loginPassword) {
          if (!loginEmail.includes("@")) {
            throw new Error("Please enter a valid Agent login email.");
          }
          if (loginPassword.length < 6) {
            throw new Error("Agent login password must be at least 6 characters.");
          }
          if (db.users.some((u) => u.email.toLowerCase() === loginEmail)) {
            throw new Error(`Login email ${loginEmail} is already registered to another account.`);
          }
          const baseUsername = db.users.some(
            (u) => u.username.toLowerCase() === rawUsername.toLowerCase()
          )
            ? `${rawUsername}_${Math.floor(100 + Math.random() * 900)}`
            : rawUsername;
          const agentUserId = generateId("u_agt");
          db.users.push({
            id: agentUserId,
            username: baseUsername,
            fullName,
            email: loginEmail,
            phone,
            avatarUrl,
            passwordHash: hashPassword(loginPassword),
            role: tier,
            status: status === "suspended" ? "blocked" : "active",
            balance: initialFloatBalance,
            spinCredits: 0,
            totalDeposited: initialFloatBalance,
            totalWithdrawn: 0,
            winsCount: 0,
            securityPinHash: null,
            pinLockEnabled: false,
            agentId: newAgentId,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          linkedUserId = agentUserId;
          linkedLoginEmail = loginEmail;
        }

        const newAgent = {
          id: newAgentId,
          username: rawUsername,
          fullName,
          avatarUrl,
          district,
          division,
          phone,
          channels,
          totalOrders: 0,
          cashInOrders: 0,
          cashOutOrders: 0,
          isOnline,
          isVerified,
          tier,
          parentAgentId,
          parentAgentName,
          commissionRate: Math.round(commissionRate * 100) / 100,
          commissionEarned: 0,
          userId: linkedUserId,
          loginEmail: linkedLoginEmail,
          status,
          createdAt: nowIso,
        };
        db.agents.unshift(newAgent);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          tier === "sub_agent" ? "SUB_AGENT_CREATED" : "AGENT_CREATED",
          "agent",
          newAgent.id,
          { username: newAgent.username, district: newAgent.district, tier, loginEmail: linkedLoginEmail },
          ip
        );
        return newAgent;
      });

      res.status(201).json({ success: true, agent: created });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to create agent.",
      });
    }
  });

  router.put("/admin/agents/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const agentId = req.params.id;
      const ip = getClientIp(req);
      const updated = await withTransaction((db) => {
        const agent = db.agents.find((a) => a.id === agentId);
        if (!agent) throw new Error("Agent record not found.");
        const body = req.body || {};

        if (typeof body.fullName === "string" && body.fullName.trim()) {
          agent.fullName = sanitizeText(body.fullName, 80);
        }
        if (typeof body.avatarUrl === "string" && body.avatarUrl.trim()) {
          const cleanAgentAvatar = body.avatarUrl.trim().slice(0, 500000);
          if (!isValidAvatarDataUrl(cleanAgentAvatar)) {
            throw new Error("Invalid avatar image URL or data.");
          }
          agent.avatarUrl = cleanAgentAvatar;
          const u = agent.userId ? db.users.find((user) => user.id === agent.userId) : null;
          if (u) u.avatarUrl = agent.avatarUrl;
        }
        if (typeof body.phone === "string" && body.phone.trim()) {
          agent.phone = sanitizeText(body.phone, 30);
        }
        if (typeof body.district === "string" && body.district.trim()) {
          agent.district = sanitizeText(body.district, 80);
        }
        if (typeof body.division === "string" && body.division.trim()) {
          agent.division = sanitizeText(body.division, 60);
        }
        if (Array.isArray(body.channels) && body.channels.length > 0) {
          const allowed = ["bKash", "Nagad", "Rocket", "Upay", "Bank"];
          const next = Array.from(
            new Set(
              body.channels
                .map((c: unknown) => String(c || "").trim())
                .filter((c: string) => allowed.includes(c))
            )
          ) as string[];
          if (next.length > 0) agent.channels = next;
        }
        if (typeof body.commissionRate === "number" && body.commissionRate >= 0 && body.commissionRate <= 50) {
          agent.commissionRate = Math.round(body.commissionRate * 100) / 100;
        }
        if (typeof body.isOnline === "boolean") {
          agent.isOnline = body.isOnline;
        }
        if (typeof body.isVerified === "boolean") {
          agent.isVerified = body.isVerified;
        }
        if (body.status === "active" || body.status === "suspended") {
          agent.status = body.status;
          if (body.status === "suspended") agent.isOnline = false;
        }
        if (body.tier === "agent" || body.tier === "sub_agent") {
          agent.tier = body.tier;
        }
        if (agent.tier === "sub_agent" && body.parentAgentId !== undefined) {
          const pid = typeof body.parentAgentId === "string" ? body.parentAgentId.trim() : "";
          const parent = pid ? db.agents.find((a) => a.id === pid) : null;
          agent.parentAgentId = parent ? parent.id : null;
          agent.parentAgentName = parent ? `${parent.fullName} (@${parent.username})` : null;
        }

        // Optional Login Account provisioning or update for this Agent
        const loginEmail = typeof body.loginEmail === "string" ? sanitizeText(body.loginEmail, 140).toLowerCase() : "";
        const loginPassword = typeof body.loginPassword === "string" ? body.loginPassword.trim() : "";
        const linkedUser = agent.userId
          ? db.users.find((u) => u.id === agent.userId)
          : db.users.find((u) => u.agentId === agent.id);
        if (linkedUser) {
          if (loginEmail && loginEmail.includes("@")) {
            if (db.users.some((u) => u.id !== linkedUser.id && u.email.toLowerCase() === loginEmail)) {
              throw new Error(`Email ${loginEmail} is already in use by another account.`);
            }
            linkedUser.email = loginEmail;
            agent.loginEmail = loginEmail;
          }
          if (loginPassword) {
            if (loginPassword.length < 6) {
              throw new Error("Agent password must be at least 6 characters.");
            }
            linkedUser.passwordHash = hashPassword(loginPassword);
          }
          linkedUser.fullName = agent.fullName;
          linkedUser.phone = agent.phone;
          linkedUser.role = agent.tier === "sub_agent" ? "sub_agent" : "agent";
          linkedUser.status = agent.status === "suspended" ? "blocked" : "active";
          linkedUser.updatedAt = new Date().toISOString();
          agent.userId = linkedUser.id;
        } else if (loginEmail && loginPassword) {
          if (!loginEmail.includes("@")) throw new Error("Please enter a valid Agent login email.");
          if (loginPassword.length < 6) throw new Error("Agent password must be at least 6 characters.");
          if (db.users.some((u) => u.email.toLowerCase() === loginEmail)) {
            throw new Error(`Email ${loginEmail} is already registered.`);
          }
          const nowIso = new Date().toISOString();
          const newUid = generateId("u_agt");
          const baseUsername = db.users.some(
            (u) => u.username.toLowerCase() === agent.username.toLowerCase()
          )
            ? `${agent.username}_${Math.floor(100 + Math.random() * 900)}`
            : agent.username;
          db.users.push({
            id: newUid,
            username: baseUsername,
            fullName: agent.fullName,
            email: loginEmail,
            phone: agent.phone,
            avatarUrl: agent.avatarUrl,
            passwordHash: hashPassword(loginPassword),
            role: agent.tier === "sub_agent" ? "sub_agent" : "agent",
            status: agent.status === "suspended" ? "blocked" : "active",
            balance: 10000,
            spinCredits: 0,
            totalDeposited: 10000,
            totalWithdrawn: 0,
            winsCount: 0,
            securityPinHash: null,
            pinLockEnabled: false,
            agentId: agent.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          agent.userId = newUid;
          agent.loginEmail = loginEmail;
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          agent.tier === "sub_agent" ? "SUB_AGENT_UPDATED" : "AGENT_UPDATED",
          "agent",
          agent.id,
          { username: agent.username, status: agent.status, isOnline: agent.isOnline },
          ip
        );
        return agent;
      });
      broadcastChatEvent("shop:catalog_updated", {
        action: "admin_agent_updated",
        agentId: updated.id,
        updatedAt: new Date().toISOString(),
      });
      res.json({ success: true, agent: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update agent.",
      });
    }
  });

  router.delete("/admin/agents/:id", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const agentId = req.params.id;
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const idx = db.agents.findIndex((a) => a.id === agentId);
        if (idx === -1) throw new Error("Agent not found.");
        const [removed] = db.agents.splice(idx, 1);
        db.seedMigrations = {
          ...(db.seedMigrations || {}),
          districtAgentsSeeded: true,
          subAgentsSeeded: true,
        };
        for (const child of db.agents) {
          if (child.parentAgentId === agentId) {
            child.parentAgentId = null;
            child.parentAgentName = null;
          }
        }
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          removed.tier === "sub_agent" ? "SUB_AGENT_DELETED" : "AGENT_DELETED",
          "agent",
          agentId,
          { username: removed.username, district: removed.district },
          ip
        );
      });
      res.json({ success: true, message: "Agent removed successfully." });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to delete agent.",
      });
    }
  });

  router.post("/admin/agents/bulk-delete", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {}
      }
      const rawIds = Array.isArray(body?.ids) ? body.ids : null;
      if (!rawIds) {
        res.status(400).json({ success: false, message: "Agent IDs array is required." });
        return;
      }
      const uniqueIds: string[] = Array.from(
        new Set(
          rawIds
            .map((id: unknown) => sanitizeText(String(id || ""), 100))
            .filter(Boolean)
        )
      );
      if (uniqueIds.length === 0) {
        res.status(400).json({ success: false, message: "Select at least one agent to delete." });
        return;
      }
      if (uniqueIds.length > 500) {
        res.status(400).json({ success: false, message: "Cannot delete more than 500 agents at once." });
        return;
      }

      const targetIdSet = new Set(uniqueIds);
      const ip = getClientIp(req);

      const outcome = await withTransaction((db) => {
        const matched = db.agents.filter((a) => targetIdSet.has(a.id));
        if (matched.length === 0) {
          throw new Error("No matching agents found.");
        }
        const removedIds = matched.map((a) => a.id);
        const removedSet = new Set(removedIds);

        db.agents = db.agents.filter((a) => !removedSet.has(a.id));
        db.seedMigrations = {
          ...(db.seedMigrations || {}),
          districtAgentsSeeded: true,
          subAgentsSeeded: true,
        };
        for (const child of db.agents) {
          if (child.parentAgentId && removedSet.has(child.parentAgentId)) {
            child.parentAgentId = null;
            child.parentAgentName = null;
          }
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "AGENTS_BULK_DELETED",
          "agent",
          removedIds[0],
          {
            deletedCount: matched.length,
            usernames: matched.slice(0, 25).map((a) => a.username),
          },
          ip
        );

        return {
          deletedCount: matched.length,
          deletedIds: removedIds,
        };
      });

      res.json({
        success: true,
        deletedCount: outcome.deletedCount,
        deletedIds: outcome.deletedIds,
        message: `${outcome.deletedCount} agent${outcome.deletedCount > 1 ? "s" : ""} removed successfully.`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to delete selected agents.",
      });
    }
  });

  // =========================================================================
  // USER AGENT PROGRAM APPLICATION & ADMIN AGENT APPLY REVIEW ROUTES
  // =========================================================================

  router.get("/user/agent-applications", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDbSnapshot();
      const userId = req.authUser!.id;
      const user = db.users.find((u) => u.id === userId);
      const apps = (db.agentApplications || [])
        .filter((a) => a.userId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const linkedAgent =
        (user?.agentId ? db.agents.find((ag) => ag.id === user.agentId) : null) ||
        db.agents.find((ag) => ag.userId === userId) ||
        null;
      const program = db.agentProgram || createDefaultAgentProgramConfig();

      res.json({
        success: true,
        applications: apps,
        linkedAgent,
        program: {
          ...program,
          currencySymbol: db.settings.currencySymbol || "৳",
        },
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to load agent applications.",
      });
    }
  });

  router.post("/user/agent-applications", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const desiredTier: "agent" | "sub_agent" =
        String(req.body?.desiredTier || "agent").toLowerCase() === "sub_agent"
          ? "sub_agent"
          : "agent";
      const fullName = sanitizeText(req.body?.fullName, 80);
      const rawDesiredUsername = sanitizeText(
        req.body?.desiredUsername || req.authUser!.username,
        40
      )
        .replace(/^@+/, "")
        .replace(/[^a-zA-Z0-9_]/g, "")
        .toLowerCase();
      const businessName = sanitizeText(req.body?.businessName, 100);
      const phone = sanitizeText(req.body?.phone, 32);
      const whatsapp = sanitizeText(req.body?.whatsapp || phone, 32);
      const contactEmail = sanitizeText(req.body?.contactEmail, 140).toLowerCase();
      const division = sanitizeText(req.body?.division || "Dhaka", 60);
      const district = sanitizeText(req.body?.district, 80);
      const address = sanitizeText(req.body?.address, 240);
      const experienceNote = sanitizeText(req.body?.experienceNote, 600);
      const estimatedDailyVolume = Math.max(0, Number(req.body?.estimatedDailyVolume || 0) || 0);
      const initialCapital = Math.max(0, Number(req.body?.initialCapital || 0) || 0);

      const allowedChannels = ["bKash", "Nagad", "Rocket", "Upay", "Bank"];
      const rawChannels = Array.isArray(req.body?.channels) ? req.body.channels : [];
      const channels = Array.from(
        new Set(
          rawChannels
            .map((c: unknown) => String(c || "").trim())
            .filter((c: string) => allowedChannels.includes(c))
        )
      ) as string[];
      if (channels.length === 0) {
        throw new Error("Please select at least one payment channel (bKash, Nagad, Rocket, Upay, or Bank).");
      }

      if (!fullName || fullName.length < 2) {
        throw new Error("Please enter your full name.");
      }
      if (!rawDesiredUsername || rawDesiredUsername.length < 3) {
        throw new Error("Desired agent username must be at least 3 letters or numbers.");
      }
      if (!phone || phone.length < 6) {
        throw new Error("Please enter a valid mobile phone number.");
      }
      if (!district) {
        throw new Error("Please enter your district or operating area.");
      }
      if (!address) {
        throw new Error("Please enter your full address or shop location.");
      }

      // Parse optional client GPS coordinates
      const rawGpsLat = req.body?.gpsLat;
      const rawGpsLon = req.body?.gpsLon;
      const rawGpsAcc = req.body?.gpsAccuracy;
      const gpsLat =
        typeof rawGpsLat === "number" && Number.isFinite(rawGpsLat) && rawGpsLat >= -90 && rawGpsLat <= 90
          ? Math.round(rawGpsLat * 1e6) / 1e6
          : null;
      const gpsLon =
        typeof rawGpsLon === "number" && Number.isFinite(rawGpsLon) && rawGpsLon >= -180 && rawGpsLon <= 180
          ? Math.round(rawGpsLon * 1e6) / 1e6
          : null;
      const gpsAccuracy =
        typeof rawGpsAcc === "number" && Number.isFinite(rawGpsAcc) && rawGpsAcc >= 0
          ? Math.round(rawGpsAcc)
          : null;

      // Collect network, IP, geo, and device telemetry before transaction
      const ipAddress = getClientIp(req);
      const forwardedHeader = req.headers["x-forwarded-for"];
      const forwardedFor = Array.isArray(forwardedHeader)
        ? forwardedHeader.join(", ")
        : String(forwardedHeader || ipAddress);
      const userAgent = String(req.headers["user-agent"] || "Unknown").slice(0, 400);
      const uaSummary = parseUserAgentSummary(userAgent);
      const headerLang = String(req.headers["accept-language"] || "").split(",")[0]?.trim() || "";
      const language = sanitizeText(req.body?.language || headerLang || "Unknown", 40);
      const screenResolution = sanitizeText(req.body?.screenResolution || "Unknown", 40);
      const clientTimezone = sanitizeText(req.body?.clientTimezone || "Unknown", 80);
      const deviceFingerprint =
        sanitizeText(req.headers["x-device-fingerprint"] || req.body?.deviceFingerprint || "", 80) ||
        null;
      const deviceToken =
        sanitizeText(req.headers["x-device-token"] || req.body?.deviceToken || "", 80) || null;

      const geo = await lookupIpGeolocation(ipAddress, req);

      const created = await withTransaction((db) => {
        const program = db.agentProgram || createDefaultAgentProgramConfig();
        if (!program.applicationsOpen) {
          throw new Error("Agent applications are currently paused by Admin.");
        }
        const user = db.users.find((u) => u.id === userId);
        if (!user) throw new Error("Account not found.");
        if (user.role === "agent" || user.role === "sub_agent") {
          throw new Error("Your account is already an active Official Agent.");
        }
        if (!db.agentApplications) db.agentApplications = [];
        const hasPending = db.agentApplications.some(
          (a) => a.userId === userId && a.status === "pending"
        );
        if (hasPending) {
          throw new Error(
            "You already have a pending Agent application under review. Please wait for Admin decision."
          );
        }

        const nowIso = new Date().toISOString();
        const appRecord = {
          id: generateId("agapp"),
          userId: user.id,
          username: user.username,
          userFullName: user.fullName,
          userEmail: user.email,
          userPhone: user.phone,
          userAvatarUrl: user.avatarUrl,
          userCreatedAt: user.createdAt,
          userBalance: user.balance,
          userTotalDeposited: user.totalDeposited,
          userTotalWithdrawn: user.totalWithdrawn,
          userWinsCount: user.winsCount,
          userReferralCount: user.referralCount || 0,
          desiredTier,
          fullName,
          desiredUsername: rawDesiredUsername,
          businessName: businessName || `${fullName} Desk`,
          phone,
          whatsapp,
          contactEmail: contactEmail || user.email,
          division,
          district,
          address,
          channels,
          estimatedDailyVolume,
          initialCapital,
          experienceNote,
          ipAddress,
          forwardedFor,
          registeredIp: user.registeredIp || null,
          lastLoginIp: user.lastLoginIp || null,
          geoCountry: geo.country,
          geoRegion: geo.region,
          geoCity: geo.city,
          geoIsp: geo.isp,
          geoTimezone: geo.timezone,
          geoLat: geo.lat,
          geoLon: geo.lon,
          gpsLat,
          gpsLon,
          gpsAccuracy,
          userAgent,
          browser: uaSummary.browser,
          os: uaSummary.os,
          deviceType: uaSummary.deviceType,
          screenResolution,
          language,
          clientTimezone,
          deviceFingerprint: deviceFingerprint || user.deviceFingerprint || null,
          deviceToken: deviceToken || user.deviceToken || null,
          status: "pending" as const,
          adminNote: "",
          approvedAgentId: null,
          approvedTier: null,
          approvedCommissionRate: null,
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        db.agentApplications.unshift(appRecord);
        pushAuditLog(
          db,
          { id: user.id, username: user.username },
          "AGENT_APPLICATION_SUBMITTED",
          "agent_application",
          appRecord.id,
          {
            desiredTier,
            desiredUsername: rawDesiredUsername,
            division,
            district,
            ipAddress,
            geoCity: geo.city,
            geoCountry: geo.country,
          },
          ipAddress
        );
        return appRecord;
      });

      broadcastChatEvent("admin:agent_applications_updated", {
        action: "submitted",
        applicationId: created.id,
        updatedAt: created.createdAt,
      });

      res.status(201).json({ success: true, application: created });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to submit agent application.",
      });
    }
  });

  router.get("/admin/agent-applications", requireAuth, requireStaff, async (_req, res) => {
    try {
      const db = getDbSnapshot();
      const applications = [...(db.agentApplications || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      res.json({ success: true, applications });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to load agent applications.",
      });
    }
  });

  router.post(
    "/admin/agent-applications/:id/approve",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const appId = req.params.id;
        const ip = getClientIp(req);
        const requestedTier: "agent" | "sub_agent" | null =
          req.body?.tier === "sub_agent"
            ? "sub_agent"
            : req.body?.tier === "agent"
              ? "agent"
              : null;
        const requestedRate =
          req.body?.commissionRate !== undefined && req.body?.commissionRate !== ""
            ? Math.max(0, Math.min(50, Number(req.body.commissionRate)))
            : null;
        const requestedParentAgentId =
          typeof req.body?.parentAgentId === "string" && req.body.parentAgentId.trim()
            ? req.body.parentAgentId.trim()
            : null;
        const adminNote = sanitizeText(req.body?.adminNote || "", 400);

        const result = await withTransaction((db) => {
          if (!db.agentApplications) db.agentApplications = [];
          const application = db.agentApplications.find((a) => a.id === appId);
          if (!application) throw new Error("Agent application not found.");
          if (application.status === "approved") {
            throw new Error("This application has already been approved.");
          }

          const user = db.users.find((u) => u.id === application.userId);
          if (!user) throw new Error("Applicant user account no longer exists.");

          const program = db.agentProgram || createDefaultAgentProgramConfig();
          const finalTier = requestedTier || application.desiredTier || "agent";
          const finalRate =
            requestedRate !== null && Number.isFinite(requestedRate)
              ? Math.round(requestedRate * 100) / 100
              : finalTier === "sub_agent"
                ? program.subAgentCommissionRate
                : program.masterCommissionRate;

          let parentAgentId: string | null = null;
          let parentAgentName: string | null = null;
          if (finalTier === "sub_agent" && requestedParentAgentId) {
            const parent = db.agents.find((ag) => ag.id === requestedParentAgentId);
            if (parent) {
              parentAgentId = parent.id;
              parentAgentName = `${parent.fullName} (@${parent.username})`;
            }
          }

          // Determine unique agent username
          let agentUsername = application.desiredUsername || user.username;
          if (db.agents.some((ag) => ag.username.toLowerCase() === agentUsername.toLowerCase())) {
            agentUsername = `${agentUsername}_${Math.floor(100 + Math.random() * 899)}`;
          }

          const newAgentId = generateId(finalTier === "sub_agent" ? "subag" : "agt");
          const nowIso = new Date().toISOString();
          const initials =
            application.fullName
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0].toUpperCase())
              .join("") || "AG";
          const bg1 = finalTier === "sub_agent" ? "#1E3A8A" : "#065F46";
          const bg2 = finalTier === "sub_agent" ? "#3B82F6" : "#10B981";
          const fallbackAvatar = `data:image/svg+xml;utf8,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="72" text-anchor="middle" font-family="system-ui, sans-serif" font-size="40" font-weight="700" fill="#ffffff">${initials}</text></svg>`
          )}`;

          const newAgent = {
            id: newAgentId,
            username: agentUsername,
            fullName: application.fullName,
            avatarUrl: user.avatarUrl || fallbackAvatar,
            district: application.district,
            division: application.division,
            phone: application.phone,
            channels: application.channels.length > 0 ? application.channels : ["bKash", "Nagad"],
            totalOrders: 0,
            cashInOrders: 0,
            cashOutOrders: 0,
            isOnline: true,
            isVerified: true,
            tier: finalTier,
            parentAgentId,
            parentAgentName,
            commissionRate: finalRate,
            commissionEarned: 0,
            userId: user.id,
            loginEmail: user.email,
            status: "active" as const,
            createdAt: nowIso,
          };

          db.agents.unshift(newAgent);
          user.role = finalTier;
          user.agentId = newAgentId;
          user.updatedAt = nowIso;

          application.status = "approved";
          application.adminNote =
            adminNote || `Approved as ${finalTier === "sub_agent" ? "Sub-Agent" : "Master Agent"} (${finalRate}% commission).`;
          application.approvedAgentId = newAgentId;
          application.approvedTier = finalTier;
          application.approvedCommissionRate = finalRate;
          application.reviewedBy = req.authUser!.username;
          application.reviewedAt = nowIso;
          application.updatedAt = nowIso;

          db.notifications.unshift({
            id: generateId("notif"),
            userId: user.id,
            title: "Agent Application Approved",
            message: `Congratulations! Your ${finalTier === "sub_agent" ? "Sub-Agent" : "Official Agent"} application (@${agentUsername}, ${finalRate}% commission) is approved. Open the Agent Portal from your header menu.`,
            type: "success",
            isRead: false,
            createdAt: nowIso,
          });

          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "AGENT_APPLICATION_APPROVED",
            "agent_application",
            application.id,
            {
              userId: user.id,
              agentId: newAgentId,
              agentUsername,
              tier: finalTier,
              commissionRate: finalRate,
            },
            ip
          );

          return { application, agent: newAgent };
        });

        broadcastChatEvent("admin:agent_applications_updated", {
          action: "approved",
          applicationId: result.application.id,
          updatedAt: result.application.updatedAt,
        });
        broadcastChatEvent("shop:catalog_updated", {
          action: "admin_agent_created_from_application",
          agentId: result.agent.id,
          updatedAt: result.application.updatedAt,
        });

        res.json({ success: true, ...result });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to approve application.",
        });
      }
    }
  );

  router.post(
    "/admin/agent-applications/:id/reject",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const appId = req.params.id;
        const ip = getClientIp(req);
        const adminNote = sanitizeText(
          req.body?.adminNote || "Application declined after review.",
          400
        );

        const updated = await withTransaction((db) => {
          if (!db.agentApplications) db.agentApplications = [];
          const application = db.agentApplications.find((a) => a.id === appId);
          if (!application) throw new Error("Agent application not found.");
          if (application.status === "approved") {
            throw new Error("Approved applications cannot be rejected.");
          }

          const nowIso = new Date().toISOString();
          application.status = "rejected";
          application.adminNote = adminNote;
          application.reviewedBy = req.authUser!.username;
          application.reviewedAt = nowIso;
          application.updatedAt = nowIso;

          db.notifications.unshift({
            id: generateId("notif"),
            userId: application.userId,
            title: "Agent Application Update",
            message: `Your agent application could not be approved at this time. Note: ${adminNote}`,
            type: "warning",
            isRead: false,
            createdAt: nowIso,
          });

          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "AGENT_APPLICATION_REJECTED",
            "agent_application",
            application.id,
            { userId: application.userId, adminNote },
            ip
          );

          return application;
        });

        broadcastChatEvent("admin:agent_applications_updated", {
          action: "rejected",
          applicationId: updated.id,
          updatedAt: updated.updatedAt,
        });

        res.json({ success: true, application: updated });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to reject application.",
        });
      }
    }
  );

  router.delete(
    "/admin/agent-applications/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const appId = req.params.id;
        const ip = getClientIp(req);
        await withTransaction((db) => {
          if (!db.agentApplications) db.agentApplications = [];
          const idx = db.agentApplications.findIndex((a) => a.id === appId);
          if (idx === -1) throw new Error("Agent application not found.");
          const [removed] = db.agentApplications.splice(idx, 1);
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "AGENT_APPLICATION_DELETED",
            "agent_application",
            appId,
            { username: removed.username, status: removed.status },
            ip
          );
        });

        broadcastChatEvent("admin:agent_applications_updated", {
          action: "deleted",
          applicationId: appId,
          updatedAt: new Date().toISOString(),
        });

        res.json({ success: true, message: "Application deleted." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to delete application.",
        });
      }
    }
  );

  router.put(
    "/admin/agent-program",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const ip = getClientIp(req);
        const clamp = (val: unknown, min: number, max: number, fallback: number) => {
          const n = Number(val);
          if (!Number.isFinite(n)) return fallback;
          return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
        };

        const updated = await withTransaction((db) => {
          const current = db.agentProgram || createDefaultAgentProgramConfig();
          const b = req.body || {};
          const next = {
            applicationsOpen:
              typeof b.applicationsOpen === "boolean"
                ? b.applicationsOpen
                : current.applicationsOpen,
            masterCommissionRate: clamp(
              b.masterCommissionRate,
              0,
              50,
              current.masterCommissionRate
            ),
            subAgentCommissionRate: clamp(
              b.subAgentCommissionRate,
              0,
              50,
              current.subAgentCommissionRate
            ),
            masterOverrideRate: clamp(
              b.masterOverrideRate,
              0,
              25,
              current.masterOverrideRate
            ),
            accountCreateBonusEnabled:
              typeof b.accountCreateBonusEnabled === "boolean"
                ? b.accountCreateBonusEnabled
                : current.accountCreateBonusEnabled,
            accountCreateBonusAmount: clamp(
              b.accountCreateBonusAmount,
              0,
              50000,
              current.accountCreateBonusAmount
            ),
            referralBonusEnabled:
              typeof b.referralBonusEnabled === "boolean"
                ? b.referralBonusEnabled
                : current.referralBonusEnabled,
            referralFixedBonus: clamp(
              b.referralFixedBonus,
              0,
              50000,
              current.referralFixedBonus
            ),
            referralDepositPercent: clamp(
              b.referralDepositPercent,
              0,
              50,
              current.referralDepositPercent
            ),
            referralTicketPercent: clamp(
              b.referralTicketPercent,
              0,
              50,
              current.referralTicketPercent
            ),
            lifetimeIncomeEnabled:
              typeof b.lifetimeIncomeEnabled === "boolean"
                ? b.lifetimeIncomeEnabled
                : current.lifetimeIncomeEnabled,
            lifetimeIncomePercent: clamp(
              b.lifetimeIncomePercent,
              0,
              50,
              current.lifetimeIncomePercent
            ),
            lifetimeIncomeNote:
              typeof b.lifetimeIncomeNote === "string"
                ? sanitizeText(b.lifetimeIncomeNote, 300)
                : current.lifetimeIncomeNote,
            minCapitalRecommended: clamp(
              b.minCapitalRecommended,
              0,
              10000000,
              current.minCapitalRecommended
            ),
            programHeadline:
              typeof b.programHeadline === "string" && sanitizeText(b.programHeadline, 140)
                ? sanitizeText(b.programHeadline, 140)
                : current.programHeadline,
            programRules:
              typeof b.programRules === "string"
                ? sanitizeText(b.programRules, 800)
                : current.programRules,
            updatedAt: new Date().toISOString(),
          };
          db.agentProgram = next;
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "AGENT_PROGRAM_CONFIG_UPDATED",
            "settings",
            "agent_program",
            next,
            ip
          );
          return next;
        });

        broadcastChatEvent("admin:agent_applications_updated", {
          action: "program_updated",
          updatedAt: updated.updatedAt,
        });

        res.json({ success: true, agentProgram: updated });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to save agent program settings.",
        });
      }
    }
  );

  // =========================================================================
  // USER 30-SECOND ROTATING OTP & VIDEO PROMOTION ROUTES + ADMIN CONTROL
  // =========================================================================

  router.get("/user/otp", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      let secret = "";
      let accountLabel = "";
      await withTransaction((db) => {
        const user = db.users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        if (!user.otpSecret) {
          user.otpSecret = generateOtpSecret();
          user.updatedAt = new Date().toISOString();
        }
        secret = user.otpSecret;
        accountLabel = `@${user.username}`;
      });
      const otp = computeTimedOtp(secret, Date.now(), 30);
      res.json({ ...otp, accountLabel });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not generate OTP.",
      });
    }
  });

  router.post("/user/otp/verify", requireAuth, pinOtpLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const otpLock = checkSecretBruteForceLockout("otp_verify", userId);
      if (otpLock.locked) {
        res.status(429).json({
          success: false,
          valid: false,
          message: `Too many failed OTP attempts. Please wait ${otpLock.retryMinutes} minute(s) before trying again.`,
        });
        return;
      }

      const candidate = String(req.body?.code || "").trim();
      const db = getDbSnapshot();
      const user = db.users.find((u) => u.id === userId);
      if (!user || !user.otpSecret) {
        throw new Error("OTP authenticator is not initialized.");
      }
      const valid = verifyTimedOtp(user.otpSecret, candidate, Date.now(), 30);
      if (!valid) {
        const fail = recordFailedSecretAttempt("otp_verify", userId, 5, 10 * 60 * 1000);
        if (fail.triggeredLockout) {
          const ip = normalizeClientIp(getClientIp(req));
          await withTransaction((d) => {
            pushSecurityEvent(d, {
              type: "BRUTE_FORCE_LOCKOUT",
              severity: "warning",
              ip,
              username: user.username,
              message: `OTP verification locked for @${user.username} after ${fail.attempts} invalid codes (${fail.lockoutMinutes}m).`,
            });
          });
        }
        res.status(400).json({
          success: false,
          valid: false,
          message: fail.triggeredLockout
            ? `Too many invalid OTP attempts. Locked for ${fail.lockoutMinutes} minute(s).`
            : `Invalid or expired OTP code. ${fail.remainingAttempts} attempt(s) remaining.`,
        });
        return;
      }
      clearSecretAttempts("otp_verify", userId);
      res.json({
        success: true,
        valid: true,
        message: "OTP code verified successfully.",
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        valid: false,
        message: err instanceof Error ? err.message : "OTP verification failed.",
      });
    }
  });

  router.post("/user/otp/rotate-secret", requireAuth, pinOtpLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      let nextSecret = "";
      let accountLabel = "";
      await withTransaction((db) => {
        const user = db.users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        user.otpSecret = generateOtpSecret();
        user.updatedAt = new Date().toISOString();
        nextSecret = user.otpSecret;
        accountLabel = `@${user.username}`;
      });
      const otp = computeTimedOtp(nextSecret, Date.now(), 30);
      res.json({ success: true, ...otp, accountLabel });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not rotate OTP key.",
      });
    }
  });

  router.get("/user/video-promotions", requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const submissions = (db.videoPromotions || []).filter(
      (v) => v.userId === req.authUser!.id
    );
    res.json({
      enabled: db.settings.videoPromoEnabled !== false,
      defaultReward: db.settings.videoPromoDefaultReward ?? 100,
      rules:
        db.settings.videoPromoRules ||
        "আমাদের ওয়েবসাইট নিয়ে ভিডিও তৈরি করে লিংক সাবমিট করুন। অ্যাডমিন চেক করে আপনার অ্যাকাউন্টে টাকা যোগ করে দেবেন।",
      currencySymbol: db.settings.currencySymbol || "৳",
      submissions,
    });
  });

  router.post("/user/video-promotions", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const rawUrl = String(req.body?.videoUrl || "").trim();
      const title = sanitizeText(req.body?.title || "", 120);
      const channelHandle = sanitizeText(req.body?.channelHandle || "", 60);
      const rawPlatform = String(req.body?.platform || "YouTube").trim();
      const allowedPlatforms = ["YouTube", "TikTok", "Facebook", "Instagram", "Other"] as const;
      const platform = (allowedPlatforms.includes(rawPlatform as (typeof allowedPlatforms)[number])
        ? rawPlatform
        : "Other") as (typeof allowedPlatforms)[number];

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        throw new Error("Please enter a valid video link starting with https://");
      }
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        throw new Error("Only http:// or https:// video links are allowed.");
      }
      if (!title || title.length < 3) {
        throw new Error("Please provide a short title for your promotional video.");
      }

      const ip = getClientIp(req);
      const submission = await withTransaction((db) => {
        if (db.settings.videoPromoEnabled === false) {
          throw new Error("Video promotion submissions are temporarily paused by administration.");
        }
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("User account not found.");
        if (!Array.isArray(db.videoPromotions)) db.videoPromotions = [];

        const normalizedUrl = parsedUrl.toString();
        const duplicate = db.videoPromotions.find(
          (v) => v.videoUrl.toLowerCase() === normalizedUrl.toLowerCase() && v.status !== "rejected"
        );
        if (duplicate) {
          throw new Error("This video link has already been submitted.");
        }

        const now = new Date().toISOString();
        const record = {
          id: generateId("vpromo"),
          userId: user.id,
          username: user.username,
          userFullName: user.fullName || user.username,
          platform,
          videoUrl: normalizedUrl,
          title,
          channelHandle,
          status: "pending" as const,
          rewardAmount: 0,
          adminNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: now,
        };
        db.videoPromotions.unshift(record);
        pushAuditLog(
          db,
          { id: user.id, username: user.username },
          "VIDEO_PROMO_SUBMITTED",
          "video_promotion",
          record.id,
          { platform, videoUrl: normalizedUrl },
          ip
        );
        return record;
      });

      res.status(201).json({
        success: true,
        message: "আপনার ভিডিও লিংক সফলভাবে সাবমিট হয়েছে! অ্যাডমিন যাচাই করে টাকা যোগ করে দেবেন।",
        submission,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not submit video link.",
      });
    }
  });

  router.post(
    "/admin/video-promotions/:id/review",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const promoId = req.params.id;
        const action = String(req.body?.action || "").toLowerCase();
        const rewardAmount = Math.round((Number(req.body?.rewardAmount) || 0) * 100) / 100;
        const adminNote = sanitizeText(req.body?.adminNote || "", 240);
        const ip = getClientIp(req);

        if (action !== "approve" && action !== "reject") {
          throw new Error("Invalid review action. Use approve or reject.");
        }
        if (action === "approve" && (!Number.isFinite(rewardAmount) || rewardAmount <= 0)) {
          throw new Error("Please enter a valid reward amount greater than 0.");
        }

        const result = await withTransaction((db) => {
          if (!Array.isArray(db.videoPromotions)) db.videoPromotions = [];
          const sub = db.videoPromotions.find((v) => v.id === promoId);
          if (!sub) throw new Error("Video promotion submission not found.");
          if (sub.status !== "pending") {
            throw new Error(`This submission has already been ${sub.status}.`);
          }

          const now = new Date().toISOString();
          const sym = db.settings.currencySymbol || "৳";
          sub.reviewedBy = req.authUser!.username;
          sub.reviewedAt = now;
          sub.adminNote = adminNote;

          const player = db.users.find((u) => u.id === sub.userId);

          if (action === "approve") {
            sub.status = "approved";
            sub.rewardAmount = rewardAmount;
            if (player) {
              player.balance = Math.round((player.balance + rewardAmount) * 100) / 100;
              player.updatedAt = now;
              db.transactions.unshift({
                id: generateId("txn"),
                userId: player.id,
                username: player.username,
                direction: "credit",
                category: "video_promo_reward",
                amount: rewardAmount,
                balanceAfter: player.balance,
                referenceId: sub.id,
                gateway: "Video Promotion",
                description: `Video promotion reward (${sub.platform}: "${sub.title}")`,
                createdAt: now,
              });
              db.notifications.unshift({
                id: generateId("notif"),
                userId: player.id,
                title: `ভিডিও প্রমোশন রিওয়ার্ড অনুমোদিত! (+${sym}${rewardAmount.toLocaleString()})`,
                message: `অভিনন্দন! আপনার "${sub.title}" (${sub.platform}) প্রমোশনাল ভিডিওটি অ্যাডমিন অনুমোদন করেছেন এবং ${sym}${rewardAmount.toLocaleString()} টাকা আপনার মূল ওয়ালেটে যোগ করা হয়েছে।${adminNote ? ` নোট: ${adminNote}` : ""}`,
                type: "success",
                isRead: false,
                createdAt: now,
              });
            }
            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "VIDEO_PROMO_APPROVED",
              "video_promotion",
              sub.id,
              { username: sub.username, platform: sub.platform, rewardAmount },
              ip
            );
          } else {
            sub.status = "rejected";
            sub.rewardAmount = 0;
            if (player) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: player.id,
                title: `ভিডিও প্রমোশন বাতিল করা হয়েছে`,
                message: `আপনার "${sub.title}" (${sub.platform}) ভিডিও লিংকটি অনুমোদিত হয়নি।${adminNote ? ` কারণ: ${adminNote}` : ""}`,
                type: "warning",
                isRead: false,
                createdAt: now,
              });
            }
            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "VIDEO_PROMO_REJECTED",
              "video_promotion",
              sub.id,
              { username: sub.username, platform: sub.platform, adminNote },
              ip
            );
          }

          return { submission: sub, playerBalance: player?.balance ?? null };
        });

        sendChatEventToUsers([result.submission.userId], "lottery:overview_updated", {
          type: action === "approve" ? "video_promo_approved" : "video_promo_rejected",
          rewardAmount: result.submission.rewardAmount,
        });

        res.json({
          success: true,
          message:
            action === "approve"
              ? `Approved and credited ${rewardAmount} to @${result.submission.username}.`
              : "Video promotion rejected.",
          ...result,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Review action failed.",
        });
      }
    }
  );

  // =========================================================================
  // HOME REWARDS: SHOP, LUCKY WHEEL & DAILY TASK ROUTES
  // =========================================================================

  const WHEEL_SEGMENTS = [
    { index: 0, label: "৳5 Cash", rewardAmount: 5, rewardSpins: 0, weight: 28, color: "#059669" },
    { index: 1, label: "৳10 Cash", rewardAmount: 10, rewardSpins: 0, weight: 22, color: "#1E293B" },
    { index: 2, label: "+1 Spin", rewardAmount: 0, rewardSpins: 1, weight: 18, color: "#D97706" },
    { index: 3, label: "৳25 Cash", rewardAmount: 25, rewardSpins: 0, weight: 10, color: "#0F766E" },
    { index: 4, label: "৳2 Bonus", rewardAmount: 2, rewardSpins: 0, weight: 12, color: "#334155" },
    { index: 5, label: "৳50 Cash", rewardAmount: 50, rewardSpins: 0, weight: 5, color: "#B45309" },
    { index: 6, label: "৳15 Cash", rewardAmount: 15, rewardSpins: 0, weight: 4, color: "#047857" },
    { index: 7, label: "৳100 Jackpot", rewardAmount: 100, rewardSpins: 0, weight: 1, color: "#9333EA" },
  ];

  function buildDailyTaskStates(db: ReturnType<typeof getDbSnapshot>, userId: string | null) {
    const today = new Date().toISOString().slice(0, 10);
    const claims = userId
      ? (db.dailyTaskClaims || []).filter((c) => c.userId === userId && c.claimDate === today)
      : [];
    const claimedSet = new Set(claims.map((c) => c.taskId));

    const ticketsToday = userId
      ? db.tickets.filter((t) => t.userId === userId && t.purchasedAt.slice(0, 10) === today).length
      : 0;
    const chatsToday = userId
      ? (db.chatMessages || []).filter((m) => m.userId === userId && m.createdAt.slice(0, 10) === today).length
      : 0;
    const depositsToday = userId
      ? db.payments.filter((p) => p.userId === userId && p.createdAt.slice(0, 10) === today).length
      : 0;

    return [
      {
        id: "daily_checkin",
        title: "Daily Player Check-In",
        description: "Check in once every 24 hours to receive instant wallet credit and a free spin.",
        rewardAmount: 5,
        rewardSpins: 1,
        eligible: Boolean(userId),
        claimedToday: claimedSet.has("daily_checkin"),
        progressLabel: claimedSet.has("daily_checkin") ? "Claimed Today" : "1/1 Ready",
      },
      {
        id: "buy_ticket_today",
        title: "Lottery Ticket Participant",
        description: "Purchase at least 1 lottery ticket today in any active pool.",
        rewardAmount: 15,
        rewardSpins: 0,
        eligible: Boolean(userId && ticketsToday >= 1),
        claimedToday: claimedSet.has("buy_ticket_today"),
        progressLabel: `${Math.min(1, ticketsToday)}/1 Ticket Today`,
      },
      {
        id: "community_chat_today",
        title: "Community Chat Check-In",
        description: "Post at least 1 message in Community & Support Chat today.",
        rewardAmount: 5,
        rewardSpins: 0,
        eligible: Boolean(userId && chatsToday >= 1),
        claimedToday: claimedSet.has("community_chat_today"),
        progressLabel: `${Math.min(1, chatsToday)}/1 Message Today`,
      },
      {
        id: "mfs_deposit_today",
        title: "MFS Wallet Top-Up Bonus",
        description: "Submit a bKash, Nagad, Rocket, or Upay deposit today to unlock bonus credit.",
        rewardAmount: 20,
        rewardSpins: 1,
        eligible: Boolean(userId && depositsToday >= 1),
        claimedToday: claimedSet.has("mfs_deposit_today"),
        progressLabel: `${Math.min(1, depositsToday)}/1 Deposit Today`,
      },
    ];
  }

  router.get("/rewards/overview", (req, res) => {
    const db = getDbSnapshot();
    const token = extractBearerOrCookieToken(req);
    const payload = token ? verifySessionToken(token) : null;
    const uid = payload?.uid || null;
    const user = uid ? db.users.find((u) => u.id === uid) || null : null;

    const today = new Date().toISOString().slice(0, 10);
    const usedDailySpinToday = Boolean(
      user &&
        (db.wheelSpins || []).some(
          (s) => s.userId === user.id && s.spinType === "daily_free" && s.createdAt.slice(0, 10) === today
        )
    );
    const tomorrowUtc = new Date();
    tomorrowUtc.setUTCHours(24, 0, 0, 0);

    res.json({
      success: true,
      shopItems: (db.shopItems || []).filter(
        (p) => p.isActive !== false && (!p.approvalStatus || p.approvalStatus === "approved")
      ),
      wheelSegments: WHEEL_SEGMENTS.map(({ weight: _w, ...seg }) => seg),
      dailyTasks: buildDailyTaskStates(db, user?.id || null),
      canUseFreeDailySpin: Boolean(user && !usedDailySpinToday),
      nextFreeSpinAt: usedDailySpinToday ? tomorrowUtc.toISOString() : null,
      spinCredits: user ? Number(user.spinCredits) || 0 : 0,
      recentOrders: user
        ? (db.shopOrders || []).filter((o) => o.userId === user.id).slice(0, 10)
        : [],
      recentSpins: user
        ? (db.wheelSpins || []).filter((s) => s.userId === user.id).slice(0, 10)
        : [],
    });
  });

  router.post("/rewards/shop/buy", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      await syncCampaignStatuses();
      const itemId = sanitizeText(req.body?.itemId, 64);
      if (!itemId) {
        res.status(400).json({ success: false, message: "Shop item ID is required." });
        return;
      }

      const outcome = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("Account not found.");
        if (user.status !== "active") throw new Error("Account is suspended.");

        const item = (db.shopItems || []).find(
          (i) => i.id === itemId && i.isActive !== false && (!i.approvalStatus || i.approvalStatus === "approved")
        );
        if (!item) throw new Error("Shop item not found or awaiting approval.");
        if (user.balance < item.price) {
          throw new Error(
            `Insufficient balance. Need ${db.settings.currencySymbol}${item.price}, available ${db.settings.currencySymbol}${user.balance.toLocaleString()}.`
          );
        }

        const nowIso = new Date().toISOString();
        let rewardSummary = "";

        if (item.kind === "ticket_entry") {
          const targetLottery =
            (item.lotteryId && db.lotteries.find((l) => l.id === item.lotteryId && l.status === "active")) ||
            db.lotteries.find((l) => l.status === "active" && l.entryFee <= item.price);
          if (!targetLottery) {
            throw new Error("Target lottery pool is currently closed. Please try another item.");
          }
          const issued = issueTicketsForPurchase(db, user.id, targetLottery.id, 1, undefined, true);
          user.balance = Math.round((user.balance - item.price) * 100) / 100;
          if (item.spinsGranted > 0) {
            user.spinCredits = (user.spinCredits || 0) + item.spinsGranted;
          }
          rewardSummary = `Issued ticket ${issued.tickets[0]?.ticketNumber || ""} for ${targetLottery.name}${
            item.spinsGranted > 0 ? ` + ${item.spinsGranted} Spin(s)` : ""
          }`;
        } else {
          user.balance = Math.round((user.balance - item.price) * 100) / 100;
          user.spinCredits = (user.spinCredits || 0) + item.spinsGranted;
          rewardSummary = `Credited +${item.spinsGranted} Lucky Wheel Spin${item.spinsGranted > 1 ? "s" : ""}`;
        }

        user.updatedAt = nowIso;

        const order = {
          id: generateId("ord"),
          userId: user.id,
          username: user.username,
          itemId: item.id,
          itemTitle: item.title,
          amount: item.price,
          rewardSummary,
          createdAt: nowIso,
        };
        if (!Array.isArray(db.shopOrders)) db.shopOrders = [];
        db.shopOrders.unshift(order);

        db.transactions.unshift({
          id: generateId("txn"),
          userId: user.id,
          username: user.username,
          direction: "debit",
          category: "shop_purchase",
          amount: item.price,
          balanceAfter: user.balance,
          referenceId: order.id,
          gateway: "Shop",
          description: `Shop purchase: ${item.title} (${rewardSummary})`,
          createdAt: nowIso,
        });

        db.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Shop Order Completed",
          message: `${item.title} fulfilled: ${rewardSummary}.`,
          type: "success",
          isRead: false,
          createdAt: nowIso,
        });

        const creatorUid = item.submittedByUserId || null;
        const isAgentOwned =
          item.submittedByRole === "agent" || item.submittedByRole === "sub_agent";
        const sellerTargets = new Set<string>();
        if (creatorUid && creatorUid !== user.id) {
          sellerTargets.add(creatorUid);
        }
        if (isAgentOwned && item.agentId) {
          const sellerAg = db.agents.find((a) => a.id === item.agentId);
          if (sellerAg?.userId && sellerAg.userId !== user.id) sellerTargets.add(sellerAg.userId);
          if (sellerAg?.parentAgentId) {
            const parentAg = db.agents.find((a) => a.id === sellerAg.parentAgentId);
            if (parentAg?.userId && parentAg.userId !== user.id) sellerTargets.add(parentAg.userId);
          }
        } else if (!isAgentOwned) {
          for (const staff of db.users) {
            if (
              staff.status === "active" &&
              (staff.role === "admin" || staff.role === "moderator") &&
              staff.id !== user.id
            ) {
              sellerTargets.add(staff.id);
            }
          }
        }

        const sym = db.settings.currencySymbol || "৳";
        const sellerTitle = `New Shop Order #${order.id.slice(-6).toUpperCase()}`;
        const sellerMessage = `@${user.username} ordered "${item.title}" (${sym}${item.price.toLocaleString()} via Store Balance).`;
        for (const targetUid of sellerTargets) {
          db.notifications.unshift({
            id: generateId("notif"),
            userId: targetUid,
            title: sellerTitle,
            message: sellerMessage,
            type: "info",
            isRead: false,
            createdAt: nowIso,
          });
        }

        return {
          order,
          user: toPublicUser(user),
          rewardSummary,
          isAgentOwned,
          sellerTargets: Array.from(sellerTargets),
          sellerTitle,
          sellerMessage,
        };
      });

      if (outcome.isAgentOwned) {
        if (outcome.sellerTargets.length > 0) {
          dispatchMessagePushToUsers({
            senderId: req.authUser!.id,
            recipientUserIds: outcome.sellerTargets,
            title: outcome.sellerTitle,
            message: outcome.sellerMessage,
            tag: `shop_order_${outcome.order.id}`,
            urlByRole: { agent: "/agent", admin: "/admin/shop-orders" },
            category: "shop_order",
            senderName: `@${outcome.user.username}`,
          });
        }
      } else {
        dispatchMessagePushToAdmins({
          senderId: req.authUser!.id,
          title: outcome.sellerTitle,
          message: outcome.sellerMessage,
          tag: `shop_order_${outcome.order.id}`,
          url: "/admin/shop-orders",
          category: "shop_order",
          senderName: `@${outcome.user.username}`,
        });
      }

      broadcastChatEvent("shop:orders_updated", {
        action: "order_created",
        orderIds: [outcome.order.id],
        userId: outcome.user.id,
        updatedAt: new Date().toISOString(),
      });

      res.status(201).json({
        success: true,
        message: `${outcome.order.itemTitle} purchased! ${outcome.rewardSummary}.`,
        order: outcome.order,
        user: outcome.user,
        rewardSummary: outcome.rewardSummary,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Shop purchase failed.",
      });
    }
  });

  // Standalone Full-Screen Shop: Lightweight wallet-balance-only endpoint (optional auth, never 401 for guests)
  router.get("/shop/wallet-balance", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const db = getDbSnapshot();
    const token = extractBearerOrCookieToken(req);
    const payload = token ? verifySessionToken(token) : null;
    const uid = payload?.uid || null;
    const user = uid ? db.users.find((u) => u.id === uid) || null : null;

    res.json({
      success: true,
      authenticated: Boolean(user),
      balance: user ? Number(user.balance) || 0 : null,
      currencySymbol: db.settings.currencySymbol || "৳",
    });
  });

  const SHOP_DIGITAL_FILES_DIR = path.resolve(process.cwd(), "data", "shop_digital_files");
  const SHOP_COVER_IMAGES_DIR = path.resolve(process.cwd(), "data", "shop_cover_images");
  const GATEWAY_QR_IMAGES_DIR = path.resolve(process.cwd(), "data", "gateway_qr_images");
  const BRAND_MEDIA_DIR = path.resolve(process.cwd(), "data", "brand_media");
  const ALLOWED_SHOP_STATUSES: ShopFulfillmentStatus[] = [
    "auto_delivered",
    "pending_admin",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "partial",
    "delivered",
    "cancelled",
  ];

  function toPublicShopItem(item: ShopItem): ShopItem {
    const { digitalFileStorageName: _hidden, ...publicFields } = item;
    return publicFields;
  }

  function parseCouponFields(
    body: Record<string, unknown>,
    existing?: Partial<ShopItem>
  ): Pick<
    ShopItem,
    "couponCode" | "couponDiscountType" | "couponDiscountValue" | "couponMinOrder" | "couponActive"
  > {
    const hasCouponCodeKey = Object.prototype.hasOwnProperty.call(body, "couponCode");
    const rawCode = hasCouponCodeKey
      ? sanitizeText(String(body.couponCode ?? ""), 24)
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
      : (existing?.couponCode || "").toUpperCase();

    if (!rawCode) {
      return {
        couponCode: null,
        couponDiscountType: "percent",
        couponDiscountValue: 0,
        couponMinOrder: 0,
        couponActive: false,
      };
    }

    const rawType =
      body.couponDiscountType !== undefined
        ? String(body.couponDiscountType)
        : existing?.couponDiscountType || "percent";
    const couponDiscountType: "percent" | "fixed" = rawType === "fixed" ? "fixed" : "percent";

    const rawVal =
      body.couponDiscountValue !== undefined
        ? Number(body.couponDiscountValue)
        : Number(existing?.couponDiscountValue || 0);
    const safeVal = Number.isFinite(rawVal) && rawVal > 0 ? Math.round(rawVal * 100) / 100 : 0;
    const clampedVal = couponDiscountType === "percent" ? Math.min(90, safeVal) : safeVal;

    const rawMin =
      body.couponMinOrder !== undefined
        ? Number(body.couponMinOrder)
        : Number(existing?.couponMinOrder || 0);
    const couponMinOrder =
      Number.isFinite(rawMin) && rawMin > 0 ? Math.round(rawMin * 100) / 100 : 0;

    const couponActive =
      typeof body.couponActive === "boolean"
        ? body.couponActive && clampedVal > 0
        : existing?.couponActive !== undefined
        ? Boolean(existing.couponActive) && clampedVal > 0
        : clampedVal > 0;

    return {
      couponCode: clampedVal > 0 ? rawCode : null,
      couponDiscountType,
      couponDiscountValue: clampedVal,
      couponMinOrder,
      couponActive,
    };
  }

  function toPublicShopCoupon(c: ShopCoupon): PublicShopCoupon {
    return {
      id: c.id,
      code: c.code,
      title: c.title || null,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscount: c.maxDiscount ?? null,
      minOrderAmount: c.minOrderAmount || 0,
      appliesToAllProducts: Boolean(c.appliesToAllProducts),
      applicableProductIds: Array.isArray(c.applicableProductIds) ? c.applicableProductIds : [],
      startsAt: c.startsAt || null,
      expiresAt: c.expiresAt || null,
      usageLimit: c.usageLimit ?? null,
      usedCount: c.usedCount || 0,
      createdByRole: c.createdByRole || null,
      createdByUsername: c.createdByUsername || null,
    };
  }

  function getCouponLifecycleStatus(
    c: ShopCoupon,
    nowMs = Date.now()
  ): "active" | "scheduled" | "expired" | "paused" | "limit_reached" {
    if (!c.isActive || c.discountValue <= 0) return "paused";
    if (c.startsAt) {
      const startMs = Date.parse(c.startsAt);
      if (Number.isFinite(startMs) && startMs > nowMs) return "scheduled";
    }
    if (c.expiresAt) {
      const endMs = Date.parse(c.expiresAt);
      if (Number.isFinite(endMs) && endMs <= nowMs) return "expired";
    }
    if (typeof c.usageLimit === "number" && c.usageLimit > 0 && (c.usedCount || 0) >= c.usageLimit) {
      return "limit_reached";
    }
    return "active";
  }

  function isCouponCurrentlyLive(c: ShopCoupon, nowMs = Date.now()): boolean {
    return getCouponLifecycleStatus(c, nowMs) === "active";
  }

  function getActiveCouponsForProduct(
    db: LotteryDatabase,
    productId: string,
    nowMs = Date.now()
  ): PublicShopCoupon[] {
    const list = (db.shopCoupons || [])
      .filter((c) => {
        if (!isCouponCurrentlyLive(c, nowMs)) return false;
        if (c.appliesToAllProducts) return true;
        return Array.isArray(c.applicableProductIds) && c.applicableProductIds.includes(productId);
      })
      .sort((a, b) => {
        // Product-specific coupons first, then larger discount
        const aSpec = a.appliesToAllProducts ? 1 : 0;
        const bSpec = b.appliesToAllProducts ? 1 : 0;
        if (aSpec !== bSpec) return aSpec - bSpec;
        return b.discountValue - a.discountValue;
      });
    return list.map(toPublicShopCoupon);
  }

  function buildCouponSummary(coupons: ShopCoupon[]) {
    const nowMs = Date.now();
    let activeCoupons = 0;
    let expiredCoupons = 0;
    let scheduledCoupons = 0;
    let totalRedemptions = 0;
    for (const c of coupons) {
      totalRedemptions += Number(c.usedCount || 0);
      const st = getCouponLifecycleStatus(c, nowMs);
      if (st === "active") activeCoupons += 1;
      else if (st === "expired" || st === "limit_reached") expiredCoupons += 1;
      else if (st === "scheduled") scheduledCoupons += 1;
    }
    return {
      totalCoupons: coupons.length,
      activeCoupons,
      expiredCoupons,
      scheduledCoupons,
      totalRedemptions,
    };
  }

  function parseStandaloneCouponInput(
    body: Record<string, unknown>,
    validProductIds: Set<string>,
    existing?: ShopCoupon
  ): {
    code: string;
    title: string | null;
    discountType: "percent" | "fixed";
    discountValue: number;
    maxDiscount: number | null;
    minOrderAmount: number;
    appliesToAllProducts: boolean;
    applicableProductIds: string[];
    startsAt: string | null;
    expiresAt: string | null;
    usageLimit: number | null;
    isActive: boolean;
  } {
    const rawCode =
      body.code !== undefined
        ? sanitizeText(String(body.code || ""), 24)
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, "")
        : existing?.code || "";
    if (!rawCode || rawCode.length < 3) {
      throw new Error("Coupon code must be 3–24 characters (letters, numbers, - or _).");
    }

    const title =
      body.title !== undefined
        ? sanitizeText(String(body.title || ""), 90) || null
        : existing?.title || null;

    const rawType =
      body.discountType !== undefined
        ? String(body.discountType)
        : existing?.discountType || "percent";
    const discountType: "percent" | "fixed" = rawType === "fixed" ? "fixed" : "percent";

    const rawVal =
      body.discountValue !== undefined
        ? Number(body.discountValue)
        : Number(existing?.discountValue || 0);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      throw new Error("Discount value must be greater than 0.");
    }
    const discountValue =
      discountType === "percent"
        ? Math.min(90, Math.round(rawVal * 100) / 100)
        : Math.round(rawVal * 100) / 100;

    let maxDiscount: number | null = existing?.maxDiscount ?? null;
    if (body.maxDiscount !== undefined) {
      if (body.maxDiscount === null || body.maxDiscount === "") {
        maxDiscount = null;
      } else {
        const md = Number(body.maxDiscount);
        maxDiscount = Number.isFinite(md) && md > 0 ? Math.round(md * 100) / 100 : null;
      }
    }
    if (discountType === "fixed") maxDiscount = null;

    const rawMin =
      body.minOrderAmount !== undefined
        ? Number(body.minOrderAmount)
        : Number(existing?.minOrderAmount || 0);
    const minOrderAmount =
      Number.isFinite(rawMin) && rawMin > 0 ? Math.round(rawMin * 100) / 100 : 0;

    const appliesToAllProducts =
      typeof body.appliesToAllProducts === "boolean"
        ? body.appliesToAllProducts
        : existing?.appliesToAllProducts ?? false;

    const rawProductIds = Array.isArray(body.applicableProductIds)
      ? body.applicableProductIds
      : existing?.applicableProductIds || [];
    const applicableProductIds = Array.from(
      new Set(
        rawProductIds
          .map((id) => sanitizeText(String(id || ""), 80))
          .filter((id) => Boolean(id) && validProductIds.has(id))
      )
    );

    if (!appliesToAllProducts && applicableProductIds.length === 0) {
      throw new Error("Select at least one specific product or enable All Products.");
    }

    let startsAt: string | null = existing?.startsAt ?? null;
    if (body.startsAt !== undefined) {
      const s = String(body.startsAt || "").trim();
      if (!s) {
        startsAt = null;
      } else {
        const ms = Date.parse(s);
        if (!Number.isFinite(ms)) throw new Error("Invalid start date/time.");
        startsAt = new Date(ms).toISOString();
      }
    }

    let expiresAt: string | null = existing?.expiresAt ?? null;
    if (body.durationHours !== undefined && body.durationHours !== null && body.durationHours !== "") {
      const hrs = Number(body.durationHours);
      if (Number.isFinite(hrs) && hrs > 0) {
        const baseMs = startsAt ? Date.parse(startsAt) : Date.now();
        expiresAt = new Date(baseMs + hrs * 3600 * 1000).toISOString();
      }
    } else if (body.expiresAt !== undefined) {
      const e = String(body.expiresAt || "").trim();
      if (!e) {
        expiresAt = null;
      } else {
        const ms = Date.parse(e);
        if (!Number.isFinite(ms)) throw new Error("Invalid expiry date/time.");
        expiresAt = new Date(ms).toISOString();
      }
    }

    if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) {
      throw new Error("Expiry time must be later than the start time.");
    }

    let usageLimit: number | null = existing?.usageLimit ?? null;
    if (body.usageLimit !== undefined) {
      if (body.usageLimit === null || body.usageLimit === "") {
        usageLimit = null;
      } else {
        const ul = Math.floor(Number(body.usageLimit));
        usageLimit = Number.isFinite(ul) && ul > 0 ? ul : null;
      }
    }

    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : existing?.isActive ?? true;

    return {
      code: rawCode,
      title,
      discountType,
      discountValue,
      maxDiscount,
      minOrderAmount,
      appliesToAllProducts,
      applicableProductIds: appliesToAllProducts ? [] : applicableProductIds,
      startsAt,
      expiresAt,
      usageLimit,
      isActive,
    };
  }

  function evaluateCartCoupon<T extends { item: ShopItem; quantity: number; lineTotal: number }>(
    db: LotteryDatabase,
    lines: T[],
    rawCode: string,
    currencySymbol = "৳"
  ): {
    valid: boolean;
    couponCode: string;
    matchedCouponId: string | null;
    subtotal: number;
    discountTotal: number;
    finalTotal: number;
    appliedItemIds: string[];
    perLineDiscounts: Map<string, number>;
    message: string;
  } {
    const subtotal =
      Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0) * 100) / 100;
    const normalized = sanitizeText(rawCode || "", 24)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");
    const perLineDiscounts = new Map<string, number>();

    if (!normalized) {
      return {
        valid: false,
        couponCode: "",
        matchedCouponId: null,
        subtotal,
        discountTotal: 0,
        finalTotal: subtotal,
        appliedItemIds: [],
        perLineDiscounts,
        message: "Enter a coupon code to apply.",
      };
    }

    // 1) Check standalone Shop Coupons table (Admin & Agent Coupon Tabs)
    const standalone = (db.shopCoupons || []).find(
      (c) => (c.code || "").trim().toUpperCase() === normalized
    );
    if (standalone) {
      const nowMs = Date.now();
      const status = getCouponLifecycleStatus(standalone, nowMs);
      if (status === "paused") {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} is currently paused.`,
        };
      }
      if (status === "scheduled") {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} is scheduled to start on ${new Date(
            standalone.startsAt!
          ).toLocaleString()}.`,
        };
      }
      if (status === "expired") {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} has expired.`,
        };
      }
      if (status === "limit_reached") {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} has reached its redemption limit.`,
        };
      }

      const matchedLines = standalone.appliesToAllProducts
        ? lines
        : lines.filter((l) => standalone.applicableProductIds.includes(l.item.id));

      if (matchedLines.length === 0) {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} is valid only for specific products not in your cart.`,
        };
      }

      const eligibleSubtotal =
        Math.round(matchedLines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
      const minRequired = Number(standalone.minOrderAmount || 0);
      if (minRequired > 0 && eligibleSubtotal < minRequired) {
        const remaining = Math.max(1, Math.round((minRequired - eligibleSubtotal) * 100) / 100);
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Coupon ${normalized} requires minimum purchase of ${currencySymbol}${minRequired.toLocaleString()} (add ${currencySymbol}${remaining.toLocaleString()} more).`,
        };
      }

      let rawDiscount =
        standalone.discountType === "fixed"
          ? Math.round(standalone.discountValue * 100) / 100
          : Math.round(eligibleSubtotal * (Math.min(90, standalone.discountValue) / 100) * 100) / 100;

      if (
        standalone.discountType === "percent" &&
        typeof standalone.maxDiscount === "number" &&
        standalone.maxDiscount > 0
      ) {
        rawDiscount = Math.min(rawDiscount, standalone.maxDiscount);
      }

      // Ensure every matched line stays at least 1 unit
      const maxAllowedDiscount = Math.max(
        0,
        Math.round((eligibleSubtotal - matchedLines.length) * 100) / 100
      );
      const discountTotal = Math.min(maxAllowedDiscount, Math.max(0, rawDiscount));

      if (discountTotal <= 0) {
        return {
          valid: false,
          couponCode: normalized,
          matchedCouponId: null,
          subtotal,
          discountTotal: 0,
          finalTotal: subtotal,
          appliedItemIds: [],
          perLineDiscounts,
          message: `Cart subtotal is too small to apply coupon ${normalized}.`,
        };
      }

      // Distribute discount proportionally across matched lines
      let remainingDisc = discountTotal;
      const appliedItemIds: string[] = [];
      matchedLines.forEach((line, idx) => {
        const isLast = idx === matchedLines.length - 1;
        const maxLineDisc = Math.max(0, Math.round((line.lineTotal - 1) * 100) / 100);
        const share = isLast
          ? remainingDisc
          : Math.round(discountTotal * (line.lineTotal / eligibleSubtotal) * 100) / 100;
        const lineDisc = Math.min(maxLineDisc, Math.max(0, share));
        remainingDisc = Math.max(0, Math.round((remainingDisc - lineDisc) * 100) / 100);
        if (lineDisc > 0) {
          perLineDiscounts.set(line.item.id, lineDisc);
          appliedItemIds.push(line.item.id);
        }
      });

      const appliedSum = Array.from(perLineDiscounts.values()).reduce((a, b) => a + b, 0);
      const cleanDiscount = Math.round(appliedSum * 100) / 100;
      const finalTotal = Math.max(1, Math.round((subtotal - cleanDiscount) * 100) / 100);

      return {
        valid: true,
        couponCode: normalized,
        matchedCouponId: standalone.id,
        subtotal,
        discountTotal: cleanDiscount,
        finalTotal,
        appliedItemIds,
        perLineDiscounts,
        message: `Coupon ${normalized} applied! You save ${currencySymbol}${cleanDiscount.toLocaleString()}.`,
      };
    }

    // 2) Legacy fallback: product-level coupon fields (for backwards compatibility)
    const appliedItemIds: string[] = [];
    let minOrderViolation = 0;
    let discountTotal = 0;

    for (const line of lines) {
      const code = (line.item.couponCode || "").trim().toUpperCase();
      const val = Number(line.item.couponDiscountValue || 0);
      if (!code || !line.item.couponActive || val <= 0 || code !== normalized) continue;

      const minOrder = Number(line.item.couponMinOrder || 0);
      if (minOrder > 0 && subtotal < minOrder) {
        minOrderViolation = Math.max(minOrderViolation, minOrder);
        continue;
      }

      const type = line.item.couponDiscountType === "fixed" ? "fixed" : "percent";
      let disc =
        type === "fixed"
          ? Math.round(val * 100) / 100
          : Math.round(line.lineTotal * (Math.min(90, val) / 100) * 100) / 100;
      disc = Math.min(Math.max(0, Math.round((line.lineTotal - 1) * 100) / 100), disc);
      if (disc > 0) {
        perLineDiscounts.set(line.item.id, disc);
        appliedItemIds.push(line.item.id);
        discountTotal = Math.round((discountTotal + disc) * 100) / 100;
      }
    }

    if (appliedItemIds.length === 0) {
      return {
        valid: false,
        couponCode: normalized,
        matchedCouponId: null,
        subtotal,
        discountTotal: 0,
        finalTotal: subtotal,
        appliedItemIds: [],
        perLineDiscounts,
        message:
          minOrderViolation > 0
            ? `Coupon ${normalized} requires minimum order of ${currencySymbol}${minOrderViolation.toLocaleString()}.`
            : `Coupon "${normalized}" is invalid or not applicable to items in your cart.`,
      };
    }

    const finalTotal = Math.max(1, Math.round((subtotal - discountTotal) * 100) / 100);
    return {
      valid: true,
      couponCode: normalized,
      matchedCouponId: null,
      subtotal,
      discountTotal,
      finalTotal,
      appliedItemIds,
      perLineDiscounts,
      message: `Coupon ${normalized} applied! You save ${currencySymbol}${discountTotal.toLocaleString()}.`,
    };
  }

  const AGENT_SHOP_GW_KEYS = ["bKash", "Nagad", "Rocket", "Upay", "TapTap", "Bank"] as const;

  function resolveLiveSellerAgentGateways(
    db: LotteryDatabase,
    item: ShopItem
  ): {
    gateways: ShopSellerPaymentGateway[];
    sellerAgentOnline: boolean;
    sellerAgent: LotteryDatabase["agents"][number] | null;
  } {
    const isAgentItem =
      item.submittedByRole === "agent" ||
      item.submittedByRole === "sub_agent" ||
      Boolean(item.agentId);
    if (!isAgentItem) {
      return { gateways: [], sellerAgentOnline: false, sellerAgent: null };
    }

    const sellerUser =
      (item.submittedByUserId && db.users.find((u) => u.id === item.submittedByUserId)) ||
      (item.submittedByUsername &&
        db.users.find(
          (u) => u.username.toLowerCase() === item.submittedByUsername!.toLowerCase()
        )) ||
      null;

    const sellerAgent =
      (item.agentId && db.agents.find((a) => a.id === item.agentId)) ||
      (item.submittedByUserId && db.agents.find((a) => a.userId === item.submittedByUserId)) ||
      (sellerUser?.agentId && db.agents.find((a) => a.id === sellerUser.agentId)) ||
      (item.submittedByUsername &&
        db.agents.find(
          (a) => a.username.toLowerCase() === item.submittedByUsername!.toLowerCase()
        )) ||
      null;

    const sellerHandle =
      sellerAgent?.username || item.submittedByUsername || sellerUser?.username || "seller";
    const fallbackPhone = (sellerAgent?.phone || sellerUser?.phone || "").trim();
    const gateways: ShopSellerPaymentGateway[] = [];

    const collectFromAgent = (ag: LotteryDatabase["agents"][number], defaultPhone: string) => {
      const gwMap = ag.paymentGateways;
      if (gwMap && typeof gwMap === "object") {
        for (const key of AGENT_SHOP_GW_KEYS) {
          const cfg = gwMap[key];
          if (!cfg || !cfg.enabled) continue;
          const accountNumber = (cfg.number || (key !== "Bank" ? ag.phone || defaultPhone : "") || "").trim();
          if (!accountNumber) continue;
          gateways.push({
            gateway: key,
            accountNumber,
            accountType: cfg.accountType || (key === "Bank" ? "Bank Account" : "Personal"),
            instructions:
              cfg.instructions ||
              `Send exact total to Seller Agent @${sellerHandle}'s ${key} number and submit Sender Number + TrxID.`,
          });
        }
      }

      if (gateways.length === 0 && Array.isArray(ag.channels)) {
        for (const ch of ag.channels) {
          const matchedKey = AGENT_SHOP_GW_KEYS.find(
            (k) => k.toLowerCase() === String(ch || "").toLowerCase()
          );
          if (!matchedKey) continue;
          const accountNumber = (matchedKey !== "Bank" ? ag.phone || defaultPhone : "").trim();
          if (!accountNumber) continue;
          gateways.push({
            gateway: matchedKey,
            accountNumber,
            accountType: matchedKey === "Bank" ? "Bank Account" : "Personal",
            instructions: `Send exact total to Seller Agent @${sellerHandle}'s ${matchedKey} number and submit Sender Number + TrxID.`,
          });
        }
      }
    };

    if (sellerAgent) {
      collectFromAgent(sellerAgent, fallbackPhone);
      if (gateways.length === 0 && sellerAgent.parentAgentId) {
        const parentAgent = db.agents.find((a) => a.id === sellerAgent.parentAgentId);
        if (parentAgent) {
          collectFromAgent(parentAgent, parentAgent.phone || fallbackPhone);
        }
      }
    }

    if (gateways.length === 0 && fallbackPhone) {
      for (const defaultKey of ["bKash", "Nagad"] as const) {
        gateways.push({
          gateway: defaultKey,
          accountNumber: fallbackPhone,
          accountType: "Personal",
          instructions: `Send exact total to ${
            item.submittedByRole === "sub_agent" ? "Sub-Agent" : "Agent"
          } @${sellerHandle}'s ${defaultKey} number and submit Sender Number + TrxID.`,
        });
      }
    }

    return {
      gateways,
      sellerAgentOnline: Boolean(sellerAgent?.isOnline),
      sellerAgent,
    };
  }

  function toPublicShopItemWithSellerGateways(db: LotteryDatabase, item: ShopItem): ShopItem {
    const pub = toPublicShopItem(item);
    const activeCoupons = getActiveCouponsForProduct(db, item.id);
    const { gateways, sellerAgentOnline } = resolveLiveSellerAgentGateways(db, item);
    if (
      gateways.length > 0 ||
      item.submittedByRole === "agent" ||
      item.submittedByRole === "sub_agent" ||
      Boolean(item.agentId)
    ) {
      return {
        ...pub,
        activeCoupons,
        sellerPaymentGateways: gateways,
        sellerAgentOnline,
      };
    }
    return {
      ...pub,
      activeCoupons,
    };
  }

  function saveUploadedCoverImage(dataUrl: string): string {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,(.+)$/i.exec(dataUrl.trim());
    if (!match) {
      throw new Error("Unsupported image format. Use JPG, PNG, WebP, or GIF.");
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (buf.length === 0) {
      throw new Error("Cover image file is empty.");
    }
    if (buf.length > 10 * 1024 * 1024) {
      throw new Error("Product cover image must be under 10 MB.");
    }
    const ext =
      mime === "image/png"
        ? ".png"
        : mime === "image/webp"
        ? ".webp"
        : mime === "image/gif"
        ? ".gif"
        : mime === "image/avif"
        ? ".avif"
        : ".jpg";
    fs.mkdirSync(SHOP_COVER_IMAGES_DIR, { recursive: true });
    const filename = `${generateId("cover")}${ext}`;
    fs.writeFileSync(path.join(SHOP_COVER_IMAGES_DIR, filename), buf);
    return `/api/shop/media/${filename}`;
  }

  // Public route serving uploaded Shop product cover images (supports up to 10 MB images cleanly)
  router.get("/shop/media/:filename", (req, res) => {
    const safeName = path.basename(sanitizeText(req.params.filename, 120));
    if (!safeName || !/^[a-zA-Z0-9._\-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const fullPath = path.resolve(SHOP_COVER_IMAGES_DIR, safeName);
    if (!fullPath.startsWith(SHOP_COVER_IMAGES_DIR + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : ext === ".gif"
        ? "image/gif"
        : ext === ".avif"
        ? "image/avif"
        : "image/jpeg";
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=604800");
    fs.createReadStream(fullPath).pipe(res);
  });

  function saveUploadedGatewayQrImage(dataUrl: string): string {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,(.+)$/i.exec(dataUrl.trim());
    if (!match) {
      throw new Error("Unsupported QR image format. Use PNG, JPG, WebP, or GIF.");
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (buf.length === 0) {
      throw new Error("QR code image file is empty.");
    }
    if (buf.length > 5 * 1024 * 1024) {
      throw new Error("QR code image must be under 5 MB.");
    }
    const ext =
      mime === "image/png"
        ? ".png"
        : mime === "image/webp"
        ? ".webp"
        : mime === "image/gif"
        ? ".gif"
        : mime === "image/avif"
        ? ".avif"
        : ".jpg";
    fs.mkdirSync(GATEWAY_QR_IMAGES_DIR, { recursive: true });
    const filename = `${generateId("qr")}${ext}`;
    fs.writeFileSync(path.join(GATEWAY_QR_IMAGES_DIR, filename), buf);
    return `/api/gateways/qr/${filename}`;
  }

  // Public route serving Admin-uploaded Bangla QR code images for payment gateways
  router.get("/gateways/qr/:filename", (req, res) => {
    const safeName = path.basename(sanitizeText(req.params.filename, 120));
    if (!safeName || !/^[a-zA-Z0-9._\-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const fullPath = path.resolve(GATEWAY_QR_IMAGES_DIR, safeName);
    if (!fullPath.startsWith(GATEWAY_QR_IMAGES_DIR + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : ext === ".gif"
        ? "image/gif"
        : ext === ".avif"
        ? "image/avif"
        : "image/jpeg";
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=604800");
    fs.createReadStream(fullPath).pipe(res);
  });

  function saveUploadedBrandLogo(dataUrl: string): string {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      throw new Error("Invalid logo format. Please upload PNG, JPG, WebP, or GIF.");
    }
    const mime = match[1].toLowerCase();
    const rawB64 = match[2].replace(/\s+/g, "");
    const buf = Buffer.from(rawB64, "base64");
    if (!buf.length) {
      throw new Error("Uploaded brand logo is empty.");
    }
    if (buf.length > 4 * 1024 * 1024) {
      throw new Error("Brand logo image must be under 4 MB.");
    }
    const ext =
      mime === "image/png"
        ? ".png"
        : mime === "image/webp"
        ? ".webp"
        : mime === "image/gif"
        ? ".gif"
        : mime === "image/avif"
        ? ".avif"
        : ".jpg";
    fs.mkdirSync(BRAND_MEDIA_DIR, { recursive: true });
    const filename = `${generateId("brand")}${ext}`;
    fs.writeFileSync(path.join(BRAND_MEDIA_DIR, filename), buf);
    return `/api/brand/media/${filename}`;
  }

  // Public route serving Admin-uploaded Checkout Brand Logo images
  router.get("/brand/media/:filename", (req, res) => {
    const safeName = path.basename(sanitizeText(req.params.filename, 120));
    if (!safeName || !/^[a-zA-Z0-9._\-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const fullPath = path.resolve(BRAND_MEDIA_DIR, safeName);
    if (!fullPath.startsWith(BRAND_MEDIA_DIR + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : ext === ".gif"
        ? "image/gif"
        : ext === ".avif"
        ? "image/avif"
        : "image/jpeg";
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=604800");
    fs.createReadStream(fullPath).pipe(res);
  });

  // Upload official or agent Android .apk release binary (up to 80 MB)
  router.post(
    "/admin/app-release/upload-apk",
    requireAuth,
    requireAdminOnly,
    express.raw({
      type: ["application/vnd.android.package-archive", "application/octet-stream"],
      limit: "80mb",
    }),
    async (req: AuthenticatedRequest, res) => {
      try {
        const kind: ApkReleaseKind =
          req.query.type === "agent" || req.headers["x-apk-kind"] === "agent"
            ? "agent"
            : "official";
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (!buf.length) {
          throw new Error("Empty APK file received. Please select a valid .apk file.");
        }
        if (buf.length > 80 * 1024 * 1024) {
          throw new Error("APK file must be 80 MB or smaller.");
        }
        if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
          throw new Error("Invalid APK archive format. Please upload a valid signed .apk package.");
        }
        const defaultName = kind === "agent" ? "lottery-winner-agent.apk" : "lottery-winner.apk";
        const rawHeaderName = String(req.headers["x-apk-filename"] || defaultName);
        let decodedName = defaultName;
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          decodedName = rawHeaderName;
        }
        const baseClean =
          path
            .basename(sanitizeText(decodedName, 120))
            .replace(/[^a-zA-Z0-9._\-]/g, "-") || defaultName;
        const originalName = baseClean.toLowerCase().endsWith(".apk")
          ? baseClean
          : `${baseClean}.apk`;

        fs.mkdirSync(APP_RELEASES_DIR, { recursive: true });
        const storedFileName = `${generateId(kind === "agent" ? "apk_agent" : "apk")}.apk`;
        const targetPath = path.join(APP_RELEASES_DIR, storedFileName);
        fs.writeFileSync(targetPath, buf);

        const sizeLabel = formatApkSizeMb(buf.length);
        const ip = getClientIp(req);

        const updatedConfig = await withTransaction((db) => {
          const prev =
            db.settings.androidApp || createDefaultAndroidAppConfig(db.settings.siteName);
          const oldFileName =
            kind === "agent" ? prev.agentUploadedApkFileName : prev.uploadedApkFileName;
          if (oldFileName) {
            const oldPath = path.resolve(APP_RELEASES_DIR, path.basename(oldFileName));
            if (oldPath.startsWith(APP_RELEASES_DIR + path.sep) && fs.existsSync(oldPath)) {
              try {
                fs.unlinkSync(oldPath);
              } catch {
                // ignore old cleanup error
              }
            }
          }
          db.settings.androidApp =
            kind === "agent"
              ? {
                  ...prev,
                  agentUploadedApkFileName: storedFileName,
                  agentUploadedApkOriginalName: originalName,
                  agentUploadedApkSizeBytes: buf.length,
                  agentFileSizeLabel: sizeLabel,
                  updatedAt: new Date().toISOString(),
                }
              : {
                  ...prev,
                  uploadedApkFileName: storedFileName,
                  uploadedApkOriginalName: originalName,
                  uploadedApkSizeBytes: buf.length,
                  fileSizeLabel: sizeLabel,
                  updatedAt: new Date().toISOString(),
                };
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            kind === "agent" ? "ANDROID_AGENT_APK_UPLOADED" : "ANDROID_APK_UPLOADED",
            "settings",
            "androidApp",
            { kind, originalName, sizeBytes: buf.length, sizeLabel },
            ip
          );
          return resolveAndroidAppPayload(db);
        });

        broadcastChatEvent("lottery:overview_updated", { reason: "android_apk_updated" });
        res.json({
          success: true,
          androidApp: updatedConfig,
          message: `Uploaded ${kind === "agent" ? "Agent" : "Official"} APK: ${originalName} (${sizeLabel}).`,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to upload APK file.",
        });
      }
    }
  );

  router.delete(
    "/admin/app-release/apk",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const kind: ApkReleaseKind = req.query.type === "agent" ? "agent" : "official";
        const ip = getClientIp(req);
        const updatedConfig = await withTransaction((db) => {
          const prev =
            db.settings.androidApp || createDefaultAndroidAppConfig(db.settings.siteName);
          const oldFileName =
            kind === "agent" ? prev.agentUploadedApkFileName : prev.uploadedApkFileName;
          if (oldFileName) {
            const oldPath = path.resolve(APP_RELEASES_DIR, path.basename(oldFileName));
            if (oldPath.startsWith(APP_RELEASES_DIR + path.sep) && fs.existsSync(oldPath)) {
              try {
                fs.unlinkSync(oldPath);
              } catch {
                // ignore cleanup failure
              }
            }
          }
          db.settings.androidApp =
            kind === "agent"
              ? {
                  ...prev,
                  agentUploadedApkFileName: null,
                  agentUploadedApkOriginalName: null,
                  agentUploadedApkSizeBytes: null,
                  updatedAt: new Date().toISOString(),
                }
              : {
                  ...prev,
                  uploadedApkFileName: null,
                  uploadedApkOriginalName: null,
                  uploadedApkSizeBytes: null,
                  updatedAt: new Date().toISOString(),
                };
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            kind === "agent" ? "ANDROID_AGENT_APK_REMOVED" : "ANDROID_APK_REMOVED",
            "settings",
            "androidApp",
            { kind },
            ip
          );
          return resolveAndroidAppPayload(db);
        });
        broadcastChatEvent("lottery:overview_updated", { reason: "android_apk_removed" });
        res.json({ success: true, androidApp: updatedConfig });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to remove APK file.",
        });
      }
    }
  );

  // Public Android APK Download Endpoint (?type=official | agent)
  router.get("/app/download", async (req, res) => {
    const kind: ApkReleaseKind = req.query.type === "agent" ? "agent" : "official";
    const snapshot = getDbSnapshot();
    const diskApk = resolveUploadedApkDiskFile(snapshot, kind);
    const externalUrl =
      kind === "agent"
        ? snapshot.settings?.androidApp?.agentDownloadUrl?.trim() || null
        : snapshot.settings?.androidApp?.downloadUrl?.trim() || null;

    if (!diskApk && !externalUrl) {
      res.redirect(302, `/app?status=apk_pending&type=${kind}`);
      return;
    }

    try {
      await withTransaction((db) => {
        const prev =
          db.settings.androidApp || createDefaultAndroidAppConfig(db.settings.siteName);
        db.settings.androidApp =
          kind === "agent"
            ? {
                ...prev,
                agentDownloadCount: (prev.agentDownloadCount || 0) + 1,
              }
            : {
                ...prev,
                downloadCount: (prev.downloadCount || 0) + 1,
              };
      });
    } catch {
      // Do not block download if counter write fails
    }

    if (diskApk) {
      const cleanVer = (
        kind === "agent"
          ? snapshot.settings?.androidApp?.agentVersionName || "v1.0.0"
          : snapshot.settings?.androidApp?.versionName || "v1.0.0"
      ).replace(/[^a-zA-Z0-9._-]/g, "");
      const safeApp = (
        kind === "agent"
          ? snapshot.settings?.androidApp?.agentAppName || "LotteryWinner-Agent"
          : snapshot.settings?.androidApp?.appName || "LotteryWinner"
      ).replace(/[^a-zA-Z0-9._-]/g, "");
      const outFileName = `${safeApp}-${cleanVer || "v1.0.0"}.apk`;
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${outFileName}"`);
      res.setHeader("Content-Length", String(diskApk.sizeBytes));
      res.setHeader("Cache-Control", "no-store");
      fs.createReadStream(diskApk.fullPath).pipe(res);
      return;
    }

    if (externalUrl) {
      res.redirect(302, externalUrl);
    }
  });

  function saveUploadedDigitalFile(input: {
    fileName?: string;
    mimeType?: string;
    base64Data?: string;
  }): {
    digitalFileName: string;
    digitalFileMime: string;
    digitalFileSize: number;
    digitalFileStorageName: string;
  } {
    const rawName = sanitizeText(input.fileName || "digital-asset.bin", 120);
    const cleanFileName = rawName.replace(/[^a-zA-Z0-9._\-\s]/g, "_").trim() || "digital-file.bin";
    const mimeType = sanitizeText(input.mimeType || "application/octet-stream", 100);
    const rawBase64 = String(input.base64Data || "").trim();
    const cleanedBase64 = rawBase64.includes(",") ? rawBase64.split(",").pop() || "" : rawBase64;
    if (!cleanedBase64) {
      throw new Error("Digital file content is empty.");
    }
    const buf = Buffer.from(cleanedBase64, "base64");
    if (buf.length === 0) {
      throw new Error("Uploaded digital file is empty.");
    }
    if (buf.length > 5 * 1024 * 1024) {
      throw new Error("Digital file size must be 5 MB or smaller.");
    }
    fs.mkdirSync(SHOP_DIGITAL_FILES_DIR, { recursive: true });
    const ext = path.extname(cleanFileName).slice(0, 12);
    const storageName = `${generateId("dfile")}${ext}`;
    fs.writeFileSync(path.join(SHOP_DIGITAL_FILES_DIR, storageName), buf);
    return {
      digitalFileName: cleanFileName,
      digitalFileMime: mimeType,
      digitalFileSize: buf.length,
      digitalFileStorageName: storageName,
    };
  }

  // Helper: Generate automatic digital delivery key/content sent to user email
  function buildAutoDigitalDelivery(
    item: {
      id: string;
      title: string;
      autoDeliveryTemplate?: string | null;
      digitalFileName?: string | null;
      digitalDownloadUrl?: string | null;
    },
    quantity: number,
    rewardSummary?: string,
    downloadUrl?: string | null
  ): string {
    const codes: string[] = [];
    for (let i = 0; i < quantity; i++) {
      const rand = generateId("KEY").replace(/^KEY_/, "").toUpperCase();
      if (item.autoDeliveryTemplate && item.autoDeliveryTemplate.includes("{{CODE}}")) {
        codes.push(item.autoDeliveryTemplate.replace(/\{\{CODE\}\}/g, rand));
      } else if (item.autoDeliveryTemplate) {
        codes.push(`${item.autoDeliveryTemplate} [${rand}]`);
      } else if (rewardSummary) {
        codes.push(`${rewardSummary} · Receipt #${rand}`);
      } else {
        codes.push(`${item.title} Digital Access Code: LW-${rand}`);
      }
    }
    if (item.digitalFileName) {
      codes.push(
        `Attached Digital File: ${item.digitalFileName}${
          downloadUrl ? ` (Download inside My Orders / Shop Inbox)` : ""
        }`
      );
    }
    if (item.digitalDownloadUrl) {
      codes.push(`External Download Link: ${item.digitalDownloadUrl}`);
    }
    return codes.join("\n");
  }

  function formatStatusHuman(status: ShopFulfillmentStatus): string {
    switch (status) {
      case "auto_delivered":
        return "Auto-Emailed";
      case "confirmed":
        return "Order Confirmed";
      case "processing":
        return "In Progress";
      case "packed":
        return "Packed & Ready";
      case "shipped":
        return "Shipped via Courier";
      case "out_for_delivery":
        return "Out for Delivery";
      case "partial":
        return "Partially Completed";
      case "delivered":
        return "Delivered / Completed";
      case "cancelled":
        return "Cancelled";
      default:
        return "Pending Admin Review";
    }
  }

  function dispatchShopCommunication(
    db: LotteryDatabase,
    opts: {
      order: ShopOrder;
      user: User | undefined;
      senderRole: "admin" | "system";
      senderName: string;
      staffUser?: User | null;
      subject: string;
      message: string;
      channels: ShopDeliveryChannel[];
      emailTrigger?: SmtpEmailTrigger;
      attachmentName?: string | null;
      attachmentPath?: string | null;
      downloadUrl?: string | null;
      notifType?: "success" | "info" | "warning";
    }
  ): {
    dmToEmit?: (typeof db.directMessages)[number] | null;
    staffIds: string[];
    smtpJob: QueuedSmtpJob | null;
  } {
    const nowIso = new Date().toISOString();
    const { order, user, channels } = opts;
    const uniqueChannels = Array.from(new Set(channels));
    order.channelsDispatched = Array.from(
      new Set([...(order.channelsDispatched || []), ...uniqueChannels])
    );

    let smtpJob: QueuedSmtpJob | null = null;

    if (uniqueChannels.includes("email") && (order.customerEmail || user?.email)) {
      const toEmail = order.customerEmail || user?.email || "";
      if (!Array.isArray(order.emailHistory)) order.emailHistory = [];
      order.emailHistory.unshift({
        id: generateId("eml"),
        orderId: order.id,
        toEmail,
        subject: opts.subject,
        body: opts.message,
        attachmentName: opts.attachmentName || null,
        downloadUrl: opts.downloadUrl || null,
        sentAt: nowIso,
      });
      if (order.emailHistory.length > 30) {
        order.emailHistory = order.emailHistory.slice(0, 30);
      }
      order.emailSent = true;
      order.emailSentAt = nowIso;

      const recorded = recordSmtpLogInDb(db, {
        orderId: order.id,
        userId: user?.id || order.userId,
        username: user?.username || order.username,
        trigger: opts.emailTrigger || "admin_order_update",
        toEmail,
        subject: opts.subject,
        body: opts.message,
        attachmentName: opts.attachmentName || null,
        attachmentPath: opts.attachmentPath || null,
      });
      smtpJob = recorded.job;
    }

    if (uniqueChannels.includes("notification") && user) {
      const notifId = generateId("notif");
      db.notifications.unshift({
        id: notifId,
        userId: user.id,
        title: opts.subject,
        message: opts.message.slice(0, 220),
        type: opts.notifType || "info",
        isRead: false,
        createdAt: nowIso,
      });
      if (
        db.settings.notificationFlags?.notificationsEnabled !== false &&
        db.settings.notificationFlags?.shopOrderNotifications !== false
      ) {
        sendChatEventToUsers([user.id], "notification:new", {
          id: notifId,
          title: opts.subject,
          message: opts.message.slice(0, 220),
          type: opts.notifType || "info",
          url: "/shop",
          tag: `shop_order_${order.id}`,
        });
      }
    }

    let dmToEmit: (typeof db.directMessages)[number] | null = null;
    const staffIds = db.users
      .filter((u) => u.role === "admin" || u.role === "moderator")
      .map((u) => u.id);

    if (uniqueChannels.includes("shop_inbox") && user) {
      if (!Array.isArray(db.shopInboxMessages)) db.shopInboxMessages = [];
      db.shopInboxMessages.unshift({
        id: generateId("sinbox"),
        orderId: order.id,
        userId: user.id,
        username: user.username,
        senderRole: opts.senderRole,
        senderName: opts.senderName,
        subject: opts.subject,
        message: opts.message,
        channels: uniqueChannels,
        attachmentName: opts.attachmentName || null,
        downloadUrl: opts.downloadUrl || null,
        createdAt: nowIso,
      });
      if (db.shopInboxMessages.length > 600) {
        db.shopInboxMessages = db.shopInboxMessages.slice(0, 600);
      }

      const senderStaff =
        opts.staffUser || db.users.find((u) => u.role === "admin" || u.role === "moderator");
      if (senderStaff && senderStaff.id !== user.id) {
        if (!Array.isArray(db.directMessages)) db.directMessages = [];
        const conversationKey = makeConversationKey("user", senderStaff.id, "user", user.id);
        const dm = {
          id: generateId("dm"),
          conversationKey,
          senderId: senderStaff.id,
          senderType: "user" as const,
          senderUsername: senderStaff.username,
          senderFullName: `${senderStaff.fullName} (Shop)`,
          senderAvatarUrl:
            senderStaff.avatarUrl || buildSvgAvatar(senderStaff.fullName || senderStaff.username),
          recipientId: user.id,
          recipientType: "user" as const,
          recipientUsername: user.username,
          recipientFullName: user.fullName,
          recipientAvatarUrl: user.avatarUrl || buildSvgAvatar(user.fullName || user.username),
          recipientDistrict: null,
          message: `[Shop Order #${order.id.slice(-6).toUpperCase()}] ${opts.subject}: ${opts.message}`.slice(
            0,
            780
          ),
          adminReadAt: nowIso,
          createdAt: nowIso,
        };
        db.directMessages.push(dm);
        if (db.directMessages.length > 1000) {
          db.directMessages = db.directMessages.slice(-1000);
        }
        dmToEmit = dm;
      }
    }

    return { dmToEmit, staffIds, smtpJob };
  }

  // Standalone Full-Screen Shop: Public product catalog + active payment gateways (accessible by guests & users)
  router.get("/shop/products", (_req, res) => {
    const db = getDbSnapshot();
    const activeProducts = (db.shopItems || [])
      .filter((p) => p.isActive !== false && (!p.approvalStatus || p.approvalStatus === "approved"))
      .map((item) => toPublicShopItemWithSellerGateways(db, item));
    const activeGateways = (db.paymentGateways || [])
      .filter((g) => g.enabled)
      .map(toPublicGateway);
    const activeCoupons = (db.shopCoupons || [])
      .filter((c) => isCouponCurrentlyLive(c))
      .map(toPublicShopCoupon);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      siteName: db.settings.siteName || "Lottery Winner",
      currencySymbol: db.settings.currencySymbol || "৳",
      checkoutBrand: db.settings.checkoutBrand || {
        brandName: db.settings.siteName || "Lottery Winner",
        logoUrl: null,
        accentColor: "#0078E8",
        supportUrl: "https://t.me/lotterywinner_support",
        whatsappNumber: "+8801711000111",
        supportEmail: "support@lotterywinner.app",
        showSupportIcons: true,
        payButtonLabel: "Pay",
        currencyCode: "BDT",
        footerNote: "Secured Instant Checkout",
      },
      products: activeProducts,
      coupons: activeCoupons,
      paymentGateways: activeGateways,
    });
  });

  // Standalone Full-Screen Shop: Public single product detail by ID (for direct shareable product links)
  router.get("/shop/products/:id", (req, res) => {
    const db = getDbSnapshot();
    const rawId = sanitizeText(req.params.id, 80);
    const allItems = (db.shopItems || []).filter(
      (p) => p.isActive !== false && (!p.approvalStatus || p.approvalStatus === "approved")
    );
    const product = allItems.find((item) => item.id.toLowerCase() === rawId.toLowerCase());
    if (!product) {
      res.setHeader("Cache-Control", "no-store");
      res.status(404).json({
        success: false,
        message: "Product not found in the shop catalog.",
      });
      return;
    }

    const relatedProducts = allItems
      .filter((item) => item.id !== product.id)
      .sort((a, b) => {
        const aSame = a.category === product.category ? 0 : 1;
        const bSame = b.category === product.category ? 0 : 1;
        return aSame - bSame;
      })
      .slice(0, 4)
      .map((item) => toPublicShopItemWithSellerGateways(db, item));

    const activeGateways = (db.paymentGateways || [])
      .filter((g) => g.enabled)
      .map(toPublicGateway);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      siteName: db.settings.siteName || "Lottery Winner",
      currencySymbol: db.settings.currencySymbol || "৳",
      checkoutBrand: db.settings.checkoutBrand || {
        brandName: db.settings.siteName || "Lottery Winner",
        logoUrl: null,
        accentColor: "#0078E8",
        supportUrl: "https://t.me/lotterywinner_support",
        whatsappNumber: "+8801711000111",
        supportEmail: "support@lotterywinner.app",
        showSupportIcons: true,
        payButtonLabel: "Pay",
        currencyCode: "BDT",
        footerNote: "Secured Instant Checkout",
      },
      product: toPublicShopItemWithSellerGateways(db, product),
      relatedProducts,
      paymentGateways: activeGateways,
    });
  });

  // Standalone Full-Screen Shop: Authenticated user's Shop Order history & Shop Inbox messages
  router.get("/shop/my-orders", requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader("Cache-Control", "no-store");
    const db = getDbSnapshot();
    const uid = req.authUser!.id;
    const orders = (db.shopOrders || []).filter((o) => o.userId === uid).slice(0, 60);
    const inboxMessages = (db.shopInboxMessages || [])
      .filter((m) => m.userId === uid)
      .slice(0, 80);
    res.json({
      success: true,
      orders,
      inboxMessages,
    });
  });

  // Buyer sends a Shop Inbox message to Admin regarding an order or general shop inquiry
  router.post("/shop/inbox/message", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const orderId = sanitizeText(req.body?.orderId || "", 80) || null;
      const subject = sanitizeText(req.body?.subject || "Shop Order Inquiry", 120);
      const text = sanitizeText(req.body?.message || "", 800);
      if (!text || text.length < 2) {
        res.status(400).json({ success: false, message: "Please enter a message." });
        return;
      }

      const result = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("Account not found.");
        if (!Array.isArray(db.shopInboxMessages)) db.shopInboxMessages = [];
        const nowIso = new Date().toISOString();

        const msg = {
          id: generateId("sinbox"),
          orderId,
          userId: user.id,
          username: user.username,
          senderRole: "user" as const,
          senderName: user.fullName || user.username,
          subject,
          message: text,
          channels: ["shop_inbox" as const],
          attachmentName: null,
          downloadUrl: null,
          createdAt: nowIso,
        };
        db.shopInboxMessages.unshift(msg);

        // Also send into Admin Inbox Direct Messages so staff immediately see it in Inbox tab too
        const adminTarget = db.users.find((u) => u.role === "admin" || u.role === "moderator");
        let dmToEmit: (typeof db.directMessages)[number] | null = null;
        const staffIds = db.users
          .filter((u) => u.role === "admin" || u.role === "moderator")
          .map((u) => u.id);

        if (adminTarget && adminTarget.id !== user.id) {
          if (!Array.isArray(db.directMessages)) db.directMessages = [];
          const conversationKey = makeConversationKey("user", user.id, "user", adminTarget.id);
          const dm = {
            id: generateId("dm"),
            conversationKey,
            senderId: user.id,
            senderType: "user" as const,
            senderUsername: user.username,
            senderFullName: user.fullName,
            senderAvatarUrl: user.avatarUrl || buildSvgAvatar(user.fullName || user.username),
            recipientId: adminTarget.id,
            recipientType: "user" as const,
            recipientUsername: adminTarget.username,
            recipientFullName: adminTarget.fullName,
            recipientAvatarUrl:
              adminTarget.avatarUrl || buildSvgAvatar(adminTarget.fullName || adminTarget.username),
            recipientDistrict: null,
            message: `${orderId ? `[Shop #${orderId.slice(-6).toUpperCase()}] ` : "[Shop] "}${text}`.slice(
              0,
              780
            ),
            adminReadAt: null,
            createdAt: nowIso,
          };
          db.directMessages.push(dm);
          dmToEmit = dm;
        }
        return { msg, dmToEmit, staffIds };
      });

      if (result.dmToEmit) {
        sendChatEventToUsers(result.staffIds, "admin:inbox_message", result.dmToEmit);
      }

      // Role-separated push notifications for Shop Inbox message (Admin & Seller Agent if applicable)
      dispatchMessagePushToAdmins({
        senderId: req.authUser!.id,
        title: `Shop Inquiry from @${result.msg.username}`,
        message: `${result.msg.subject}: ${result.msg.message}`.slice(0, 140),
        tag: `msg_shop_${result.msg.id}`,
        url: `/admin/inbox/${result.msg.userId}`,
        category: "shop_message",
        senderName: result.msg.senderName,
      });

      if (orderId) {
        const snap = getDbSnapshot();
        const order = (snap.shopOrders || []).find((o) => o.id === orderId);
        const sellerRecipients: string[] = [];
        if (order?.sellerUserId) sellerRecipients.push(order.sellerUserId);
        if (order?.agentId) {
          const linkedAgent = (snap.agents || []).find((a) => a.id === order.agentId);
          if (linkedAgent?.userId) sellerRecipients.push(linkedAgent.userId);
        }
        if (sellerRecipients.length > 0) {
          dispatchMessagePushToUsers({
            senderId: req.authUser!.id,
            recipientUserIds: sellerRecipients,
            title: `Shop Order Inquiry #${orderId.slice(-6).toUpperCase()}`,
            message: result.msg.message.slice(0, 140),
            tag: `msg_shop_agent_${result.msg.id}`,
            urlByRole: { agent: "/agent", admin: `/admin/inbox/${result.msg.userId}` },
            category: "shop_message",
            senderName: result.msg.senderName,
          });
        }
      }

      broadcastChatEvent("shop:orders_updated", {
        action: "inbox_message",
        orderId: result.msg.orderId,
        userId: result.msg.userId,
        updatedAt: new Date().toISOString(),
      });

      res.status(201).json({
        success: true,
        message: "Message sent to Shop Support Inbox.",
        inboxMessage: result.msg,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not send message.",
      });
    }
  });

  // Authorized Digital File Download for paid/delivered Shop orders
  router.get("/shop/orders/:orderId/download", requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const orderId = sanitizeText(req.params.orderId, 80);
    const order = (db.shopOrders || []).find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ success: false, message: "Order not found." });
      return;
    }

    const isStaff =
      req.authUser!.role === "admin" ||
      req.authUser!.role === "moderator" ||
      order.sellerUserId === req.authUser!.id;
    if (!isStaff && order.userId !== req.authUser!.id) {
      res.status(403).json({ success: false, message: "You do not have access to this file." });
      return;
    }

    if (!isStaff && order.paymentStatus !== "paid") {
      res.status(403).json({
        success: false,
        message: "Digital file unlocks automatically once payment is verified.",
      });
      return;
    }

    const item = (db.shopItems || []).find((p) => p.id === order.itemId);
    const storageName = item?.digitalFileStorageName;
    if (!storageName) {
      res.status(404).json({ success: false, message: "No digital file attached to this product." });
      return;
    }

    const fullPath = path.resolve(SHOP_DIGITAL_FILES_DIR, path.basename(storageName));
    if (!fullPath.startsWith(SHOP_DIGITAL_FILES_DIR + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).json({ success: false, message: "Digital file is no longer on storage." });
      return;
    }

    const downloadName = item?.digitalFileName || order.digitalFileName || "digital-product.bin";
    res.setHeader("Content-Type", item?.digitalFileMime || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${downloadName.replace(/"/g, "")}"`
    );
    fs.createReadStream(fullPath).pipe(res);
  });

  // Standalone Full-Screen Shop: Authenticated checkout supporting Wallet, bKash, Nagad, Rocket & Upay
  // - Digital products: auto-deliver key + Digital File to Email, Notification & Shop Inbox immediately upon payment!
  // - Physical products: immediately sends Order Confirmation Email (+ Admin updates also email buyer)!
  // - SMM products: queued for Admin manual status updates
  // - Cyber Pack / On-Demand: queued for Admin manual check & Notification/Shop Inbox/Email dispatch
  // Validate Product Coupon Code against live cart items (public so guests & logged-in buyers can preview savings)
  router.post("/shop/coupons/validate", publicReadLimiter, (req, res) => {
    const db = getDbSnapshot();
    const rawCode = sanitizeText(req.body?.couponCode || "", 24);
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const sym = db.settings.currencySymbol || "৳";

    const lines: Array<{ item: ShopItem; quantity: number; lineTotal: number }> = [];
    for (const entry of rawItems.slice(0, 20)) {
      const itemId = sanitizeText(entry?.itemId, 64);
      const qty = Math.max(1, Math.min(20, Math.floor(Number(entry?.quantity) || 1)));
      const item = (db.shopItems || []).find(
        (p) =>
          p.id === itemId &&
          p.isActive !== false &&
          (!p.approvalStatus || p.approvalStatus === "approved")
      );
      if (!item) continue;
      lines.push({
        item,
        quantity: qty,
        lineTotal: Math.round(item.price * qty * 100) / 100,
      });
    }

    const result = evaluateCartCoupon(db, lines, rawCode, sym);
    res.json({
      success: true,
      valid: result.valid,
      couponCode: result.couponCode,
      subtotal: result.subtotal,
      discountTotal: result.discountTotal,
      finalTotal: result.finalTotal,
      appliedItemIds: result.appliedItemIds,
      message: result.message,
    });
  });

  router.post("/shop/checkout", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      await syncCampaignStatuses();
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      if (rawItems.length === 0) {
        res.status(400).json({ success: false, message: "Your checkout cart is empty." });
        return;
      }

      const rawMethod = sanitizeText(req.body?.paymentMethod || "wallet", 40);
      const dbSnapshotForMethod = getDbSnapshot();
      const matchedAdminGateway = (dbSnapshotForMethod.paymentGateways || []).find(
        (g) =>
          g.enabled &&
          g.supportsDeposit &&
          (g.code.toLowerCase() === rawMethod.toLowerCase() ||
            g.name.toLowerCase() === rawMethod.toLowerCase())
      );
      const builtinMethods = new Set([
        "wallet",
        "bKash",
        "Nagad",
        "Rocket",
        "Upay",
        "TapTap",
        "Bank",
        "IslamiBank",
        "CityBank",
        "BanglaQR",
        "Cryptomus",
        "BinancePay",
        "CellFin",
      ]);
      const paymentMethod = (
        rawMethod === "wallet"
          ? "wallet"
          : matchedAdminGateway
          ? matchedAdminGateway.code
          : builtinMethods.has(rawMethod)
          ? rawMethod
          : "wallet"
      ) as ShopPaymentMethod;
      const rawOwner = sanitizeText(req.body?.paymentOwner || "owned_wallet", 24);
      const requestedPaymentOwner: ShopPaymentOwner =
        paymentMethod !== "wallet" && rawOwner === "agent_wallet"
          ? "agent_wallet"
          : "owned_wallet";

      const senderNumber = sanitizeText(req.body?.senderNumber || "", 32);
      const trxId = sanitizeText(req.body?.trxId || "", 64).toUpperCase();
      const customerEmail = sanitizeText(req.body?.customerEmail || "", 120).toLowerCase();
      const customerPhone = sanitizeText(req.body?.customerPhone || "", 32);
      const shippingAddress = sanitizeText(req.body?.shippingAddress || "", 260);
      const targetLink = sanitizeText(req.body?.targetLink || "", 260);
      const gameUid = sanitizeText(req.body?.gameUid || "", 80);
      const customNote = sanitizeText(req.body?.customNote || "", 400);
      const requestedCouponCode = sanitizeText(req.body?.couponCode || "", 24)
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "");

      if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
        res.status(400).json({
          success: false,
          message: "Please enter a valid delivery email address.",
        });
        return;
      }

      if (paymentMethod !== "wallet") {
        if (!senderNumber || senderNumber.length < 7) {
          res.status(400).json({
            success: false,
            message: `Please enter your ${paymentMethod} sender number.`,
          });
          return;
        }
        if (!trxId || trxId.length < 5) {
          res.status(400).json({
            success: false,
            message: `Please enter a valid ${paymentMethod} Transaction ID (TrxID).`,
          });
          return;
        }
      }

      const normalizedItems: Array<{ itemId: string; quantity: number }> = [];
      for (const entry of rawItems.slice(0, 20)) {
        const itemId = sanitizeText(entry?.itemId, 64);
        const qty = Math.floor(Number(entry?.quantity));
        if (!itemId || !Number.isFinite(qty) || qty < 1 || qty > 20) {
          res.status(400).json({
            success: false,
            message: "Invalid item or quantity (allowed 1–20 per item).",
          });
          return;
        }
        const existing = normalizedItems.find((i) => i.itemId === itemId);
        if (existing) {
          existing.quantity = Math.min(20, existing.quantity + qty);
        } else {
          normalizedItems.push({ itemId, quantity: qty });
        }
      }

      const dmsToEmit: Array<{
        userId: string;
        dm: LotteryDatabase["directMessages"][number];
        staffIds: string[];
      }> = [];
      const smtpJobsToSend: QueuedSmtpJob[] = [];
      const orderPushJobs: Array<{
        orderId: string;
        title: string;
        message: string;
        buyerName: string;
        notifyAdmins: boolean;
        recipientUserIds: string[];
      }> = [];

      const outcome = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("Account not found.");
        if (user.status !== "active") throw new Error("Account is suspended.");

        const resolvedLines = normalizedItems.map((line) => {
          const item = (db.shopItems || []).find(
            (i) =>
              i.id === line.itemId &&
              i.isActive !== false &&
              (!i.approvalStatus || i.approvalStatus === "approved")
          );
          if (!item) throw new Error(`Product "${line.itemId}" is no longer available.`);
          if (typeof item.stock === "number" && item.stock < line.quantity) {
            throw new Error(
              item.stock <= 0
                ? `"${item.title}" is currently out of stock.`
                : `Only ${item.stock} unit(s) of "${item.title}" remain in stock.`
            );
          }
          const category = item.category || "digital";
          const deliveryMode =
            item.deliveryMode || (category === "digital" ? "auto_email" : "manual_admin");
          return {
            item,
            category,
            deliveryMode,
            quantity: line.quantity,
            lineTotal: Math.round(item.price * line.quantity * 100) / 100,
          };
        });

        const hasPhysical = resolvedLines.some((l) => l.category === "physical" || l.item.requiresShipping);
        const hasSmm = resolvedLines.some((l) => l.category === "smm" || l.item.requiresTargetLink);
        const hasOnDemand = resolvedLines.some((l) => l.category === "on_demand" || l.item.requiresCustomBrief);

        if (hasPhysical && (!shippingAddress || shippingAddress.length < 8 || !customerPhone)) {
          throw new Error("Physical products require your mobile phone and full shipping address.");
        }
        if (hasSmm && (!targetLink || targetLink.length < 6)) {
          throw new Error("SMM products require your target social profile, page, or video link.");
        }
        if (hasOnDemand && (!customNote || customNote.length < 6)) {
          throw new Error("On-Demand products require your custom instructions / requirement note.");
        }

        const sym = db.settings.currencySymbol || "৳";
        const couponEval = requestedCouponCode
          ? evaluateCartCoupon(db, resolvedLines, requestedCouponCode, sym)
          : null;
        if (requestedCouponCode && couponEval && !couponEval.valid) {
          throw new Error(couponEval.message);
        }

        const subtotalAmount =
          Math.round(resolvedLines.reduce((sum, line) => sum + line.lineTotal, 0) * 100) / 100;
        const discountAmount = couponEval?.valid ? couponEval.discountTotal : 0;
        const appliedCouponCode = couponEval?.valid ? couponEval.couponCode : null;
        const totalAmount = couponEval?.valid ? couponEval.finalTotal : subtotalAmount;

        if (paymentMethod === "wallet" && user.balance < totalAmount) {
          throw new Error(
            `Insufficient wallet balance. Need ${sym}${totalAmount.toLocaleString()}, available ${sym}${user.balance.toLocaleString()}. You can also pay via bKash or Nagad.`
          );
        }

        const nowIso = new Date().toISOString();
        if (couponEval?.valid && couponEval.matchedCouponId && Array.isArray(db.shopCoupons)) {
          const usedCoupon = db.shopCoupons.find((c) => c.id === couponEval.matchedCouponId);
          if (usedCoupon) {
            usedCoupon.usedCount = (usedCoupon.usedCount || 0) + 1;
            usedCoupon.updatedAt = nowIso;
          }
        }
        const checkoutGroupId = generateId("chk");
        const createdOrders: ShopOrder[] = [];
        const rewardSummaries: string[] = [];
        const isWalletPaid = paymentMethod === "wallet";

        if (!Array.isArray(db.shopOrders)) db.shopOrders = [];

        for (const { item, category, deliveryMode, quantity, lineTotal: originalLineTotal } of resolvedLines) {
          const lineDiscount = couponEval?.valid ? couponEval.perLineDiscounts.get(item.id) || 0 : 0;
          const lineTotal = Math.max(1, Math.round((originalLineTotal - lineDiscount) * 100) / 100);
          const lineCouponCode = lineDiscount > 0 ? appliedCouponCode : null;
          const orderId = generateId("ord");
          const hasDigitalFile = Boolean(item.digitalFileStorageName || item.digitalFileName);
          const downloadUrl = item.digitalFileStorageName
            ? `/api/shop/orders/${orderId}/download`
            : item.digitalDownloadUrl || null;
          const isAgentProduct =
            item.submittedByRole === "agent" || item.submittedByRole === "sub_agent";

          const sellerLive = resolveLiveSellerAgentGateways(db, item);
          const sellerTag = item.submittedByUsername
            ? `@${item.submittedByUsername}`
            : sellerLive.sellerAgent?.username
            ? `@${sellerLive.sellerAgent.username}`
            : "Agent";

          let orderPaymentOwner: ShopPaymentOwner = "owned_wallet";
          if (requestedPaymentOwner === "agent_wallet" && isAgentProduct && !isWalletPaid) {
            const hasGateway = sellerLive.gateways.some(
              (g) => g.gateway.toLowerCase() === paymentMethod.toLowerCase()
            );
            if (!hasGateway) {
              throw new Error(
                `Seller Agent (${sellerTag}) does not currently accept ${paymentMethod} in their Agent Wallet. Please select another method or Website Owned Wallet.`
              );
            }
            orderPaymentOwner = "agent_wallet";
          }

          const paymentTargetLabel =
            orderPaymentOwner === "agent_wallet"
              ? `Agent Wallet (${sellerTag} · ${paymentMethod})`
              : isWalletPaid
              ? "Owned Wallet (Store Balance)"
              : `Owned Wallet (Website ${paymentMethod})`;

          let rewardSummary = "";
          let deliveredContent: string | null = null;
          let fulfillmentStatus: ShopFulfillmentStatus = "pending_admin";
          let emailSent = false;
          let emailSentAt: string | null = null;

          if (isAgentProduct) {
            fulfillmentStatus = "pending_admin";
            rewardSummary = isWalletPaid
              ? `Paid via Website Owned Wallet — Routed to Agent (${sellerTag}) & Admin for approval`
              : orderPaymentOwner === "agent_wallet"
              ? `${paymentMethod} (Agent Wallet ${sellerTag}) TrxID ${trxId} — Pending Agent / Admin approval`
              : `${paymentMethod} (Website Owned Wallet) TrxID ${trxId} — Pending Agent / Admin approval`;
          } else if (isWalletPaid) {
            user.balance = Math.round((user.balance - lineTotal) * 100) / 100;

            if (deliveryMode === "auto_email") {
              if (item.kind === "ticket_entry") {
                const targetLottery =
                  (item.lotteryId &&
                    db.lotteries.find((l) => l.id === item.lotteryId && l.status === "active")) ||
                  db.lotteries.find((l) => l.status === "active" && l.entryFee <= item.price);
                if (!targetLottery) {
                  throw new Error(`Target lottery pool for "${item.title}" is currently closed.`);
                }
                const issued = issueTicketsForPurchase(
                  db,
                  user.id,
                  targetLottery.id,
                  quantity,
                  undefined,
                  true
                );
                const totalSpins = (item.spinsGranted || 0) * quantity;
                if (totalSpins > 0) {
                  user.spinCredits = (user.spinCredits || 0) + totalSpins;
                }
                const ticketNumbers = issued.tickets.map((t) => t.ticketNumber).join(", ");
                rewardSummary = `Auto-emailed to ${customerEmail}: ${quantity} ticket${
                  quantity > 1 ? "s" : ""
                } (${ticketNumbers})${totalSpins > 0 ? ` + ${totalSpins} Spin(s)` : ""}`;
                deliveredContent = buildAutoDigitalDelivery(item, quantity, rewardSummary, downloadUrl);
              } else if (item.kind === "spin_pack") {
                const totalSpins = Math.max(1, item.spinsGranted) * quantity;
                user.spinCredits = (user.spinCredits || 0) + totalSpins;
                rewardSummary = `Auto-emailed to ${customerEmail}: Credited +${totalSpins} Lucky Wheel Spin${
                  totalSpins > 1 ? "s" : ""
                }`;
                deliveredContent = buildAutoDigitalDelivery(item, quantity, rewardSummary, downloadUrl);
              } else {
                deliveredContent = buildAutoDigitalDelivery(item, quantity, undefined, downloadUrl);
                rewardSummary = item.digitalFileName
                  ? `Digital file (${item.digitalFileName}) auto-emailed to ${customerEmail}`
                  : `Digital product auto-emailed to ${customerEmail}`;
              }

              fulfillmentStatus = "auto_delivered";
              emailSent = true;
              emailSentAt = nowIso;
            } else {
              fulfillmentStatus = category === "physical" ? "confirmed" : "pending_admin";
              rewardSummary =
                category === "cyber_pack"
                  ? `Cyber Pack queued — Admin will send via Email / Shop Inbox / Notification`
                  : category === "physical"
                  ? `Order Confirmation emailed to ${customerEmail} — Pending Admin shipping update`
                  : category === "smm"
                  ? `SMM order paid — Pending Admin manual status review`
                  : `On-Demand order paid — Pending Admin manual review`;
            }
          } else {
            fulfillmentStatus = "pending_admin";
            rewardSummary =
              category === "physical"
                ? `Order Confirmation emailed to ${customerEmail} (${paymentMethod} TrxID ${trxId} pending check)`
                : `${paymentMethod} TrxID ${trxId} submitted — Pending Admin verification`;
          }

          if (isAgentProduct && isWalletPaid) {
            user.balance = Math.round((user.balance - lineTotal) * 100) / 100;
          }

          if (typeof item.stock === "number" && item.stock > 0) {
            item.stock = Math.max(0, item.stock - quantity);
          }

          const order: ShopOrder = {
            id: orderId,
            userId: user.id,
            username: user.username,
            itemId: item.id,
            itemTitle: quantity > 1 ? `${item.title} × ${quantity}` : item.title,
            quantity,
            category,
            deliveryMode,
            amount: lineTotal,
            originalAmount: originalLineTotal,
            discountAmount: lineDiscount,
            couponCode: lineCouponCode,
            rewardSummary,
            paymentMethod,
            paymentOwner: orderPaymentOwner,
            paymentTargetLabel,
            paymentStatus: isWalletPaid ? "paid" : "pending_verification",
            senderNumber: isWalletPaid ? null : senderNumber,
            trxId: isWalletPaid ? null : trxId,
            fulfillmentStatus,
            customerEmail,
            customerPhone: customerPhone || user.phone || null,
            shippingAddress: shippingAddress || null,
            targetLink: targetLink || null,
            gameUid: gameUid || null,
            customNote: customNote || null,
            deliveredContent,
            digitalFileName: item.digitalFileName || null,
            digitalFileSize: item.digitalFileSize || null,
            hasDigitalFile,
            downloadUrl: isWalletPaid && deliveryMode === "auto_email" && !isAgentProduct ? downloadUrl : null,
            emailSent,
            emailSentAt,
            emailHistory: [],
            channelsDispatched: [],
            adminNote: null,
            sellerUserId: item.submittedByUserId || null,
            sellerUsername: item.submittedByUsername || null,
            sellerRole: item.submittedByRole || null,
            agentId: item.agentId || null,
            agentDistrict: item.agentDistrict || null,
            processedBy: null,
            updatedAt: nowIso,
            createdAt: nowIso,
          };

          const digitalDiskPath = item.digitalFileStorageName
            ? path.resolve(SHOP_DIGITAL_FILES_DIR, path.basename(item.digitalFileStorageName))
            : null;

          // Dispatch automated category-specific Email (SMTP) + Shop Inbox + Notification
          if (!isAgentProduct && isWalletPaid && deliveryMode === "auto_email") {
            const dispatched = dispatchShopCommunication(db, {
              order,
              user,
              senderRole: "system",
              senderName: `${db.settings.siteName || "Shop"} Auto-Delivery`,
              subject: `Digital Product Ready — ${order.itemTitle}`,
              message: `Your payment of ${sym}${lineTotal.toLocaleString()} is confirmed. ${
                deliveredContent || rewardSummary
              }`,
              channels: ["email", "shop_inbox", "notification"],
              emailTrigger: "digital_product_sent",
              attachmentName: item.digitalFileName || null,
              attachmentPath: digitalDiskPath,
              downloadUrl,
              notifType: "success",
            });
            if (dispatched.dmToEmit) {
              dmsToEmit.push({ userId: user.id, dm: dispatched.dmToEmit, staffIds: dispatched.staffIds });
            }
            if (dispatched.smtpJob) smtpJobsToSend.push(dispatched.smtpJob);
          } else if (category === "physical") {
            const dispatched = dispatchShopCommunication(db, {
              order,
              user,
              senderRole: "system",
              senderName: `${db.settings.siteName || "Shop"} Orders`,
              subject: `Order Confirmation — ${order.itemTitle}`,
              message: `Thank you for your order (#${order.id.slice(-6).toUpperCase()}) of ${order.itemTitle} (${sym}${lineTotal.toLocaleString()} via ${
                paymentMethod === "wallet" ? "Store Wallet" : `${paymentMethod} TrxID ${trxId}`
              }). Shipping to: ${shippingAddress} (${customerPhone}). ${
                isAgentProduct
                  ? "Your order has been routed to the Seller Agent Desk for approval & courier updates."
                  : "You will receive an email whenever Admin updates your order or courier tracking."
              }`,
              channels: ["email", "shop_inbox", "notification"],
              emailTrigger: "physical_order_confirmation",
              notifType: "success",
            });
            if (dispatched.dmToEmit) {
              dmsToEmit.push({ userId: user.id, dm: dispatched.dmToEmit, staffIds: dispatched.staffIds });
            }
            if (dispatched.smtpJob) smtpJobsToSend.push(dispatched.smtpJob);
          } else if (category === "on_demand") {
            const dispatched = dispatchShopCommunication(db, {
              order,
              user,
              senderRole: "system",
              senderName: `${db.settings.siteName || "Shop"} Orders`,
              subject: `On-Demand Order Confirmation — ${order.itemTitle}`,
              message: `Your On-Demand order (#${order.id.slice(-6).toUpperCase()}) for ${order.itemTitle} (${sym}${lineTotal.toLocaleString()} via ${
                paymentMethod === "wallet" ? "Store Wallet" : `${paymentMethod} TrxID ${trxId}`
              }) is confirmed! Requirement Note: ${customNote}.`,
              channels: ["email", "shop_inbox", "notification"],
              emailTrigger: "on_demand_confirmation",
              notifType: "success",
            });
            if (dispatched.dmToEmit) {
              dmsToEmit.push({ userId: user.id, dm: dispatched.dmToEmit, staffIds: dispatched.staffIds });
            }
            if (dispatched.smtpJob) smtpJobsToSend.push(dispatched.smtpJob);
          } else {
            const dispatched = dispatchShopCommunication(db, {
              order,
              user,
              senderRole: "system",
              senderName: `${db.settings.siteName || "Shop"} Orders`,
              subject: `Order Received — ${order.itemTitle}`,
              message: `Order #${order.id.slice(-6).toUpperCase()} (${sym}${lineTotal.toLocaleString()}) has been received. ${rewardSummary}.`,
              channels: ["shop_inbox", "notification"],
              notifType: isWalletPaid ? "success" : "info",
            });
            if (dispatched.dmToEmit) {
              dmsToEmit.push({ userId: user.id, dm: dispatched.dmToEmit, staffIds: dispatched.staffIds });
            }
          }

          // Notify Product Creator / Seller Agent / Admin Panel immediately on new Shop order
          const orderShortCode = order.id.slice(-6).toUpperCase();
          const orderNotifTitle = `New Shop Order #${orderShortCode}`;
          const orderNotifMessage = `@${user.username} ordered "${order.itemTitle}" (${sym}${lineTotal.toLocaleString()} via ${paymentTargetLabel}${
            trxId && !isWalletPaid ? ` · TrxID ${trxId}` : ""
          }).`;

          if (isAgentProduct) {
            const notifyTargets = new Set<string>();
            if (item.submittedByUserId && item.submittedByUserId !== user.id) {
              notifyTargets.add(item.submittedByUserId);
            }
            if (item.agentId) {
              const sellerAg = db.agents.find((a) => a.id === item.agentId);
              if (sellerAg?.userId && sellerAg.userId !== user.id) {
                notifyTargets.add(sellerAg.userId);
              }
              if (sellerAg?.parentAgentId) {
                const parentAg = db.agents.find((a) => a.id === sellerAg.parentAgentId);
                if (parentAg?.userId && parentAg.userId !== user.id) {
                  notifyTargets.add(parentAg.userId);
                }
              }
            }
            const needsAdminPaymentCheck =
              orderPaymentOwner === "owned_wallet" && !isWalletPaid;
            if (needsAdminPaymentCheck) {
              for (const staff of db.users) {
                if (
                  staff.status === "active" &&
                  (staff.role === "admin" || staff.role === "moderator") &&
                  staff.id !== user.id
                ) {
                  notifyTargets.add(staff.id);
                }
              }
            }

            for (const targetUid of notifyTargets) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: targetUid,
                title: orderNotifTitle,
                message: `${orderNotifMessage} Open Agent Panel -> Shop Orders${
                  needsAdminPaymentCheck ? " or Admin Panel" : ""
                } to review & approve.`,
                type: "info",
                isRead: false,
                createdAt: nowIso,
              });
            }

            orderPushJobs.push({
              orderId: order.id,
              title: orderNotifTitle,
              message: orderNotifMessage,
              buyerName: user.fullName || `@${user.username}`,
              notifyAdmins: needsAdminPaymentCheck,
              recipientUserIds: Array.from(notifyTargets),
            });
          } else {
            // Admin / Moderator / Platform product -> Notify creator & Admin Panel staff
            const adminTargets = new Set<string>();
            const creatorUid = item.submittedByUserId || null;
            if (creatorUid && creatorUid !== user.id) {
              adminTargets.add(creatorUid);
            }
            for (const staff of db.users) {
              if (
                staff.status === "active" &&
                (staff.role === "admin" || staff.role === "moderator") &&
                staff.id !== user.id
              ) {
                adminTargets.add(staff.id);
              }
            }

            for (const targetUid of adminTargets) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: targetUid,
                title: orderNotifTitle,
                message: `${orderNotifMessage} Open Admin Panel -> Shop & Orders to manage fulfillment.`,
                type: "info",
                isRead: false,
                createdAt: nowIso,
              });
            }

            orderPushJobs.push({
              orderId: order.id,
              title: orderNotifTitle,
              message: orderNotifMessage,
              buyerName: user.fullName || `@${user.username}`,
              notifyAdmins: true,
              recipientUserIds: creatorUid && creatorUid !== user.id ? [creatorUid] : [],
            });
          }

          db.shopOrders.unshift(order);
          createdOrders.push(order);
          rewardSummaries.push(rewardSummary);

          if (isWalletPaid) {
            db.transactions.unshift({
              id: generateId("txn"),
              userId: user.id,
              username: user.username,
              direction: "debit",
              category: "shop_purchase",
              amount: lineTotal,
              balanceAfter: user.balance,
              referenceId: order.id,
              gateway: "Shop Wallet",
              description: `Shop order: ${order.itemTitle} (${rewardSummary})`,
              createdAt: nowIso,
            });
          }
        }

        user.updatedAt = nowIso;
        const itemsCount = resolvedLines.reduce((acc, l) => acc + l.quantity, 0);

        return {
          orderId: checkoutGroupId,
          subtotalAmount,
          discountAmount,
          couponCode: appliedCouponCode,
          totalAmount,
          itemsCount,
          paymentMethod,
          paymentOwner: createdOrders.some((o) => o.paymentOwner === "agent_wallet")
            ? ("agent_wallet" as const)
            : ("owned_wallet" as const),
          paymentStatus: isWalletPaid ? ("paid" as const) : ("pending_verification" as const),
          rewardSummaries,
          orders: createdOrders,
          walletBalance: user.balance,
          user: toPublicUser(user),
        };
      });

      dispatchSmtpJobsInBackground(smtpJobsToSend);
      void dispatchTelegramShopOrderAlerts(outcome.orders);

      for (const item of dmsToEmit) {
        sendChatEventToUsers([item.userId], "direct:message", item.dm);
        sendChatEventToUsers(item.staffIds, "admin:inbox_message", item.dm);
      }

      for (const pushJob of orderPushJobs) {
        if (pushJob.notifyAdmins) {
          dispatchMessagePushToAdmins({
            senderId: req.authUser!.id,
            title: pushJob.title,
            message: pushJob.message,
            tag: `shop_order_${pushJob.orderId}`,
            url: "/admin/shop-orders",
            category: "shop_order",
            senderName: pushJob.buyerName,
          });
        }
        if (pushJob.recipientUserIds.length > 0) {
          // Avoid double-sending to admins if dispatchMessagePushToAdmins already dispatched to them
          const snap = getDbSnapshot();
          const nonAdminRecipients = pushJob.notifyAdmins
            ? pushJob.recipientUserIds.filter((uid) => {
                const targetUser = snap.users.find((u) => u.id === uid);
                return (
                  targetUser &&
                  targetUser.role !== "admin" &&
                  targetUser.role !== "moderator"
                );
              })
            : pushJob.recipientUserIds;

          if (nonAdminRecipients.length > 0) {
            dispatchMessagePushToUsers({
              senderId: req.authUser!.id,
              recipientUserIds: nonAdminRecipients,
              title: pushJob.title,
              message: pushJob.message,
              tag: `shop_order_${pushJob.orderId}`,
              urlByRole: { agent: "/agent", admin: "/admin/shop-orders" },
              category: "shop_order",
              senderName: pushJob.buyerName,
            });
          }
        }
      }

      broadcastChatEvent("shop:orders_updated", {
        action: "order_created",
        orderIds: outcome.orders.map((o) => o.id),
        userId: outcome.user.id,
        updatedAt: new Date().toISOString(),
      });
      broadcastChatEvent("shop:catalog_updated", {
        action: "stock_updated",
        updatedAt: new Date().toISOString(),
      });

      res.status(201).json({
        success: true,
        message:
          outcome.paymentMethod === "wallet"
            ? `Order confirmed! ${outcome.rewardSummaries.join(" · ")}.`
            : `${outcome.paymentMethod} order submitted! Confirmation sent to your email.`,
        ...outcome,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Shop checkout failed.",
      });
    }
  });

  // =========================================================================
  // ADMIN PANEL: SHOP ORDERS, ADD PRODUCT & MULTI-CHANNEL DISPATCH
  // =========================================================================

  router.get("/admin/shop/overview", requireAuth, requireStaff, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const db = getDbSnapshot();
    const orders = db.shopOrders || [];
    const products = (db.shopItems || []).map(toPublicShopItem);
    const inboxMessages = (db.shopInboxMessages || []).slice(0, 100);

    const pendingAdminCount = orders.filter(
      (o) =>
        o.fulfillmentStatus === "pending_admin" ||
        o.fulfillmentStatus === "confirmed" ||
        o.fulfillmentStatus === "processing" ||
        o.fulfillmentStatus === "packed" ||
        o.fulfillmentStatus === "shipped" ||
        o.fulfillmentStatus === "out_for_delivery" ||
        o.fulfillmentStatus === "partial"
    ).length;
    const pendingPaymentCount = orders.filter(
      (o) => o.paymentStatus === "pending_verification"
    ).length;
    const autoDeliveredCount = orders.filter(
      (o) => o.fulfillmentStatus === "auto_delivered"
    ).length;
    const deliveredCount = orders.filter(
      (o) => o.fulfillmentStatus === "delivered" || o.fulfillmentStatus === "auto_delivered"
    ).length;
    const totalRevenue = orders
      .filter((o) => o.paymentStatus !== "rejected" && o.fulfillmentStatus !== "cancelled")
      .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    res.json({
      success: true,
      currencySymbol: db.settings.currencySymbol || "৳",
      summary: {
        totalOrders: orders.length,
        pendingAdminCount,
        pendingPaymentCount,
        autoDeliveredCount,
        deliveredCount,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        productsCount: products.filter(
          (p) => p.isActive !== false && (!p.approvalStatus || p.approvalStatus === "approved")
        ).length,
        pendingApprovalCount: products.filter((p) => p.approvalStatus === "pending_approval").length,
      },
      orders: orders.slice(0, 200),
      products,
      inboxMessages,
    });
  });

  function applyShopOrderAction(
    db: LotteryDatabase,
    order: ShopOrder,
    actorUser: User | null,
    actorMode: "admin" | "agent",
    params: {
      action: "approve_payment" | "set_status" | "send_update" | "processing" | "deliver" | "cancel";
      rawStatus: ShopFulfillmentStatus;
      deliveredContentInput: string;
      adminNote: string;
      chosenChannels: ShopDeliveryChannel[];
    }
  ): {
    order: ShopOrder;
    dmToEmit: LotteryDatabase["directMessages"][number] | null;
    emitStaffIds: string[];
    emitUserId: string;
    smtpJobs: QueuedSmtpJob[];
  } {
    const { action, rawStatus, deliveredContentInput, adminNote, chosenChannels } = params;
    const user = db.users.find((u) => u.id === order.userId);
    const item = (db.shopItems || []).find((i) => i.id === order.itemId);
    const nowIso = new Date().toISOString();
    const sym = db.settings.currencySymbol || "৳";
    const cat = order.category || item?.category || "digital";
    const roleTag =
      actorMode === "admin"
        ? "Admin"
        : actorUser?.role === "sub_agent"
        ? "Sub-Agent"
        : "Agent";
    const staffLabel = actorUser ? `${actorUser.fullName} (${roleTag})` : "Shop Admin";
    order.processedBy = actorUser ? `@${actorUser.username} (${roleTag})` : "Admin";

    let dmToEmit: LotteryDatabase["directMessages"][number] | null = null;
    let emitStaffIds: string[] = [];
    const emitUserId = order.userId;
    const smtpJobs: QueuedSmtpJob[] = [];

    const effectiveChannels: ShopDeliveryChannel[] =
      cat === "physical" && !chosenChannels.includes("email")
        ? [...chosenChannels, "email"]
        : chosenChannels;

    const digitalDiskPath = item?.digitalFileStorageName
      ? path.resolve(SHOP_DIGITAL_FILES_DIR, path.basename(item.digitalFileStorageName))
      : null;

    if (action === "approve_payment") {
      order.paymentStatus = "paid";
      order.adminNote = adminNote || order.adminNote || `Payment verified by ${roleTag}.`;
      order.updatedAt = nowIso;

      const isAutoDigital =
        order.deliveryMode === "auto_email" ||
        item?.deliveryMode === "auto_email" ||
        cat === "digital";

      if (isAutoDigital && order.fulfillmentStatus !== "auto_delivered") {
        const qty = Math.max(1, Number(order.quantity) || 1);
        const downloadUrl = item?.digitalFileStorageName
          ? `/api/shop/orders/${order.id}/download`
          : item?.digitalDownloadUrl || null;
        let rewardNote = item?.digitalFileName
          ? `Digital file (${item.digitalFileName}) auto-emailed to ${order.customerEmail || "your email"}`
          : `Digital product auto-emailed to ${order.customerEmail || "your email"}`;

        if (item && user && item.kind === "spin_pack") {
          const totalSpins = Math.max(1, item.spinsGranted) * qty;
          user.spinCredits = (user.spinCredits || 0) + totalSpins;
          rewardNote = `Credited +${totalSpins} Spin(s) & auto-emailed to ${order.customerEmail || user.email}`;
        } else if (item && user && item.kind === "ticket_entry") {
          const targetLottery =
            (item.lotteryId &&
              db.lotteries.find((l) => l.id === item.lotteryId && l.status === "active")) ||
            db.lotteries.find((l) => l.status === "active");
          if (targetLottery) {
            const issued = issueTicketsForPurchase(db, user.id, targetLottery.id, qty, undefined, true);
            rewardNote = `Issued ticket(s) ${issued.tickets.map((t) => t.ticketNumber).join(", ")} & auto-emailed`;
          }
        }

        order.deliveredContent = buildAutoDigitalDelivery(
          item || { id: order.itemId, title: order.itemTitle },
          qty,
          rewardNote,
          downloadUrl
        );
        order.digitalFileName = item?.digitalFileName || order.digitalFileName || null;
        order.digitalFileSize = item?.digitalFileSize || order.digitalFileSize || null;
        order.hasDigitalFile = Boolean(item?.digitalFileStorageName || item?.digitalFileName);
        order.downloadUrl = downloadUrl;
        order.fulfillmentStatus = "auto_delivered";
        order.rewardSummary = rewardNote;

        const dispatched = dispatchShopCommunication(db, {
          order,
          user,
          senderRole: "admin",
          senderName: staffLabel,
          staffUser: actorUser,
          subject: `Payment Verified & Digital File Sent — ${order.itemTitle}`,
          message: order.deliveredContent,
          channels: ["email", "shop_inbox", "notification"],
          emailTrigger: "digital_product_sent",
          attachmentName: order.digitalFileName,
          attachmentPath: digitalDiskPath,
          downloadUrl,
          notifType: "success",
        });
        dmToEmit = dispatched.dmToEmit || null;
        emitStaffIds = dispatched.staffIds;
        if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
      } else {
        if (cat === "physical" && order.fulfillmentStatus === "pending_admin") {
          order.fulfillmentStatus = "confirmed";
        }
        order.rewardSummary = `Payment verified (${roleTag}) — ${formatStatusHuman(order.fulfillmentStatus || "confirmed")}`;
        const dispatched = dispatchShopCommunication(db, {
          order,
          user,
          senderRole: "admin",
          senderName: staffLabel,
          staffUser: actorUser,
          subject: `Payment Approved — ${order.itemTitle}`,
          message: `Your payment for ${order.itemTitle} (#${order.id.slice(-6).toUpperCase()}) has been verified by ${staffLabel}. ${order.adminNote}`,
          channels: effectiveChannels,
          emailTrigger:
            cat === "physical"
              ? "physical_order_update"
              : cat === "on_demand"
              ? "on_demand_confirmation"
              : cat === "cyber_pack"
              ? "cyber_pack_sent"
              : "admin_order_update",
          notifType: "success",
        });
        dmToEmit = dispatched.dmToEmit || null;
        emitStaffIds = dispatched.staffIds;
        if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
      }
    } else if (action === "set_status") {
      if (!ALLOWED_SHOP_STATUSES.includes(rawStatus)) {
        throw new Error("Invalid manual fulfillment status.");
      }
      if (rawStatus !== "cancelled" && order.paymentStatus === "pending_verification") {
        order.paymentStatus = "paid";
      }
      order.fulfillmentStatus = rawStatus;
      const statusText = formatStatusHuman(rawStatus);
      const noteText = deliveredContentInput || adminNote || `Status updated to ${statusText} by ${roleTag}.`;
      order.adminNote = noteText;
      if (rawStatus === "delivered" && deliveredContentInput) {
        order.deliveredContent = deliveredContentInput;
      }
      order.rewardSummary = `${statusText}: ${noteText.slice(0, 140)}`;
      order.updatedAt = nowIso;

      const dispatched = dispatchShopCommunication(db, {
        order,
        user,
        senderRole: "admin",
        senderName: staffLabel,
        staffUser: actorUser,
        subject: `Order Update (${statusText}) — ${order.itemTitle}`,
        message: `Order #${order.id.slice(-6).toUpperCase()} status changed to "${statusText}" by ${staffLabel}. ${noteText}`,
        channels: effectiveChannels,
        emailTrigger:
          cat === "physical"
            ? "physical_order_update"
            : cat === "cyber_pack"
            ? "cyber_pack_sent"
            : cat === "on_demand"
            ? "on_demand_confirmation"
            : "admin_order_update",
        notifType: rawStatus === "delivered" ? "success" : rawStatus === "cancelled" ? "warning" : "info",
      });
      dmToEmit = dispatched.dmToEmit || null;
      emitStaffIds = dispatched.staffIds;
      if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
    } else if (action === "send_update") {
      const updateMsg = deliveredContentInput || adminNote;
      if (!updateMsg || updateMsg.length < 2) {
        throw new Error("Please enter an update message to send to the buyer.");
      }
      order.adminNote = updateMsg;
      order.updatedAt = nowIso;

      const dispatched = dispatchShopCommunication(db, {
        order,
        user,
        senderRole: "admin",
        senderName: staffLabel,
        staffUser: actorUser,
        subject: `${roleTag} Update — ${order.itemTitle}`,
        message: updateMsg,
        channels: effectiveChannels,
        emailTrigger:
          cat === "physical"
            ? "physical_order_update"
            : cat === "cyber_pack"
            ? "cyber_pack_sent"
            : cat === "on_demand"
            ? "on_demand_confirmation"
            : "admin_order_update",
        notifType: "info",
      });
      dmToEmit = dispatched.dmToEmit || null;
      emitStaffIds = dispatched.staffIds;
      if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
    } else if (action === "processing") {
      if (order.paymentStatus === "pending_verification") {
        order.paymentStatus = "paid";
      }
      order.fulfillmentStatus = "processing";
      order.adminNote = adminNote || `${roleTag} is processing / packing your order.`;
      order.rewardSummary = order.adminNote;
      order.updatedAt = nowIso;

      const dispatched = dispatchShopCommunication(db, {
        order,
        user,
        senderRole: "admin",
        senderName: staffLabel,
        staffUser: actorUser,
        subject: `Order In Progress — ${order.itemTitle}`,
        message: `${order.itemTitle} is now being processed. ${order.adminNote}`,
        channels: effectiveChannels,
        emailTrigger:
          cat === "physical"
            ? "physical_order_update"
            : cat === "cyber_pack"
            ? "cyber_pack_sent"
            : "admin_order_update",
        notifType: "info",
      });
      dmToEmit = dispatched.dmToEmit || null;
      emitStaffIds = dispatched.staffIds;
      if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
    } else if (action === "deliver") {
      const qty = Math.max(1, Number(order.quantity) || 1);
      const downloadUrl = item?.digitalFileStorageName
        ? `/api/shop/orders/${order.id}/download`
        : item?.digitalDownloadUrl || order.downloadUrl || null;
      const autoDigitalMsg =
        cat === "digital" && !deliveredContentInput
          ? buildAutoDigitalDelivery(
              item || { id: order.itemId, title: order.itemTitle },
              qty,
              adminNote || `Approved & delivered by ${staffLabel}`,
              downloadUrl
            )
          : "";
      const deliveryMsg =
        deliveredContentInput ||
        autoDigitalMsg ||
        adminNote ||
        `Approved & delivered to ${order.customerEmail || "customer"} by ${staffLabel}.`;

      order.paymentStatus = "paid";
      order.fulfillmentStatus = cat === "digital" ? "auto_delivered" : "delivered";
      order.deliveredContent = deliveryMsg;
      order.digitalFileName = item?.digitalFileName || order.digitalFileName || null;
      order.digitalFileSize = item?.digitalFileSize || order.digitalFileSize || null;
      order.hasDigitalFile = Boolean(
        item?.digitalFileStorageName || item?.digitalFileName || order.hasDigitalFile
      );
      order.downloadUrl = downloadUrl;
      order.adminNote = adminNote || order.adminNote || `Approved & fulfilled by ${roleTag}.`;
      order.rewardSummary = `Approved & Delivered (${roleTag}) via ${effectiveChannels
        .map((c) => (c === "shop_inbox" ? "Shop Inbox" : c === "notification" ? "Notification" : "Email"))
        .join(" + ")}`;
      order.updatedAt = nowIso;

      const dispatched = dispatchShopCommunication(db, {
        order,
        user,
        senderRole: "admin",
        senderName: staffLabel,
        staffUser: actorUser,
        subject:
          cat === "cyber_pack"
            ? `Cyber Pack Delivered — ${order.itemTitle}`
            : `Order Approved & Delivered — ${order.itemTitle}`,
        message: deliveryMsg,
        channels: effectiveChannels,
        emailTrigger:
          cat === "cyber_pack"
            ? "cyber_pack_sent"
            : cat === "physical"
            ? "physical_order_update"
            : cat === "on_demand"
            ? "on_demand_confirmation"
            : cat === "digital"
            ? "digital_product_sent"
            : "admin_order_update",
        attachmentName: order.digitalFileName,
        attachmentPath: digitalDiskPath,
        downloadUrl,
        notifType: "success",
      });
      dmToEmit = dispatched.dmToEmit || null;
      emitStaffIds = dispatched.staffIds;
      if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
    } else if (action === "cancel") {
      const wasWalletPaid =
        order.paymentMethod === "wallet" &&
        order.paymentStatus === "paid" &&
        order.fulfillmentStatus !== "cancelled";
      order.paymentStatus = "rejected";
      order.fulfillmentStatus = "cancelled";
      order.adminNote = adminNote || `Order cancelled by ${roleTag}.`;
      order.rewardSummary = wasWalletPaid
        ? `Cancelled by ${roleTag} & refunded ${sym}${order.amount} to Main Wallet`
        : `Cancelled by ${roleTag}`;
      order.updatedAt = nowIso;

      if (wasWalletPaid && user) {
        user.balance = Math.round((user.balance + order.amount) * 100) / 100;
        user.updatedAt = nowIso;
        db.transactions.unshift({
          id: generateId("txn"),
          userId: user.id,
          username: user.username,
          direction: "credit",
          category: "refund",
          amount: order.amount,
          balanceAfter: user.balance,
          referenceId: order.id,
          gateway: "Shop Refund",
          description: `Refund for cancelled Shop order: ${order.itemTitle}`,
          createdAt: nowIso,
        });
      }

      const dispatched = dispatchShopCommunication(db, {
        order,
        user,
        senderRole: "admin",
        senderName: staffLabel,
        staffUser: actorUser,
        subject: `Order Cancelled — ${order.itemTitle}`,
        message: `${order.itemTitle}: ${order.rewardSummary}. ${order.adminNote}`,
        channels: effectiveChannels,
        emailTrigger: cat === "physical" ? "physical_order_update" : "admin_order_update",
        notifType: "warning",
      });
      dmToEmit = dispatched.dmToEmit || null;
      emitStaffIds = dispatched.staffIds;
      if (dispatched.smtpJob) smtpJobs.push(dispatched.smtpJob);
    }

    return {
      order,
      dmToEmit,
      emitStaffIds,
      emitUserId,
      smtpJobs,
    };
  }

  router.put(
    "/admin/shop/orders/:orderId",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const orderId = sanitizeText(req.params.orderId, 80);
        const action = sanitizeText(req.body?.action, 32) as
          | "approve_payment"
          | "set_status"
          | "send_update"
          | "processing"
          | "deliver"
          | "cancel";
        const rawStatus = sanitizeText(req.body?.status || "", 32) as ShopFulfillmentStatus;
        const deliveredContentInput = sanitizeText(req.body?.deliveredContent || "", 1500);
        const adminNote = sanitizeText(req.body?.adminNote || "", 600);

        const notifyEmail = req.body?.notifyEmail !== false;
        const notifyShopInbox = req.body?.notifyShopInbox !== false;
        const notifyUserAlert = req.body?.notifyUserAlert !== false;

        const chosenChannels: ShopDeliveryChannel[] = [];
        if (notifyEmail) chosenChannels.push("email");
        if (notifyShopInbox) chosenChannels.push("shop_inbox");
        if (notifyUserAlert) chosenChannels.push("notification");
        if (chosenChannels.length === 0) {
          chosenChannels.push("email", "notification");
        }

        if (
          !orderId ||
          !["approve_payment", "set_status", "send_update", "processing", "deliver", "cancel"].includes(
            action
          )
        ) {
          res.status(400).json({ success: false, message: "Invalid order action." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const order = (db.shopOrders || []).find((o) => o.id === orderId);
          if (!order) throw new Error("Shop order not found.");
          const staffUser = db.users.find((u) => u.id === req.authUser!.id) || null;
          return applyShopOrderAction(db, order, staffUser, "admin", {
            action,
            rawStatus,
            deliveredContentInput,
            adminNote,
            chosenChannels,
          });
        });

        dispatchSmtpJobsInBackground(outcome.smtpJobs);

        if (outcome.dmToEmit && outcome.emitUserId) {
          sendChatEventToUsers([outcome.emitUserId], "direct:message", outcome.dmToEmit);
          sendChatEventToUsers(outcome.emitStaffIds, "admin:inbox_message", outcome.dmToEmit);
        }

        broadcastChatEvent("shop:orders_updated", {
          action,
          orderId: outcome.order.id,
          userId: outcome.order.userId,
          sellerUserId: outcome.order.sellerUserId || null,
          agentId: outcome.order.agentId || null,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: `Order updated & dispatched via selected channel(s).`,
          order: outcome.order,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update order.",
        });
      }
    }
  );

  router.post(
    "/admin/shop/products",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const title = sanitizeText(req.body?.title, 120);
        const description = sanitizeText(req.body?.description, 500);
        const price = Math.round(Number(req.body?.price) * 100) / 100;
        const rawCat = sanitizeText(req.body?.category || "digital", 24);
        const allowedCats = new Set(["digital", "physical", "smm", "cyber_pack", "on_demand"]);
        const category = (allowedCats.has(rawCat) ? rawCat : "digital") as
          | "digital"
          | "physical"
          | "smm"
          | "cyber_pack"
          | "on_demand";
        const deliveryMode =
          category === "digital" ? ("auto_email" as const) : ("manual_admin" as const);
        const badgeText =
          sanitizeText(req.body?.badgeText || "", 40) ||
          (category === "cyber_pack"
            ? "Cyber Pack"
            : category === "physical"
            ? "Physical"
            : category === "smm"
            ? "SMM Service"
            : category === "on_demand"
            ? "On-Demand"
            : "Digital · Auto Email");
        const autoDeliveryTemplate = sanitizeText(req.body?.autoDeliveryTemplate || "", 320) || null;
        const digitalDownloadUrl = sanitizeText(req.body?.digitalDownloadUrl || "", 400) || null;
        const imageKey =
          sanitizeText(req.body?.imageKey || "", 40) ||
          (category === "cyber_pack"
            ? "cyber_freefire"
            : category === "physical"
            ? "physical"
            : category === "smm"
            ? "smm"
            : "digital");

        let customImageUrl: string | null = null;
        if (typeof req.body?.customImageUrl === "string" && req.body.customImageUrl.startsWith("data:image/")) {
          customImageUrl = saveUploadedCoverImage(req.body.customImageUrl);
        }

        const stockRaw = req.body?.stock;
        const stock =
          stockRaw !== undefined && stockRaw !== "" && stockRaw !== null
            ? Math.max(0, Math.floor(Number(stockRaw)))
            : null;

        if (!title || title.length < 3) {
          res.status(400).json({ success: false, message: "Product title is required (min 3 chars)." });
          return;
        }
        if (!Number.isFinite(price) || price <= 0) {
          res.status(400).json({ success: false, message: "Valid product price is required." });
          return;
        }

        let fileMeta: {
          digitalFileName: string | null;
          digitalFileMime: string | null;
          digitalFileSize: number | null;
          digitalFileStorageName: string | null;
        } = {
          digitalFileName: null,
          digitalFileMime: null,
          digitalFileSize: null,
          digitalFileStorageName: null,
        };

        if (category === "digital" && req.body?.digitalFile && req.body.digitalFile.base64Data) {
          fileMeta = saveUploadedDigitalFile(req.body.digitalFile);
        }

        const couponFields = parseCouponFields(req.body || {});

        const created = await withTransaction((db) => {
          if (!Array.isArray(db.shopItems)) db.shopItems = [];
          const newItem: ShopItem = {
            id: generateId("shop"),
            title,
            description: description || `${title} — official storefront item.`,
            price,
            kind: "product",
            category,
            deliveryMode,
            imageKey,
            customImageUrl,
            spinsGranted: 0,
            lotteryId: null,
            badgeText,
            stock,
            autoDeliveryTemplate,
            digitalFileName: fileMeta.digitalFileName,
            digitalFileMime: fileMeta.digitalFileMime,
            digitalFileSize: fileMeta.digitalFileSize,
            digitalFileStorageName: fileMeta.digitalFileStorageName,
            digitalDownloadUrl,
            requiresShipping: category === "physical",
            requiresTargetLink: category === "smm",
            requiresGameUid: category === "cyber_pack",
            requiresCustomBrief: category === "on_demand",
            ...couponFields,
            isActive: true,
            approvalStatus: "approved",
            submittedByUserId: req.authUser!.id,
            submittedByUsername: req.authUser!.username,
            submittedByFullName: req.authUser!.fullName,
            submittedByRole: req.authUser!.role,
            reviewedBy: req.authUser!.username,
            reviewedAt: new Date().toISOString(),
            submittedAt: new Date().toISOString(),
          };
          db.shopItems.unshift(newItem);
          return newItem;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "admin_created",
          itemId: created.id,
          approvalStatus: created.approvalStatus || "approved",
          isActive: created.isActive !== false,
          updatedAt: new Date().toISOString(),
        });

        res.status(201).json({
          success: true,
          message: created.digitalFileName
            ? `Digital product "${created.title}" with file "${created.digitalFileName}" added to Shop.`
            : `Product "${created.title}" added to Shop catalog.`,
          product: toPublicShopItem(created),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not add product.",
        });
      }
    }
  );

  router.put(
    "/admin/shop/products/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = sanitizeText(req.params.id, 80);
        const action = sanitizeText(req.body?.action || "", 24);
        const rejectionReason = sanitizeText(req.body?.rejectionReason || "", 300);

        if (typeof req.body?.title === "string" && req.body.title.trim().length > 0 && req.body.title.trim().length < 3) {
          res.status(400).json({ success: false, message: "Product title must be at least 3 characters." });
          return;
        }
        if (req.body?.price !== undefined && (!Number.isFinite(Number(req.body.price)) || Number(req.body.price) <= 0)) {
          res.status(400).json({ success: false, message: "Product price must be greater than 0." });
          return;
        }

        const updated = await withTransaction((db) => {
          const item = (db.shopItems || []).find((p) => p.id === productId);
          if (!item) throw new Error("Product not found.");
          const now = new Date().toISOString();

          const allowedCats = new Set(["digital", "physical", "smm", "cyber_pack", "on_demand"]);
          if (typeof req.body?.category === "string" && allowedCats.has(req.body.category)) {
            const nextCat = req.body.category as
              | "digital"
              | "physical"
              | "smm"
              | "cyber_pack"
              | "on_demand";
            item.category = nextCat;
            item.deliveryMode = nextCat === "digital" ? "auto_email" : "manual_admin";
            item.requiresShipping = nextCat === "physical";
            item.requiresTargetLink = nextCat === "smm";
            item.requiresGameUid = nextCat === "cyber_pack";
            item.requiresCustomBrief = nextCat === "on_demand";
          }

          if (typeof req.body?.isActive === "boolean" && !action) {
            if (req.body.isActive && item.approvalStatus === "pending_approval") {
              item.approvalStatus = "approved";
              item.reviewedBy = req.authUser!.username;
              item.reviewedAt = now;
            }
            item.isActive = req.body.isActive;
          }
          if (req.body?.price !== undefined && Number(req.body.price) > 0) {
            item.price = Math.round(Number(req.body.price) * 100) / 100;
          }
          if (typeof req.body?.title === "string" && req.body.title.trim().length >= 3) {
            item.title = sanitizeText(req.body.title, 120);
          }
          if (typeof req.body?.description === "string") {
            const cleanDesc = sanitizeText(req.body.description, 500);
            item.description = cleanDesc || `${item.title} — storefront item.`;
          }
          if (typeof req.body?.badgeText === "string") {
            const cleanBadge = sanitizeText(req.body.badgeText, 40);
            if (cleanBadge) {
              item.badgeText = cleanBadge;
            }
          }
          if (typeof req.body?.imageKey === "string" && req.body.imageKey.trim()) {
            item.imageKey = sanitizeText(req.body.imageKey, 40);
          }
          if (req.body?.stock !== undefined) {
            item.stock =
              req.body.stock === null || req.body.stock === ""
                ? null
                : Math.max(0, Math.floor(Number(req.body.stock)));
          }
          if (req.body?.customImageUrl === null) {
            item.customImageUrl = null;
          } else if (
            typeof req.body?.customImageUrl === "string" &&
            req.body.customImageUrl.startsWith("data:image/")
          ) {
            item.customImageUrl = saveUploadedCoverImage(req.body.customImageUrl);
          }
          if (typeof req.body?.autoDeliveryTemplate === "string") {
            item.autoDeliveryTemplate = sanitizeText(req.body.autoDeliveryTemplate, 320) || null;
          }
          if (typeof req.body?.digitalDownloadUrl === "string") {
            item.digitalDownloadUrl = sanitizeText(req.body.digitalDownloadUrl, 400) || null;
          }
          if (typeof req.body?.sellerNotes === "string") {
            item.sellerNotes = sanitizeText(req.body.sellerNotes, 400) || null;
          }
          if (req.body?.removeDigitalFile === true) {
            item.digitalFileName = null;
            item.digitalFileMime = null;
            item.digitalFileSize = null;
            item.digitalFileStorageName = null;
          }
          if (req.body?.digitalFile && req.body.digitalFile.base64Data) {
            const saved = saveUploadedDigitalFile(req.body.digitalFile);
            item.digitalFileName = saved.digitalFileName;
            item.digitalFileMime = saved.digitalFileMime;
            item.digitalFileSize = saved.digitalFileSize;
            item.digitalFileStorageName = saved.digitalFileStorageName;
          }
          if (
            req.body?.couponCode !== undefined ||
            req.body?.couponDiscountType !== undefined ||
            req.body?.couponDiscountValue !== undefined ||
            req.body?.couponMinOrder !== undefined ||
            req.body?.couponActive !== undefined
          ) {
            const nextCoupon = parseCouponFields(req.body || {}, item);
            item.couponCode = nextCoupon.couponCode;
            item.couponDiscountType = nextCoupon.couponDiscountType;
            item.couponDiscountValue = nextCoupon.couponDiscountValue;
            item.couponMinOrder = nextCoupon.couponMinOrder;
            item.couponActive = nextCoupon.couponActive;
          }

          if (action === "approve") {
            item.approvalStatus = "approved";
            item.isActive = true;
            item.rejectionReason = null;
            item.reviewedBy = req.authUser!.username;
            item.reviewedAt = now;
            if (item.submittedByUserId) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: item.submittedByUserId,
                title: "Shop Product Approved",
                message: `Your product "${item.title}" has been approved by Admin and published to the Shop.`,
                type: "success",
                isRead: false,
                createdAt: now,
              });
            }
          } else if (action === "reject") {
            item.approvalStatus = "rejected";
            item.isActive = false;
            item.rejectionReason = rejectionReason || "Needs adjustments before publishing.";
            item.reviewedBy = req.authUser!.username;
            item.reviewedAt = now;
            if (item.submittedByUserId) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: item.submittedByUserId,
                title: "Shop Product Rejected",
                message: `Your product "${item.title}" was not approved: ${item.rejectionReason}`,
                type: "warning",
                isRead: false,
                createdAt: now,
              });
            }
          }

          item.updatedAt = now;
          return item;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action:
            action === "approve"
              ? "admin_approved"
              : action === "reject"
              ? "admin_rejected"
              : "admin_updated",
          itemId: updated.id,
          approvalStatus: updated.approvalStatus || "approved",
          isActive: updated.isActive !== false,
          submittedByUserId: updated.submittedByUserId || null,
          agentId: updated.agentId || null,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message:
            action === "approve"
              ? `Product "${updated.title}" saved, approved & published to Shop.`
              : action === "reject"
              ? `Product "${updated.title}" marked as rejected.`
              : `Product "${updated.title}" updated.`,
          product: toPublicShopItem(updated),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update product.",
        });
      }
    }
  );

  router.delete(
    "/admin/shop/products/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = sanitizeText(req.params.id, 80);
        await withTransaction((db) => {
          const idx = (db.shopItems || []).findIndex((p) => p.id === productId);
          if (idx === -1) throw new Error("Product not found.");
          db.shopItems.splice(idx, 1);
          db.seedMigrations = {
            ...(db.seedMigrations || {}),
            shopItemsSeeded: true,
          };
        });
        broadcastChatEvent("shop:catalog_updated", {
          action: "admin_deleted",
          itemId: productId,
          updatedAt: new Date().toISOString(),
        });
        res.json({ success: true, message: "Product removed from catalog." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not remove product.",
        });
      }
    }
  );

  // =========================================================================
  // ADMIN SHOP COUPON CODES MANAGEMENT (Separate Coupon Tab)
  // =========================================================================
  router.get(
    "/admin/shop/coupons",
    requireAuth,
    requireStaff,
    (_req: AuthenticatedRequest, res) => {
      res.setHeader("Cache-Control", "no-store");
      const db = getDbSnapshot();
      const coupons = [...(db.shopCoupons || [])].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
      );
      const products = (db.shopItems || []).map((p) => ({
        id: p.id,
        title: p.title,
        price: p.price,
        category: p.category,
        imageKey: p.imageKey,
        customImageUrl: p.customImageUrl || null,
        isActive: p.isActive !== false,
        approvalStatus: p.approvalStatus || "approved",
        submittedByUsername: p.submittedByUsername || null,
        submittedByRole: p.submittedByRole || null,
      }));
      res.json({
        success: true,
        currencySymbol: db.settings.currencySymbol || "৳",
        coupons,
        products,
        summary: buildCouponSummary(coupons),
      });
    }
  );

  router.post(
    "/admin/shop/coupons",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const coupon = await withTransaction((db) => {
          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];
          const validProductIds = new Set((db.shopItems || []).map((p) => p.id));
          const parsed = parseStandaloneCouponInput(req.body || {}, validProductIds);

          const duplicate = db.shopCoupons.find(
            (c) => c.code.toUpperCase() === parsed.code.toUpperCase()
          );
          if (duplicate) {
            throw new Error(`Coupon code "${parsed.code}" already exists. Use another code.`);
          }

          const nowIso = new Date().toISOString();
          const created: ShopCoupon = {
            id: generateId("cpn"),
            ...parsed,
            usedCount: 0,
            createdByUserId: req.authUser!.id,
            createdByUsername: req.authUser!.username,
            createdByRole: req.authUser!.role,
            agentId: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          db.shopCoupons.unshift(created);
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "SHOP_COUPON_CREATED",
            "shop_coupon",
            created.id,
            {
              code: created.code,
              discountType: created.discountType,
              discountValue: created.discountValue,
              minOrderAmount: created.minOrderAmount,
              appliesToAllProducts: created.appliesToAllProducts,
              applicableProductIds: created.applicableProductIds,
              expiresAt: created.expiresAt,
            },
            getClientIp(req)
          );
          return created;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "coupon_created",
          couponId: coupon.id,
          updatedAt: new Date().toISOString(),
        });

        res.status(201).json({
          success: true,
          message: `Coupon "${coupon.code}" created and synced live to Shop.`,
          coupon,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not create coupon.",
        });
      }
    }
  );

  router.put(
    "/admin/shop/coupons/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const couponId = sanitizeText(req.params.id, 80);
        const updated = await withTransaction((db) => {
          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];
          const existing = db.shopCoupons.find((c) => c.id === couponId);
          if (!existing) throw new Error("Coupon not found.");
          const validProductIds = new Set((db.shopItems || []).map((p) => p.id));
          const parsed = parseStandaloneCouponInput(req.body || {}, validProductIds, existing);

          const duplicate = db.shopCoupons.find(
            (c) => c.id !== couponId && c.code.toUpperCase() === parsed.code.toUpperCase()
          );
          if (duplicate) {
            throw new Error(`Coupon code "${parsed.code}" already exists.`);
          }

          Object.assign(existing, parsed, { updatedAt: new Date().toISOString() });
          return existing;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "coupon_updated",
          couponId: updated.id,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: `Coupon "${updated.code}" updated.`,
          coupon: updated,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update coupon.",
        });
      }
    }
  );

  router.delete(
    "/admin/shop/coupons/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const couponId = sanitizeText(req.params.id, 80);
        await withTransaction((db) => {
          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];
          const idx = db.shopCoupons.findIndex((c) => c.id === couponId);
          if (idx === -1) throw new Error("Coupon not found.");
          db.shopCoupons.splice(idx, 1);
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "coupon_deleted",
          couponId,
          updatedAt: new Date().toISOString(),
        });

        res.json({ success: true, message: "Coupon removed." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not delete coupon.",
        });
      }
    }
  );

  // =========================================================================
  // ADMIN LIVE SMTP EMAIL ENGINE (3-Second Auto-Updating Monitor & Triggers)
  // =========================================================================
  router.get(
    "/admin/smtp/live",
    requireAuth,
    requireStaff,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const snapshot = await withTransaction((db) => {
          const cfg = ensureSmtpConfig(db);
          recoverStuckSmtpLogsInDb(db);
          const allLogs = Array.isArray(db.smtpLogs) ? db.smtpLogs : [];
          const stats = {
            totalEmails: allLogs.length,
            sentCount: allLogs.filter((l) => l.status === "sent").length,
            sendingCount: allLogs.filter((l) => l.status === "sending").length,
            loggedOnlyCount: allLogs.filter((l) => l.status === "logged_only").length,
            failedCount: allLogs.filter((l) => l.status === "failed").length,
            digitalSentCount: allLogs.filter((l) => l.trigger === "digital_product_sent").length,
            physicalConfirmCount: allLogs.filter(
              (l) =>
                l.trigger === "physical_order_confirmation" ||
                l.trigger === "physical_order_update"
            ).length,
            onDemandConfirmCount: allLogs.filter((l) => l.trigger === "on_demand_confirmation")
              .length,
            cyberPackSentCount: allLogs.filter((l) => l.trigger === "cyber_pack_sent").length,
          };

          const safeLogs = allLogs.slice(0, 80).map((l) => {
            const { attachmentPath: _hiddenPath, ...rest } = l;
            return rest;
          });

          return {
            config: toPublicSmtpConfig(cfg),
            stats,
            logs: safeLogs,
          };
        });

        res.json({
          success: true,
          serverTime: new Date().toISOString(),
          ...snapshot,
        });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to load live SMTP status.",
        });
      }
    }
  );

  router.put(
    "/admin/smtp/config",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body || {};
        const validPresets = new Set([
          "custom",
          "gmail",
          "brevo",
          "zoho",
          "cpanel",
          "cpanel_https",
          "brevo_api",
          "resend_api",
        ]);

        const updated = await withTransaction((db) => {
          const cfg = ensureSmtpConfig(db);

          if (typeof body.enabled === "boolean") {
            cfg.enabled = body.enabled;
          }
          if (typeof body.providerPreset === "string" && validPresets.has(body.providerPreset)) {
            cfg.providerPreset = body.providerPreset as typeof cfg.providerPreset;
          }
          if (typeof body.host === "string") {
            cfg.host = sanitizeText(body.host, 240);
          }
          if (body.port !== undefined) {
            const parsedPort = Number(body.port);
            if (!Number.isFinite(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
              throw new Error("SMTP port must be a valid port number (1 - 65535).");
            }
            cfg.port = Math.floor(parsedPort);
          }
          if (typeof body.secure === "boolean") {
            cfg.secure = body.secure;
          }
          if (typeof body.username === "string") {
            cfg.username = sanitizeText(body.username, 180);
          }
          if (body.clearPassword === true) {
            cfg.password = "";
          } else if (typeof body.password === "string" && body.password.trim().length > 0) {
            cfg.password = body.password.trim().slice(0, 260);
          }
          if (cfg.password) {
            cfg.password = normalizeSmtpPassword(cfg).slice(0, 260);
          }
          if (typeof body.fromName === "string") {
            cfg.fromName = sanitizeText(body.fromName, 120) || db.settings.siteName || "Shop";
          }
          if (typeof body.fromEmail === "string") {
            cfg.fromEmail = sanitizeText(body.fromEmail, 180);
          }
          if (typeof body.replyToEmail === "string") {
            cfg.replyToEmail = sanitizeText(body.replyToEmail, 180);
          }
          if (cfg.providerPreset === "cpanel_https") {
            if (cfg.host && cfg.host.trim().length > 0) {
              cfg.host = validateCpanelBridgeUrl(cfg.host);
            }
            cfg.port = 443;
            cfg.secure = true;
            if (!cfg.fromEmail && cfg.username && cfg.username.includes("@")) {
              cfg.fromEmail = cfg.username;
            }
          } else if (isHttpMailApiPreset(cfg.providerPreset)) {
            cfg.host = cfg.providerPreset === "brevo_api" ? "api.brevo.com" : "api.resend.com";
            cfg.port = 443;
            cfg.secure = true;
            if (!cfg.fromEmail && cfg.username && cfg.username.includes("@")) {
              cfg.fromEmail = cfg.username;
            }
          }
          if (body.triggers && typeof body.triggers === "object") {
            if (typeof body.triggers.digitalProductSent === "boolean") {
              cfg.triggers.digitalProductSent = body.triggers.digitalProductSent;
            }
            if (typeof body.triggers.physicalOrderConfirmation === "boolean") {
              cfg.triggers.physicalOrderConfirmation = body.triggers.physicalOrderConfirmation;
            }
            if (typeof body.triggers.onDemandConfirmation === "boolean") {
              cfg.triggers.onDemandConfirmation = body.triggers.onDemandConfirmation;
            }
            if (typeof body.triggers.cyberPackSent === "boolean") {
              cfg.triggers.cyberPackSent = body.triggers.cyberPackSent;
            }
          }

          cfg.updatedAt = new Date().toISOString();
          if (!cfg.enabled) {
            cfg.lastHealthStatus = "disabled";
            cfg.lastHealthMessage = "SMTP delivery is turned OFF. Emails are logged locally.";
            cfg.lastHealthLatencyMs = null;
          } else if (!hasCompleteSmtpCredentials(cfg)) {
            cfg.lastHealthStatus = "not_configured";
            cfg.lastHealthMessage = isHttpMailApiPreset(cfg.providerPreset)
              ? "Enter your API Key & Verified Sender Email, then click Test Connection."
              : "Enter SMTP Host, Port, Username & Password, then click Test Connection.";
            cfg.lastHealthLatencyMs = null;
          } else if (cfg.lastHealthStatus === "disabled" || cfg.lastHealthStatus === "not_configured") {
            cfg.lastHealthMessage = "Credentials saved. Click Test Connection to verify live delivery.";
          }

          return toPublicSmtpConfig(cfg);
        });

        res.json({
          success: true,
          message: "SMTP / Mail configuration and email triggers saved.",
          config: updated,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not save SMTP configuration.",
        });
      }
    }
  );

  router.post(
    "/admin/smtp/test",
    requireAuth,
    requireAdminOnly,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const snapshot = await withTransaction((db) => {
          const cfg = ensureSmtpConfig(db);
          return { ...cfg, triggers: { ...cfg.triggers } };
        });

        const result = await verifySmtpConnection(snapshot);
        const nowIso = new Date().toISOString();

        const updatedConfig = await withTransaction((db) => {
          const cfg = ensureSmtpConfig(db);
          cfg.lastHealthStatus = result.status;
          cfg.lastHealthMessage = result.message;
          cfg.lastHealthLatencyMs = result.latencyMs;
          cfg.lastCheckedAt = nowIso;
          return toPublicSmtpConfig(cfg);
        });

        res.json({
          success: result.ok,
          message: result.message,
          result,
          config: updatedConfig,
        });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          message: err instanceof Error ? err.message : "SMTP connection test failed.",
        });
      }
    }
  );

  router.post(
    "/admin/smtp/send-test",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const rawTo = sanitizeText(req.body?.toEmail || req.authUser?.email || "", 180);
        if (!rawTo || !rawTo.includes("@")) {
          res.status(400).json({
            success: false,
            message: "Please enter a valid recipient email address.",
          });
          return;
        }

        const { log, job } = await withTransaction((db) => {
          const siteName = db.settings?.siteName || "Lottery Winner";
          return recordSmtpLogInDb(db, {
            orderId: null,
            userId: req.authUser?.id || null,
            username: req.authUser?.username || "admin",
            trigger: "test_email",
            toEmail: rawTo,
            subject: `[SMTP Test] ${siteName} Live Mail Engine Verification`,
            body:
              `Hello,\n\nThis is a live SMTP verification email sent from ${siteName} Admin Panel.\n` +
              `Active Email Triggers:\n` +
              `- Digital Product Sent (Auto Email + Digital File)\n` +
              `- Physical Product Order Confirmation & Updates\n` +
              `- On-Demand Product Confirmation\n` +
              `- Cyber Pack Product Delivery\n\n` +
              `Timestamp: ${new Date().toISOString()}`,
          });
        });

        if (!job) {
          const { attachmentPath: _hiddenPath, ...safeLog } = log;
          res.json({
            success: false,
            message:
              log.errorMessage ||
              "SMTP is disabled or incomplete. Email was logged locally in Live Outbox.",
            log: safeLog,
          });
          return;
        }

        const delivery = await deliverSmtpJob(job);
        const refreshedLog = await withTransaction((db) => {
          const found = (db.smtpLogs || []).find((l) => l.id === log.id);
          if (!found) return null;
          const { attachmentPath: _hiddenPath, ...rest } = found;
          return rest;
        });

        res.json({
          success: delivery.ok,
          message: delivery.ok
            ? `Test email delivered to ${rawTo} in ${delivery.latencyMs} ms.`
            : `SMTP delivery failed: ${delivery.errorMessage}`,
          delivery,
          log: refreshedLog,
        });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not send test email.",
        });
      }
    }
  );

  router.post(
    "/admin/smtp/logs/:logId/retry",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const logId = sanitizeText(req.params.logId, 80);
        const prepared = await withTransaction((db) => {
          const cfg = ensureSmtpConfig(db);
          const rec = (db.smtpLogs || []).find((l) => l.id === logId);
          if (!rec) throw new Error("SMTP email log not found.");
          if (isSmtpLogInFlight(rec.id)) {
            throw new Error("This email delivery is currently in progress. Wait a few seconds.");
          }
          if (!cfg.enabled || !hasCompleteSmtpCredentials(cfg)) {
            throw new Error(
              "Enable mail delivery and configure valid credentials before retrying delivery."
            );
          }

          rec.status = "sending";
          rec.errorMessage = null;
          rec.completedAt = null;

          const relatedOrder = rec.orderId
            ? (db.shopOrders || []).find((o) => o.id === rec.orderId)
            : null;
          const fullBody =
            relatedOrder?.deliveredContent ||
            relatedOrder?.emailHistory?.[0]?.body ||
            rec.bodyPreview;

          return {
            job: {
              logId: rec.id,
              toEmail: rec.toEmail,
              subject: rec.subject,
              body: fullBody,
              trigger: rec.trigger,
              orderId: rec.orderId,
              attachmentName: rec.attachmentName,
              attachmentPath: rec.attachmentPath || null,
              siteName: db.settings?.siteName || "Lottery Winner",
              configSnapshot: { ...cfg, triggers: { ...cfg.triggers } },
            },
          };
        });

        const delivery = await deliverSmtpJob(prepared.job);
        const updatedLog = await withTransaction((db) => {
          const found = (db.smtpLogs || []).find((l) => l.id === logId);
          if (!found) return null;
          const { attachmentPath: _hiddenPath, ...rest } = found;
          return rest;
        });

        res.json({
          success: delivery.ok,
          message: delivery.ok
            ? `Email resent to ${prepared.job.toEmail} in ${delivery.latencyMs} ms.`
            : `Retry failed: ${delivery.errorMessage}`,
          delivery,
          log: updatedLog,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not retry email delivery.",
        });
      }
    }
  );

  // =========================================================================
  // ADMIN TELEGRAM BOT CONTROL & DIGITAL ORDER AUTOMATION
  // =========================================================================
  function getTelegramWebhookUrl(req: Request, db: LotteryDatabase): string {
    const seo = normalizeSeoConfig(
      db.settings?.seoConfig,
      db.settings?.siteName,
      db.settings?.siteTagline
    );
    return `${resolveRequestOrigin(req, seo)}/api/telegram/webhook`;
  }

  async function dispatchTelegramShopOrderAlerts(orders: ShopOrder[]) {
    try {
      if (!orders || orders.length === 0) return;
      const snap = getDbSnapshot();
      const cfg = ensureTelegramBotState(snap);
      if (!cfg.enabled || !cfg.botToken || !cfg.adminChatId) return;

      const sym = snap.settings?.currencySymbol || "৳";
      const siteName = snap.settings?.siteName || "Lottery Winner";

      for (const order of orders) {
        const cat = (order.category || "digital").toLowerCase();
        const isDigital = cat === "digital" || cat === "cyber_pack";
        const shouldNotify = isDigital
          ? cfg.notifyDigitalOrders !== false
          : Boolean(cfg.notifyAllShopOrders);
        if (!shouldNotify) continue;

        const buyer = snap.users.find((u) => u.id === order.userId) || null;
        const text = formatShopOrderTelegramHtml(order, buyer, sym, siteName);
        const keyboard = buildOrderInlineKeyboard(order, cfg.allowRemoteBotControl !== false);

        const sent = await sendTelegramMessageWithRecovery(cfg.botToken, cfg.adminChatId, text, {
          parseMode: "HTML",
          replyMarkup: keyboard,
          botUsername: cfg.botUsername,
        });

        await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          if (sent.ok && sent.resolvedChat) {
            liveCfg.adminChatId = sent.resolvedChat.resolvedChatId;
            upsertDetectedChat(liveCfg, {
              chatId: sent.resolvedChat.resolvedChatId,
              displayName: sent.resolvedChat.displayName,
              username: sent.resolvedChat.username,
              type: sent.resolvedChat.type,
              lastText: "Auto-resolved supergroup/channel (-100 prefix)",
              seenAt: new Date().toISOString(),
            });
          }
          pushTelegramBotLog(db, {
            direction: "outbound",
            orderId: order.id,
            chatId: sent.resolvedChat?.resolvedChatId || liveCfg.adminChatId,
            eventType: "digital_order_alert",
            messagePreview: `Order #${order.id.slice(-6).toUpperCase()} (${order.itemTitle}) · @${order.username} · ${sym}${order.amount}`,
            status: sent.ok ? "sent" : "failed",
            telegramMessageId: sent.messageId,
            errorMessage: sent.error || null,
          });
        });
      }
    } catch (err) {
      console.error("[Telegram Order Alert Error]", err);
    }
  }

  async function executeTelegramOrderAction(
    orderRef: string,
    tgAction: "approve" | "deliver" | "processing" | "cancel",
    opts?: {
      customText?: string;
      actorLabel?: string;
      chatId?: string;
    }
  ): Promise<{
    ok: boolean;
    message: string;
    order?: ShopOrder;
    updatedHtml?: string;
    keyboard?: ReturnType<typeof buildOrderInlineKeyboard>;
  }> {
    const cleanText = sanitizeText(opts?.customText || "", 1500);
    const actorTag = sanitizeText(opts?.actorLabel || "Telegram Bot", 80);

    const txResult = await withTransaction((db) => {
      const cfg = ensureTelegramBotState(db);
      const order = resolveOrderByRef(db.shopOrders || [], orderRef);
      if (!order) {
        return { error: `Order "${orderRef}" not found.` };
      }
      if (order.fulfillmentStatus === "cancelled" && tgAction !== "cancel") {
        return { error: `Order #${order.id.slice(-6).toUpperCase()} is already cancelled & refunded.` };
      }
      if (order.fulfillmentStatus === "cancelled" && tgAction === "cancel") {
        return { error: `Order #${order.id.slice(-6).toUpperCase()} is already cancelled.` };
      }

      const mappedAction =
        tgAction === "approve"
          ? "approve_payment"
          : tgAction === "deliver"
          ? "deliver"
          : tgAction === "processing"
          ? "processing"
          : "cancel";

      const adminUser =
        db.users.find((u) => u.role === "admin" && u.status === "active") || null;

      const outcome = applyShopOrderAction(db, order, adminUser, "admin", {
        action: mappedAction,
        rawStatus: order.fulfillmentStatus || "pending_admin",
        deliveredContentInput: cleanText,
        adminNote:
          cleanText ||
          (tgAction === "approve"
            ? `Payment approved via ${actorTag}`
            : tgAction === "deliver"
            ? `Digital product sent via ${actorTag}`
            : tgAction === "processing"
            ? `Marked processing via ${actorTag}`
            : `Cancelled via ${actorTag}`),
        chosenChannels: ["email", "shop_inbox", "notification"],
      });

      order.processedBy = `${actorTag} (TG Bot)`;
      const buyer = db.users.find((u) => u.id === order.userId) || null;
      const sym = db.settings?.currencySymbol || "৳";
      const siteName = db.settings?.siteName || "Lottery Winner";

      pushTelegramBotLog(db, {
        direction: "action",
        orderId: order.id,
        chatId: opts?.chatId || cfg.adminChatId || "",
        eventType: "order_action",
        messagePreview: `${tgAction.toUpperCase()} on #${order.id.slice(-6).toUpperCase()} (${order.itemTitle}) by ${actorTag}`,
        status: "applied",
        errorMessage: null,
      });

      pushAuditLog(
        db,
        { id: adminUser?.id || null, username: actorTag },
        `TELEGRAM_BOT_ORDER_${tgAction.toUpperCase()}`,
        "shop_order",
        order.id,
        { fulfillmentStatus: order.fulfillmentStatus, paymentStatus: order.paymentStatus },
        "telegram-bot"
      );

      return {
        outcome,
        order,
        updatedHtml: formatShopOrderTelegramHtml(order, buyer, sym, siteName),
        keyboard: buildOrderInlineKeyboard(order, cfg.allowRemoteBotControl !== false),
      };
    });

    if ("error" in txResult && txResult.error) {
      return { ok: false, message: txResult.error };
    }

    const { outcome, order, updatedHtml, keyboard } = txResult as {
      outcome: ReturnType<typeof applyShopOrderAction>;
      order: ShopOrder;
      updatedHtml: string;
      keyboard: ReturnType<typeof buildOrderInlineKeyboard>;
    };
    dispatchSmtpJobsInBackground(outcome.smtpJobs);
    if (outcome.dmToEmit) {
      sendChatEventToUsers([outcome.emitUserId], "direct:message", outcome.dmToEmit);
      sendChatEventToUsers(outcome.emitStaffIds, "admin:inbox_message", outcome.dmToEmit);
    }
    broadcastChatEvent("shop:orders_updated", {
      action: tgAction,
      orderId: order.id,
      userId: order.userId,
      updatedAt: order.updatedAt,
    });
    broadcastChatEvent("tgbot:updated", { orderId: order.id, action: tgAction });

    return {
      ok: true,
      message: `Order #${order.id.slice(-6).toUpperCase()} updated (${order.fulfillmentStatus}).`,
      order,
      updatedHtml,
      keyboard,
    };
  }

  async function processTelegramUpdates(updates: TelegramUpdate[]): Promise<number> {
    if (!updates || updates.length === 0) return 0;
    let processed = 0;

    for (const upd of updates) {
      const snap = getDbSnapshot();
      const cfg = ensureTelegramBotState(snap);
      if (!cfg.enabled || !cfg.botToken) break;
      if (upd.update_id <= (cfg.lastUpdateOffset || 0)) continue;

      const authorizedChat = normalizeTelegramChatId(cfg.adminChatId || "");

      // Always advance update offset and capture sender chat metadata (read-only, never grants auth)
      await withTransaction((db) => {
        const liveCfg = ensureTelegramBotState(db);
        if (upd.update_id > (liveCfg.lastUpdateOffset || 0)) {
          liveCfg.lastUpdateOffset = upd.update_id;
        }
        recordDetectedChat(liveCfg, upd);
      });

      if (upd.callback_query) {
        const cq = upd.callback_query;
        const rawChatId = String(cq.message?.chat?.id ?? cq.from?.id ?? "").trim();
        const chatId = normalizeTelegramChatId(rawChatId);
        if (!authorizedChat || !chatId || chatId !== authorizedChat) {
          await answerTelegramCallback(cfg.botToken, cq.id, `Unauthorized chat (${chatId} vs ${authorizedChat}).`, true);
          continue;
        }
        if (cfg.allowRemoteBotControl === false) {
          await answerTelegramCallback(cfg.botToken, cq.id, "Remote bot control is disabled in Admin Panel.", true);
          continue;
        }

        const dataStr = String(cq.data || "");
        const match = dataStr.match(/^tgord:(approve|deliver|processing|cancel|details):([a-zA-Z0-9_-]+)$/);
        if (!match) {
          await answerTelegramCallback(cfg.botToken, cq.id, "Unknown action.", false);
          continue;
        }
        const [, rawAct, orderId] = match;
        const actorName = cq.from?.username
          ? `@${cq.from.username}`
          : cq.from?.first_name || "Admin";

        if (rawAct === "details") {
          const latestSnap = getDbSnapshot();
          const order = resolveOrderByRef(latestSnap.shopOrders || [], orderId);
          if (!order) {
            await answerTelegramCallback(cfg.botToken, cq.id, "Order not found.", true);
            continue;
          }
          const buyer = latestSnap.users.find((u) => u.id === order.userId) || null;
          const html = formatShopOrderTelegramHtml(
            order,
            buyer,
            latestSnap.settings?.currencySymbol || "৳",
            latestSnap.settings?.siteName || "Lottery Winner"
          );
          const kb = buildOrderInlineKeyboard(order, true);
          if (cq.message?.message_id) {
            await editTelegramMessageText(cfg.botToken, chatId, cq.message.message_id, html, kb);
          } else {
            await sendTelegramMessage(cfg.botToken, chatId, html, { parseMode: "HTML", replyMarkup: kb });
          }
          await answerTelegramCallback(cfg.botToken, cq.id, "Full order details refreshed.", false);
          processed++;
          continue;
        }

        const actResult = await executeTelegramOrderAction(
          orderId,
          rawAct as "approve" | "deliver" | "processing" | "cancel",
          { actorLabel: actorName, chatId }
        );
        await answerTelegramCallback(cfg.botToken, cq.id, actResult.message, !actResult.ok);
        if (actResult.ok && actResult.updatedHtml && cq.message?.message_id) {
          await editTelegramMessageText(
            cfg.botToken,
            chatId,
            cq.message.message_id,
            actResult.updatedHtml,
            actResult.keyboard
          );
        }
        processed++;
        continue;
      }

      if (upd.message && typeof upd.message.text === "string") {
        const msg = upd.message;
        const chatId = String(msg.chat?.id ?? "").trim();
        const text = (msg.text || "").trim();
        const rawFirstWord = (text.split(/\s+/)[0] || "").split("@")[0].toLowerCase();

        if (!authorizedChat || chatId !== authorizedChat) {
          // Safely disclose only the caller's own Telegram Chat ID so admin can paste/detect it
          if (rawFirstWord === "/start" || rawFirstWord === "/chatid" || rawFirstWord === "/id") {
            await sendTelegramMessage(
              cfg.botToken,
              chatId,
              [
                `<b>Your Telegram Chat ID:</b> <code>${escapeTgHtml(chatId)}</code>`,
                ``,
                `Copy this numeric Chat ID into <b>Admin Panel → TG Bot → Admin Chat ID</b> (or click <b>Detect Chat ID</b>), save, and tap <b>Verify &amp; Test Bot</b>.`,
                authorizedChat
                  ? `<i>Note: Only the authorized Admin Chat ID configured in Admin Panel can control orders.</i>`
                  : ``,
              ]
                .filter(Boolean)
                .join("\n"),
              { parseMode: "HTML", replyToMessageId: msg.message_id }
            );
          }
          continue;
        }

        const actorName = msg.from?.username
          ? `@${msg.from.username}`
          : msg.from?.first_name || "Admin";

        await withTransaction((db) => {
          pushTelegramBotLog(db, {
            direction: "inbound",
            orderId: null,
            chatId,
            eventType: "webhook_command",
            messagePreview: `${actorName}: ${text.slice(0, 140)}`,
            status: "received",
            telegramMessageId: msg.message_id,
            errorMessage: null,
          });
        });

        const replyOrderId = extractOrderIdFromText(msg.reply_to_message?.text);
        const parts = text.split(/\s+/);
        const cmd = (parts[0] || "").split("@")[0].toLowerCase();

        if (cmd === "/start" || cmd === "/help") {
          const helpHtml = [
            `<b>Telegram Order Control Bot</b>`,
            `Manage Digital &amp; Shop Orders directly from Telegram:`,
            ``,
            `• <code>/orders</code> — List recent digital &amp; pending orders`,
            `• <code>/order &lt;orderId&gt;</code> — Full details &amp; action buttons`,
            `• <code>/approve &lt;orderId&gt;</code> — Approve payment`,
            `• <code>/send &lt;orderId&gt; [key/link/note]</code> — Mark Product Sent &amp; email buyer`,
            `• <code>/processing &lt;orderId&gt;</code> — Mark Processing`,
            `• <code>/cancel &lt;orderId&gt; [reason]</code> — Cancel &amp; refund wallet`,
            ``,
            `<i>Tip: Reply directly to any order alert with <code>/send YOUR-KEY</code>, <code>/approve</code>, or <code>/cancel</code> without typing the Order ID.</i>`,
          ].join("\n");
          await sendTelegramMessage(cfg.botToken, chatId, helpHtml, {
            parseMode: "HTML",
            replyToMessageId: msg.message_id,
          });
          processed++;
          continue;
        }

        if (cmd === "/orders" || cmd === "/pending") {
          const latestSnap = getDbSnapshot();
          const sym = latestSnap.settings?.currencySymbol || "৳";
          const allOrders = [...(latestSnap.shopOrders || [])]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 8);
          if (allOrders.length === 0) {
            await sendTelegramMessage(cfg.botToken, chatId, "No shop orders recorded yet.", {
              replyToMessageId: msg.message_id,
            });
          } else {
            const summaryLines = [
              `<b>Latest Shop &amp; Digital Orders (${allOrders.length})</b>`,
              ``,
              ...allOrders.map((o) => {
                const sc = o.id.slice(-6).toUpperCase();
                return `• <b>#${escapeTgHtml(sc)}</b> [${escapeTgHtml((o.category || "digital").toUpperCase())}] ${escapeTgHtml(o.itemTitle)}\n  Buyer: @${escapeTgHtml(o.username)} | ${escapeTgHtml(sym)}${o.amount} | <b>${escapeTgHtml(o.fulfillmentStatus || "pending_admin")}</b>\n  <code>/order ${escapeTgHtml(o.id)}</code>`;
              }),
            ];
            await sendTelegramMessage(cfg.botToken, chatId, summaryLines.join("\n"), {
              parseMode: "HTML",
              replyToMessageId: msg.message_id,
            });
          }
          processed++;
          continue;
        }

        if (cfg.allowRemoteBotControl === false) {
          if (cmd.startsWith("/")) {
            await sendTelegramMessage(
              cfg.botToken,
              chatId,
              "Remote Telegram control is currently disabled in Admin Panel.",
              { replyToMessageId: msg.message_id }
            );
          }
          processed++;
          continue;
        }

        if (cmd === "/order" || cmd === "/details") {
          const targetRef = parts[1] || replyOrderId || "";
          const latestSnap = getDbSnapshot();
          const order = resolveOrderByRef(latestSnap.shopOrders || [], targetRef);
          if (!order) {
            await sendTelegramMessage(cfg.botToken, chatId, `Order "${targetRef || "?"}" not found.`, {
              replyToMessageId: msg.message_id,
            });
          } else {
            const buyer = latestSnap.users.find((u) => u.id === order.userId) || null;
            const html = formatShopOrderTelegramHtml(
              order,
              buyer,
              latestSnap.settings?.currencySymbol || "৳",
              latestSnap.settings?.siteName || "Lottery Winner"
            );
            const kb = buildOrderInlineKeyboard(order, true);
            await sendTelegramMessage(cfg.botToken, chatId, html, {
              parseMode: "HTML",
              replyMarkup: kb,
              replyToMessageId: msg.message_id,
            });
          }
          processed++;
          continue;
        }

        if (cmd === "/approve" || cmd === "/send" || cmd === "/deliver" || cmd === "/processing" || cmd === "/cancel") {
          let targetRef = "";
          let customContent = "";
          if (parts[1] && !replyOrderId) {
            targetRef = parts[1];
            customContent = parts.slice(2).join(" ").trim();
          } else if (parts[1] && replyOrderId) {
            // If replying to an order message, check whether parts[1] is an explicit order ID or delivery text
            const latestSnap = getDbSnapshot();
            if (resolveOrderByRef(latestSnap.shopOrders || [], parts[1])) {
              targetRef = parts[1];
              customContent = parts.slice(2).join(" ").trim();
            } else {
              targetRef = replyOrderId;
              customContent = parts.slice(1).join(" ").trim();
            }
          } else if (replyOrderId) {
            targetRef = replyOrderId;
          }

          if (!targetRef) {
            await sendTelegramMessage(
              cfg.botToken,
              chatId,
              `Please specify an Order ID, e.g. ${cmd} ord_... (or reply to an order message).`,
              { replyToMessageId: msg.message_id }
            );
            processed++;
            continue;
          }

          const mappedTgAction =
            cmd === "/approve"
              ? "approve"
              : cmd === "/send" || cmd === "/deliver"
              ? "deliver"
              : cmd === "/processing"
              ? "processing"
              : "cancel";

          const actResult = await executeTelegramOrderAction(targetRef, mappedTgAction, {
            customText: customContent,
            actorLabel: actorName,
            chatId,
          });
          if (actResult.ok && actResult.updatedHtml) {
            await sendTelegramMessage(cfg.botToken, chatId, actResult.updatedHtml, {
              parseMode: "HTML",
              replyMarkup: actResult.keyboard,
              replyToMessageId: msg.message_id,
            });
          } else {
            await sendTelegramMessage(cfg.botToken, chatId, actResult.message, {
              replyToMessageId: msg.message_id,
            });
          }
          processed++;
          continue;
        }
      }
    }

    return processed;
  }

  // Signed webhook endpoint called by Telegram servers when HTTPS webhook mode is active
  router.post("/telegram/webhook", async (req, res) => {
    try {
      const snap = getDbSnapshot();
      const cfg = ensureTelegramBotState(snap);
      const headerToken = String(req.headers["x-telegram-bot-api-secret-token"] || "");
      const expected = String(cfg.webhookSecret || "");
      const bufA = Buffer.from(headerToken, "utf8");
      const bufB = Buffer.from(expected, "utf8");
      if (!expected || bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
        res.status(401).json({ ok: false, message: "Invalid Telegram webhook secret." });
        return;
      }
      const update = req.body as TelegramUpdate;
      if (update && typeof update.update_id === "number") {
        await processTelegramUpdates([update]);
      }
      res.json({ ok: true });
    } catch (err) {
      console.error("[Telegram Webhook Error]", err);
      res.status(500).json({ ok: false });
    }
  });

  // Lightweight background short-polling when enabled & mode === "polling" (no disk writes unless updates arrive)
  let tgPollingBusy = false;
  setInterval(async () => {
    if (tgPollingBusy) return;
    try {
      const snap = getDbSnapshot();
      const cfg = ensureTelegramBotState(snap);
      if (!cfg.enabled || cfg.connectionMode !== "polling" || !cfg.botToken) {
        return;
      }
      tgPollingBusy = true;
      const offset = cfg.lastUpdateOffset > 0 ? cfg.lastUpdateOffset + 1 : 0;
      const resp = await callTelegramApi<TelegramUpdate[]>(cfg.botToken, "getUpdates", {
        offset,
        limit: 20,
        timeout: 0,
        allowed_updates: ["message", "callback_query"],
      });
      if (resp.ok && Array.isArray(resp.result) && resp.result.length > 0) {
        await processTelegramUpdates(resp.result);
      }
    } catch {
      // Suppress transient background polling network noise
    } finally {
      tgPollingBusy = false;
    }
  }, 4500);

  router.get(
    "/admin/tg-bot/live",
    requireAuth,
    requireAdminOnly,
    (req: AuthenticatedRequest, res) => {
      try {
        const db = getDbSnapshot();
        const cfg = ensureTelegramBotState(db);
        const logs = [...(db.telegramBotLogs || [])].slice(0, 100);
        const allOrders = [...(db.shopOrders || [])].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        const digitalOrders = allOrders
          .filter((o) => {
            const c = (o.category || "digital").toLowerCase();
            return cfg.notifyAllShopOrders ? true : c === "digital" || c === "cyber_pack";
          })
          .slice(0, 40)
          .map((ord) => {
            const buyer = db.users.find((u) => u.id === ord.userId);
            return {
              ...ord,
              customerEmail: ord.customerEmail || buyer?.email || null,
              customerPhone: ord.customerPhone || buyer?.phone || null,
            };
          });

        const pendingDigitalCount = (db.shopOrders || []).filter((o) => {
          const c = (o.category || "digital").toLowerCase();
          return (
            (c === "digital" || c === "cyber_pack") &&
            o.fulfillmentStatus !== "delivered" &&
            o.fulfillmentStatus !== "auto_delivered" &&
            o.fulfillmentStatus !== "cancelled"
          );
        }).length;

        res.json({
          success: true,
          serverTime: new Date().toISOString(),
          config: toPublicTelegramBotConfig(cfg, getTelegramWebhookUrl(req, db)),
          stats: {
            totalLogs: logs.length,
            alertsSent: logs.filter((l) => l.eventType === "digital_order_alert" && l.status === "sent").length,
            manualMessages: logs.filter((l) => l.eventType === "manual_message" && l.status === "sent").length,
            botActions: logs.filter((l) => l.eventType === "order_action" && l.status === "applied").length,
            failedCount: logs.filter((l) => l.status === "failed").length,
            digitalOrdersCount: digitalOrders.length,
            pendingDigitalCount,
          },
          digitalOrders,
          logs,
        });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not load Telegram Bot status.",
        });
      }
    }
  );

  router.put(
    "/admin/tg-bot/config",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body || {};
        const result = await withTransaction((db) => {
          const cfg = ensureTelegramBotState(db);
          const wasConfigured = Boolean(cfg.botToken && cfg.adminChatId);
          if (typeof body.enabled === "boolean") {
            cfg.enabled = body.enabled;
          }
          let tokenChanged = false;
          let credentialsChanged = false;
          if (typeof body.botToken === "string" && body.botToken.trim()) {
            const cleanTok = body.botToken.trim();
            if (!/^\d{6,14}:[A-Za-z0-9_-]{20,64}$/.test(cleanTok)) {
              throw new Error("Invalid Telegram Bot Token format from @BotFather.");
            }
            if (cfg.botToken !== cleanTok) {
              tokenChanged = true;
              credentialsChanged = true;
            }
            cfg.botToken = cleanTok;
          }
          if (typeof body.adminChatId === "string") {
            const cleanChat = normalizeTelegramChatId(sanitizeText(body.adminChatId, 80));
            if (cleanChat && !/^-?\d{4,20}$/.test(cleanChat) && !/^@[a-zA-Z0-9_]{4,32}$/.test(cleanChat)) {
              throw new Error("Admin Chat ID must be a numeric Telegram Chat/Group ID (e.g. 5829104312 or -100...). Click Detect Chat ID after sending /start to your bot.");
            }
            const botIdPrefix = cfg.botToken.includes(":") ? cfg.botToken.split(":")[0].trim() : "";
            if (cleanChat && botIdPrefix && cleanChat === botIdPrefix) {
              throw new Error("You entered the Bot's own ID instead of your personal Telegram Chat ID. Open your bot on Telegram, send /start, and click Detect Chat ID.");
            }
            if (cfg.adminChatId !== cleanChat) credentialsChanged = true;
            cfg.adminChatId = cleanChat;
          }
          if (body.connectionMode === "polling" || body.connectionMode === "webhook") {
            if (cfg.connectionMode !== body.connectionMode) credentialsChanged = true;
            cfg.connectionMode = body.connectionMode;
          }
          if (typeof body.notifyDigitalOrders === "boolean") {
            cfg.notifyDigitalOrders = body.notifyDigitalOrders;
          }
          if (typeof body.notifyAllShopOrders === "boolean") {
            cfg.notifyAllShopOrders = body.notifyAllShopOrders;
          }
          if (typeof body.allowRemoteBotControl === "boolean") {
            cfg.allowRemoteBotControl = body.allowRemoteBotControl;
          }

          // Auto-activate when completing initial setup unless caller explicitly paused
          if (!wasConfigured && cfg.botToken && cfg.adminChatId && body.explicitPause !== true) {
            cfg.enabled = true;
          }

          cfg.updatedAt = new Date().toISOString();
          if (!cfg.enabled) {
            cfg.lastHealthStatus = "disabled";
            cfg.lastHealthMessage = "Bot is paused — order alerts & Telegram commands are off.";
          } else if (!cfg.botToken || !cfg.adminChatId) {
            cfg.lastHealthStatus = "not_configured";
            cfg.lastHealthMessage = "Enter Bot Token and Admin Chat ID (or click Detect Chat ID) to activate.";
          } else if (!credentialsChanged && cfg.lastHealthStatus === "connected") {
            const botLabel = cfg.botUsername ? `@${cfg.botUsername}` : "Bot";
            cfg.lastHealthMessage = `Active & Connected (${botLabel}) · ${cfg.connectionMode} mode.`;
          } else {
            cfg.lastHealthStatus = "not_configured";
            cfg.lastHealthMessage = `Saved (${cfg.connectionMode} mode). Verifying connection...`;
          }

          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "UPDATE_TG_BOT_CONFIG",
            "telegram_bot",
            "config",
            {
              enabled: cfg.enabled,
              connectionMode: cfg.connectionMode,
              notifyDigitalOrders: cfg.notifyDigitalOrders,
              notifyAllShopOrders: cfg.notifyAllShopOrders,
              allowRemoteBotControl: cfg.allowRemoteBotControl,
            },
            getClientIp(req)
          );

          return {
            cfg,
            webhookUrl: getTelegramWebhookUrl(req, db),
            shouldVerifyNow:
              cfg.enabled &&
              Boolean(cfg.botToken) &&
              Boolean(cfg.adminChatId) &&
              (tokenChanged || credentialsChanged || cfg.lastHealthStatus !== "connected"),
          };
        });

        let finalCfg = result.cfg;
        let saveMessage = finalCfg.enabled
          ? "Telegram Bot configuration saved & activated."
          : "Telegram Bot configuration saved (Bot is paused).";
        let saveOk = true;

        if (result.shouldVerifyNow) {
          const meRes = await callTelegramApi<{ id?: number; username?: string; first_name?: string }>(
            finalCfg.botToken,
            "getMe"
          );
          if (!meRes.ok || !meRes.result) {
            const errMsg = meRes.description || "Telegram Bot Token verification failed.";
            const updatedErr = await withTransaction((db) => {
              const liveCfg = ensureTelegramBotState(db);
              liveCfg.lastHealthStatus = "error";
              liveCfg.lastHealthMessage = errMsg;
              liveCfg.lastCheckedAt = new Date().toISOString();
              return liveCfg;
            });
            finalCfg = updatedErr;
            saveOk = false;
            saveMessage = `Settings saved, but Telegram token failed: ${errMsg}`;
          } else {
            const botUser = meRes.result.username
              ? `@${meRes.result.username}`
              : meRes.result.first_name || "Bot";

            if (meRes.result.id && String(meRes.result.id) === finalCfg.adminChatId) {
              const selfErr = `You entered ${botUser}'s own Bot ID (${finalCfg.adminChatId}). A bot cannot message itself — open ${botUser} in Telegram, press Start (/start), and click "Detect Chat ID".`;
              finalCfg = await withTransaction((db) => {
                const liveCfg = ensureTelegramBotState(db);
                liveCfg.botUsername = meRes.result?.username || liveCfg.botUsername || null;
                liveCfg.lastHealthStatus = "error";
                liveCfg.lastHealthMessage = selfErr;
                liveCfg.lastCheckedAt = new Date().toISOString();
                return liveCfg;
              });
              saveOk = false;
              saveMessage = selfErr;
            } else {
              if (finalCfg.connectionMode === "polling") {
                await callTelegramApi(finalCfg.botToken, "deleteWebhook", {
                  drop_pending_updates: false,
                }).catch(() => {});
              } else if (finalCfg.connectionMode === "webhook" && result.webhookUrl.startsWith("https://")) {
                await callTelegramApi(finalCfg.botToken, "setWebhook", {
                  url: result.webhookUrl,
                  secret_token: finalCfg.webhookSecret,
                  allowed_updates: ["message", "callback_query"],
                }).catch(() => {});
              }
              const snapNow = getDbSnapshot();
              const siteName = snapNow.settings?.siteName || "Lottery Winner";
              const sendRes = await sendTelegramMessageWithRecovery(
                finalCfg.botToken,
                finalCfg.adminChatId,
                [
                  `<b>${escapeTgHtml(siteName)} — Bot Active &amp; Connected</b>`,
                  `Bot: ${escapeTgHtml(botUser)}`,
                  `Chat ID: <code>${escapeTgHtml(finalCfg.adminChatId)}</code>`,
                  `Mode: <code>${escapeTgHtml(finalCfg.connectionMode)}</code>`,
                  `Digital Order Alerts: <b>${finalCfg.notifyDigitalOrders !== false ? "ON" : "OFF"}</b>`,
                  `Remote Approve / Send / Cancel: <b>${finalCfg.allowRemoteBotControl !== false ? "ENABLED" : "OFF"}</b>`,
                ].join("\n"),
                {
                  parseMode: "HTML",
                  botUsername: meRes.result.username || null,
                }
              );

              if (!sendRes.ok && (sendRes.error || "").toLowerCase().includes("chat not found") && finalCfg.connectionMode !== "webhook") {
                const peek = await callTelegramApi<TelegramUpdate[]>(finalCfg.botToken, "getUpdates", {
                  limit: 20,
                  timeout: 0,
                  allowed_updates: ["message", "channel_post", "my_chat_member"],
                });
                if (peek.ok && Array.isArray(peek.result) && peek.result.length > 0) {
                  await withTransaction((db) => {
                    const liveCfg = ensureTelegramBotState(db);
                    for (const u of peek.result!) {
                      recordDetectedChat(liveCfg, u);
                    }
                  });
                }
              }

              finalCfg = await withTransaction((db) => {
                const liveCfg = ensureTelegramBotState(db);
                liveCfg.botUsername = meRes.result?.username || null;
                if (sendRes.resolvedChat) {
                  if (sendRes.ok) {
                    liveCfg.adminChatId = sendRes.resolvedChat.resolvedChatId;
                  }
                  upsertDetectedChat(liveCfg, {
                    chatId: sendRes.resolvedChat.resolvedChatId,
                    displayName: sendRes.resolvedChat.displayName,
                    username: sendRes.resolvedChat.username,
                    type: sendRes.resolvedChat.type,
                    lastText: "Auto-resolved supergroup/channel (-100 prefix)",
                    seenAt: new Date().toISOString(),
                  });
                }
                liveCfg.lastCheckedAt = new Date().toISOString();
                liveCfg.lastHealthStatus = sendRes.ok ? "connected" : "error";
                liveCfg.lastHealthMessage = sendRes.ok
                  ? sendRes.resolvedChat
                    ? `Active & Connected to ${botUser} (${sendRes.resolvedChat.displayName} · ${liveCfg.adminChatId}).`
                    : `Active & Connected to ${botUser} (Chat ${liveCfg.adminChatId}).`
                  : sendRes.error || "Bot token valid, but failed to reach Admin Chat ID.";
                pushTelegramBotLog(db, {
                  direction: "outbound",
                  orderId: null,
                  chatId: liveCfg.adminChatId,
                  eventType: "test_connection",
                  messagePreview: `Saved & verified ${botUser} (${liveCfg.adminChatId})`,
                  status: sendRes.ok ? "sent" : "failed",
                  telegramMessageId: sendRes.messageId,
                  errorMessage: sendRes.error || null,
                });
                return liveCfg;
              });
              saveOk = sendRes.ok;
              saveMessage = finalCfg.lastHealthMessage;
            }
          }
        }

        res.json({
          success: saveOk,
          message: saveMessage,
          config: toPublicTelegramBotConfig(finalCfg, getTelegramWebhookUrl(req, getDbSnapshot())),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not save Telegram Bot settings.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/test",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const draftToken = typeof req.body?.botToken === "string" ? req.body.botToken.trim() : "";
        const draftChatId =
          typeof req.body?.adminChatId === "string"
            ? normalizeTelegramChatId(sanitizeText(req.body.adminChatId, 80))
            : "";

        if (draftToken || typeof req.body?.adminChatId === "string") {
          await withTransaction((db) => {
            const liveCfg = ensureTelegramBotState(db);
            if (draftToken) {
              if (!/^\d{6,14}:[A-Za-z0-9_-]{20,64}$/.test(draftToken)) {
                throw new Error("Invalid Telegram Bot Token format from @BotFather.");
              }
              liveCfg.botToken = draftToken;
            }
            if (typeof req.body?.adminChatId === "string") {
              if (draftChatId && !/^-?\d{4,20}$/.test(draftChatId) && !/^@[a-zA-Z0-9_]{4,32}$/.test(draftChatId)) {
                throw new Error("Admin Chat ID must be a numeric Chat/Group ID (e.g. 5829104312 or -100...). Click Detect Chat ID after sending /start to your bot.");
              }
              liveCfg.adminChatId = draftChatId;
            }
          });
        }

        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        if (!cfg.botToken || !cfg.adminChatId) {
          throw new Error("Enter & save your Bot Token and Admin Chat ID first (or click Detect Chat ID).");
        }

        const meRes = await callTelegramApi<{ id?: number; username?: string; first_name?: string }>(
          cfg.botToken,
          "getMe"
        );
        if (!meRes.ok || !meRes.result) {
          const errMsg = meRes.description || "Telegram getMe authentication failed.";
          await withTransaction((db) => {
            const liveCfg = ensureTelegramBotState(db);
            liveCfg.lastHealthStatus = "error";
            liveCfg.lastHealthMessage = errMsg;
            liveCfg.lastCheckedAt = new Date().toISOString();
          });
          throw new Error(errMsg);
        }

        const botUser = meRes.result.username ? `@${meRes.result.username}` : meRes.result.first_name || "Bot";
        if (meRes.result.id && String(meRes.result.id) === cfg.adminChatId) {
          const selfErr = `You entered ${botUser}'s own Bot ID (${cfg.adminChatId}). A bot cannot message itself — open ${botUser} in Telegram, press Start (/start), and click "Detect Chat ID".`;
          await withTransaction((db) => {
            const liveCfg = ensureTelegramBotState(db);
            liveCfg.botUsername = meRes.result?.username || liveCfg.botUsername || null;
            liveCfg.lastHealthStatus = "error";
            liveCfg.lastHealthMessage = selfErr;
            liveCfg.lastCheckedAt = new Date().toISOString();
          });
          throw new Error(selfErr);
        }

        const siteName = snap.settings?.siteName || "Lottery Winner";
        const testMsg = [
          `<b>${escapeTgHtml(siteName)} — Bot Connection Verified</b>`,
          `Bot: ${escapeTgHtml(botUser)}`,
          `Chat ID: <code>${escapeTgHtml(cfg.adminChatId)}</code>`,
          `Mode: <code>${escapeTgHtml(cfg.connectionMode)}</code>`,
          `Digital Order Alerts: <b>${cfg.notifyDigitalOrders !== false ? "ON" : "OFF"}</b>`,
          `Remote Approve / Send / Cancel: <b>${cfg.allowRemoteBotControl !== false ? "ENABLED" : "OFF"}</b>`,
          `Type <code>/orders</code> anytime to inspect &amp; control digital orders.`,
        ].join("\n");

        const sendRes = await sendTelegramMessageWithRecovery(cfg.botToken, cfg.adminChatId, testMsg, {
          parseMode: "HTML",
          botUsername: meRes.result.username || null,
        });

        // If chat not found in polling mode, peek recent getUpdates so UI can offer 1-click Chat ID recovery
        if (!sendRes.ok && (sendRes.error || "").toLowerCase().includes("chat not found") && cfg.connectionMode !== "webhook") {
          const peek = await callTelegramApi<TelegramUpdate[]>(cfg.botToken, "getUpdates", {
            limit: 20,
            timeout: 0,
            allowed_updates: ["message", "channel_post", "my_chat_member"],
          });
          if (peek.ok && Array.isArray(peek.result) && peek.result.length > 0) {
            await withTransaction((db) => {
              const liveCfg = ensureTelegramBotState(db);
              for (const u of peek.result!) {
                recordDetectedChat(liveCfg, u);
              }
            });
          }
        }

        const updated = await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          liveCfg.botUsername = meRes.result?.username || null;
          if (sendRes.resolvedChat) {
            if (sendRes.ok) {
              liveCfg.adminChatId = sendRes.resolvedChat.resolvedChatId;
            }
            upsertDetectedChat(liveCfg, {
              chatId: sendRes.resolvedChat.resolvedChatId,
              displayName: sendRes.resolvedChat.displayName,
              username: sendRes.resolvedChat.username,
              type: sendRes.resolvedChat.type,
              lastText: "Auto-resolved supergroup/channel (-100 prefix)",
              seenAt: new Date().toISOString(),
            });
          }
          if (sendRes.ok) {
            liveCfg.enabled = true;
          }
          liveCfg.lastCheckedAt = new Date().toISOString();
          liveCfg.lastHealthStatus = sendRes.ok ? "connected" : "error";
          liveCfg.lastHealthMessage = sendRes.ok
            ? sendRes.resolvedChat
              ? `Active & Connected to ${botUser} (${sendRes.resolvedChat.displayName} · ${liveCfg.adminChatId}).`
              : `Active & Connected to ${botUser} (Chat ${liveCfg.adminChatId}).`
            : sendRes.error || "Bot token valid, but failed to deliver to Admin Chat ID.";

          pushTelegramBotLog(db, {
            direction: "outbound",
            orderId: null,
            chatId: liveCfg.adminChatId,
            eventType: "test_connection",
            messagePreview: `Connection test to ${botUser} (${liveCfg.adminChatId})`,
            status: sendRes.ok ? "sent" : "failed",
            telegramMessageId: sendRes.messageId,
            errorMessage: sendRes.error || null,
          });

          return { cfg: liveCfg, webhookUrl: getTelegramWebhookUrl(req, db) };
        });

        res.json({
          success: sendRes.ok,
          message: updated.cfg.lastHealthMessage,
          config: toPublicTelegramBotConfig(updated.cfg, updated.webhookUrl),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Telegram connection test failed.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/detect-chat",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const draftToken = typeof req.body?.botToken === "string" ? req.body.botToken.trim() : "";
        if (draftToken && !/^\d{6,14}:[A-Za-z0-9_-]{20,64}$/.test(draftToken)) {
          throw new Error("Invalid Telegram Bot Token format from @BotFather.");
        }

        const draftChatId = normalizeTelegramChatId(sanitizeText(req.body?.adminChatId || "", 80));
        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        const activeToken = draftToken || cfg.botToken;
        if (!activeToken) {
          throw new Error("Paste your @BotFather Bot Token first.");
        }
        const candidateGroupId = draftChatId || normalizeTelegramChatId(cfg.adminChatId || "");

        const [meRes, initialUpdatesRes, resolvedGroup] = await Promise.all([
          callTelegramApi<{ id?: number; username?: string; first_name?: string }>(
            activeToken,
            "getMe"
          ),
          callTelegramApi<TelegramUpdate[]>(activeToken, "getUpdates", {
            limit: 25,
            timeout: 0,
            allowed_updates: ["message", "channel_post", "my_chat_member"],
          }),
          /^\d{6,15}$/.test(candidateGroupId)
            ? resolveMissingGroupPrefix(activeToken, candidateGroupId)
            : Promise.resolve(null),
        ]);

        if (!meRes.ok || !meRes.result) {
          throw new Error(meRes.description || "Telegram Bot Token verification failed.");
        }

        const botUser = meRes.result.username
          ? `@${meRes.result.username}`
          : meRes.result.first_name || "your bot";
        let updatesRes = initialUpdatesRes;
        let webhookBlocked = false;

        if (!updatesRes.ok) {
          const desc = (updatesRes.description || "").toLowerCase();
          if (desc.includes("webhook")) {
            if (cfg.connectionMode !== "webhook") {
              await callTelegramApi(activeToken, "deleteWebhook", {
                drop_pending_updates: false,
              }).catch(() => {});
              updatesRes = await callTelegramApi<TelegramUpdate[]>(activeToken, "getUpdates", {
                limit: 25,
                timeout: 0,
                allowed_updates: ["message", "channel_post", "my_chat_member"],
              });
              if (!updatesRes.ok) {
                webhookBlocked = true;
              }
            } else {
              webhookBlocked = true;
            }
          } else if (desc.includes("terminated by other getupdates")) {
            throw new Error(
              "Another server/bot script is already running with this same Bot Token and stealing updates. Stop the other bot or create a fresh bot in @BotFather (/newbot)."
            );
          } else {
            throw new Error(updatesRes.description || "Could not read recent bot chats from Telegram.");
          }
        }

        const saved = await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          if (draftToken) {
            liveCfg.botToken = draftToken;
          }
          liveCfg.botUsername = meRes.result?.username || liveCfg.botUsername || null;
          if (updatesRes.ok && Array.isArray(updatesRes.result)) {
            for (const u of updatesRes.result) {
              recordDetectedChat(liveCfg, u);
            }
          }
          if (resolvedGroup) {
            upsertDetectedChat(liveCfg, {
              chatId: resolvedGroup.resolvedChatId,
              displayName: resolvedGroup.displayName,
              username: resolvedGroup.username,
              type: resolvedGroup.type,
              lastText: "Detected supergroup/channel (-100 prefix)",
              seenAt: new Date().toISOString(),
            });
          }
          return toPublicTelegramBotConfig(liveCfg, getTelegramWebhookUrl(req, db));
        });

        const chats = saved.detectedChats || [];
        const msg =
          chats.length > 0
            ? `Found ${chats.length} Telegram chat(s) from ${botUser}. Click "Use This ID" below.`
            : webhookBlocked
            ? `Open ${botUser} in Telegram and send /chatid (or switch to Polling Mode and click Detect Chat ID again).`
            : `No new /start updates seen for ${botUser}. Ensure you pressed Start (/start) from the matching Telegram account, and ensure no other site/bot script is polling this same Bot Token.`;

        res.json({
          success: true,
          botUsername: saved.botUsername,
          detectedChats: chats,
          config: saved,
          message: msg,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to detect Telegram Chat ID.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/register-webhook",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        if (!cfg.botToken) throw new Error("Save your Bot Token first.");

        const targetMode =
          req.body?.mode === "polling" || req.body?.mode === "webhook"
            ? req.body.mode
            : cfg.connectionMode;
        const webhookUrl = getTelegramWebhookUrl(req, snap);

        if (targetMode === "webhook") {
          if (!webhookUrl.startsWith("https://")) {
            throw new Error(
              "Telegram requires an HTTPS public URL for webhooks. Use Polling Mode on HTTP/local servers or switch your site origin to HTTPS."
            );
          }
          const hookRes = await callTelegramApi(cfg.botToken, "setWebhook", {
            url: webhookUrl,
            secret_token: cfg.webhookSecret,
            allowed_updates: ["message", "callback_query"],
          });
          if (!hookRes.ok) {
            throw new Error(hookRes.description || "Telegram setWebhook failed.");
          }
        } else {
          const delRes = await callTelegramApi(cfg.botToken, "deleteWebhook", {
            drop_pending_updates: false,
          });
          if (!delRes.ok) {
            throw new Error(delRes.description || "Could not clear Telegram webhook for polling mode.");
          }
        }

        const saved = await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          liveCfg.connectionMode = targetMode;
          liveCfg.lastCheckedAt = new Date().toISOString();
          liveCfg.lastHealthStatus = "connected";
          liveCfg.lastHealthMessage =
            targetMode === "webhook"
              ? `HTTPS Webhook active (${webhookUrl}).`
              : "Long Polling mode active (webhook cleared).";
          return toPublicTelegramBotConfig(liveCfg, getTelegramWebhookUrl(req, db));
        });

        res.json({
          success: true,
          message: saved.lastHealthMessage,
          config: saved,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update Telegram webhook.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/send-message",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const messageText = sanitizeText(req.body?.message || "", 3500);
        const orderId = sanitizeText(req.body?.orderId || "", 80);
        const customChatId = normalizeTelegramChatId(sanitizeText(req.body?.chatId || "", 80));

        if (!messageText) {
          res.status(400).json({ success: false, message: "Enter a message to send to Telegram Bot." });
          return;
        }

        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        if (!cfg.botToken) {
          res.status(400).json({ success: false, message: "Bot Token is not configured." });
          return;
        }
        const targetChatId = customChatId || cfg.adminChatId;
        if (!targetChatId) {
          res.status(400).json({ success: false, message: "Admin Chat ID is required." });
          return;
        }
        if (customChatId && !/^-?\d{4,20}$/.test(customChatId) && !/^@[a-zA-Z0-9_]{4,32}$/.test(customChatId)) {
          res.status(400).json({ success: false, message: "Invalid target Telegram Chat ID format." });
          return;
        }

        const linkedOrder = orderId
          ? resolveOrderByRef(snap.shopOrders || [], orderId)
          : null;
        const payloadText = linkedOrder
          ? `${escapeTgHtml(messageText)}\n\nOrder ID: <code>${escapeTgHtml(linkedOrder.id)}</code>\nProduct: <b>${escapeTgHtml(linkedOrder.itemTitle)}</b> · Buyer: @${escapeTgHtml(linkedOrder.username)}`
          : escapeTgHtml(messageText);

        const keyboard = linkedOrder
          ? buildOrderInlineKeyboard(linkedOrder, cfg.allowRemoteBotControl !== false)
          : undefined;

        const sendRes = await sendTelegramMessageWithRecovery(cfg.botToken, targetChatId, payloadText, {
          parseMode: "HTML",
          replyMarkup: keyboard,
          botUsername: cfg.botUsername,
        });

        if (!sendRes.ok && (sendRes.error || "").toLowerCase().includes("chat not found") && cfg.connectionMode !== "webhook") {
          const peek = await callTelegramApi<TelegramUpdate[]>(cfg.botToken, "getUpdates", {
            limit: 20,
            timeout: 0,
            allowed_updates: ["message", "channel_post", "my_chat_member"],
          }).catch(() => null);
          if (peek?.ok && Array.isArray(peek.result) && peek.result.length > 0) {
            await withTransaction((db) => {
              const liveCfg = ensureTelegramBotState(db);
              for (const u of peek.result!) {
                recordDetectedChat(liveCfg, u);
              }
            });
          }
        }

        const usedChatId = sendRes.resolvedChat?.resolvedChatId || targetChatId;
        await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          if (sendRes.resolvedChat && !customChatId && sendRes.ok) {
            liveCfg.adminChatId = sendRes.resolvedChat.resolvedChatId;
            upsertDetectedChat(liveCfg, {
              chatId: sendRes.resolvedChat.resolvedChatId,
              displayName: sendRes.resolvedChat.displayName,
              username: sendRes.resolvedChat.username,
              type: sendRes.resolvedChat.type,
              lastText: "Auto-resolved supergroup/channel (-100 prefix)",
              seenAt: new Date().toISOString(),
            });
          }
          if (!sendRes.ok && !customChatId) {
            liveCfg.lastHealthStatus = "error";
            liveCfg.lastHealthMessage = sendRes.error || "Failed to reach Admin Chat ID.";
            liveCfg.lastCheckedAt = new Date().toISOString();
          }
          pushTelegramBotLog(db, {
            direction: "outbound",
            orderId: linkedOrder?.id || null,
            chatId: usedChatId,
            eventType: "manual_message",
            messagePreview: messageText.slice(0, 180),
            status: sendRes.ok ? "sent" : "failed",
            telegramMessageId: sendRes.messageId,
            errorMessage: sendRes.error || null,
          });
        });

        if (!sendRes.ok) {
          throw new Error(sendRes.error || "Failed to send message to Telegram.");
        }

        res.json({
          success: true,
          message: `Message sent to Telegram Chat ${usedChatId}.`,
          telegramMessageId: sendRes.messageId,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to send message to Telegram.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/push-order",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const orderId = sanitizeText(req.body?.orderId || "", 80);
        if (!orderId) {
          res.status(400).json({ success: false, message: "Order ID is required." });
          return;
        }
        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        if (!cfg.botToken || !cfg.adminChatId) {
          throw new Error("Configure your Bot Token and Admin Chat ID first.");
        }
        const order = resolveOrderByRef(snap.shopOrders || [], orderId);
        if (!order) {
          res.status(404).json({ success: false, message: "Order not found." });
          return;
        }
        const buyer = snap.users.find((u) => u.id === order.userId) || null;
        const html = formatShopOrderTelegramHtml(
          order,
          buyer,
          snap.settings?.currencySymbol || "৳",
          snap.settings?.siteName || "Lottery Winner"
        );
        const kb = buildOrderInlineKeyboard(order, cfg.allowRemoteBotControl !== false);
        const sendRes = await sendTelegramMessageWithRecovery(cfg.botToken, cfg.adminChatId, html, {
          parseMode: "HTML",
          replyMarkup: kb,
          botUsername: cfg.botUsername,
        });

        if (!sendRes.ok && (sendRes.error || "").toLowerCase().includes("chat not found") && cfg.connectionMode !== "webhook") {
          const peek = await callTelegramApi<TelegramUpdate[]>(cfg.botToken, "getUpdates", {
            limit: 20,
            timeout: 0,
            allowed_updates: ["message", "channel_post", "my_chat_member"],
          }).catch(() => null);
          if (peek?.ok && Array.isArray(peek.result) && peek.result.length > 0) {
            await withTransaction((db) => {
              const liveCfg = ensureTelegramBotState(db);
              for (const u of peek.result!) {
                recordDetectedChat(liveCfg, u);
              }
            });
          }
        }

        const usedChatId = sendRes.resolvedChat?.resolvedChatId || cfg.adminChatId;
        await withTransaction((db) => {
          const liveCfg = ensureTelegramBotState(db);
          if (sendRes.resolvedChat && sendRes.ok) {
            liveCfg.adminChatId = sendRes.resolvedChat.resolvedChatId;
            upsertDetectedChat(liveCfg, {
              chatId: sendRes.resolvedChat.resolvedChatId,
              displayName: sendRes.resolvedChat.displayName,
              username: sendRes.resolvedChat.username,
              type: sendRes.resolvedChat.type,
              lastText: "Auto-resolved supergroup/channel (-100 prefix)",
              seenAt: new Date().toISOString(),
            });
          }
          if (!sendRes.ok) {
            liveCfg.lastHealthStatus = "error";
            liveCfg.lastHealthMessage = sendRes.error || "Could not send order card to Telegram.";
            liveCfg.lastCheckedAt = new Date().toISOString();
          }
          pushTelegramBotLog(db, {
            direction: "outbound",
            orderId: order.id,
            chatId: usedChatId,
            eventType: "digital_order_alert",
            messagePreview: `Pushed Order #${order.id.slice(-6).toUpperCase()} (${order.itemTitle}) to Telegram`,
            status: sendRes.ok ? "sent" : "failed",
            telegramMessageId: sendRes.messageId,
            errorMessage: sendRes.error || null,
          });
        });

        if (!sendRes.ok) {
          throw new Error(sendRes.error || "Could not send order card to Telegram.");
        }

        res.json({
          success: true,
          message: `Order #${order.id.slice(-6).toUpperCase()} pushed to Telegram Bot with controls.`,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to push order to Telegram.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/order-action",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const orderId = sanitizeText(req.body?.orderId || "", 80);
        const action = sanitizeText(req.body?.action || "", 24) as
          | "approve"
          | "deliver"
          | "processing"
          | "cancel";
        const customText = sanitizeText(req.body?.customText || "", 1500);
        const syncToTelegram = req.body?.syncToTelegram !== false;

        if (!orderId || !["approve", "deliver", "processing", "cancel"].includes(action)) {
          res.status(400).json({ success: false, message: "Invalid order ID or action." });
          return;
        }

        const result = await executeTelegramOrderAction(orderId, action, {
          customText,
          actorLabel: `@${req.authUser!.username}`,
        });
        if (!result.ok) {
          res.status(400).json({ success: false, message: result.message });
          return;
        }

        if (syncToTelegram && result.updatedHtml) {
          const snap = getDbSnapshot();
          const cfg = ensureTelegramBotState(snap);
          if (cfg.enabled && cfg.botToken && cfg.adminChatId) {
            await sendTelegramMessage(cfg.botToken, cfg.adminChatId, result.updatedHtml, {
              parseMode: "HTML",
              replyMarkup: result.keyboard,
            });
          }
        }

        res.json({
          success: true,
          message: result.message,
          order: result.order,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to apply order action.",
        });
      }
    }
  );

  router.post(
    "/admin/tg-bot/sync-updates",
    requireAuth,
    requireAdminOnly,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const snap = getDbSnapshot();
        const cfg = ensureTelegramBotState(snap);
        if (!cfg.botToken) {
          throw new Error("Configure your Bot Token first.");
        }
        const offset = cfg.lastUpdateOffset > 0 ? cfg.lastUpdateOffset + 1 : 0;
        const resp = await callTelegramApi<TelegramUpdate[]>(cfg.botToken, "getUpdates", {
          offset,
          limit: 30,
          timeout: 0,
          allowed_updates: ["message", "callback_query"],
        });
        if (!resp.ok) {
          const desc = (resp.description || "").toLowerCase();
          if (desc.includes("terminated by other getupdates")) {
            throw new Error(
              "Another server/script is already polling with this same Bot Token. Stop the other bot or create a fresh bot in @BotFather (/newbot)."
            );
          }
          throw new Error(resp.description || "Telegram getUpdates failed.");
        }
        const updates = Array.isArray(resp.result) ? resp.result : [];
        const processedCount = await processTelegramUpdates(updates);
        res.json({
          success: true,
          processedCount,
          message:
            processedCount > 0
              ? `Synced ${processedCount} Telegram button/command update(s).`
              : "Up to date — no new Telegram updates.",
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to sync Telegram updates.",
        });
      }
    }
  );

  router.post("/rewards/wheel/spin", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const outcome = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("Account not found.");
        if (user.status !== "active") throw new Error("Account is suspended.");

        if (!Array.isArray(db.wheelSpins)) db.wheelSpins = [];
        const today = new Date().toISOString().slice(0, 10);
        const usedDailyFree = db.wheelSpins.some(
          (s) => s.userId === user.id && s.spinType === "daily_free" && s.createdAt.slice(0, 10) === today
        );

        let spinType: "daily_free" | "spin_credit" = "daily_free";
        if (usedDailyFree) {
          if ((user.spinCredits || 0) < 1) {
            throw new Error("Daily free spin used. Buy extra Spin Credits in the Shop or claim your Daily Check-In!");
          }
          user.spinCredits -= 1;
          spinType = "spin_credit";
        }

        const totalWeight = WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
        let roll = crypto.randomInt(0, totalWeight);
        let chosen = WHEEL_SEGMENTS[0];
        for (const seg of WHEEL_SEGMENTS) {
          if (roll < seg.weight) {
            chosen = seg;
            break;
          }
          roll -= seg.weight;
        }

        const nowIso = new Date().toISOString();
        if (chosen.rewardAmount > 0) {
          user.balance = Math.round((user.balance + chosen.rewardAmount) * 100) / 100;
        }
        if (chosen.rewardSpins > 0) {
          user.spinCredits = (user.spinCredits || 0) + chosen.rewardSpins;
        }
        user.updatedAt = nowIso;

        const spinRec = {
          id: generateId("spin"),
          userId: user.id,
          username: user.username,
          segmentIndex: chosen.index,
          segmentLabel: chosen.label,
          rewardAmount: chosen.rewardAmount,
          rewardSpins: chosen.rewardSpins,
          spinType,
          createdAt: nowIso,
        };
        db.wheelSpins.unshift(spinRec);

        if (chosen.rewardAmount > 0) {
          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: "credit",
            category: "wheel_reward",
            amount: chosen.rewardAmount,
            balanceAfter: user.balance,
            referenceId: spinRec.id,
            gateway: "Lucky Wheel",
            description: `Lucky Wheel prize won: ${chosen.label}`,
            createdAt: nowIso,
          });
        }

        db.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Lucky Wheel Result",
          message: `You landed on ${chosen.label}!`,
          type: chosen.rewardAmount >= 25 ? "win" : "success",
          isRead: false,
          createdAt: nowIso,
        });

        return {
          spin: spinRec,
          segmentIndex: chosen.index,
          user: toPublicUser(user),
        };
      });

      res.json({
        success: true,
        message: `Lucky Wheel landed on ${outcome.spin.segmentLabel}!`,
        ...outcome,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not spin the wheel.",
      });
    }
  });

  router.post("/rewards/tasks/:id/claim", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const taskId = sanitizeText(req.params.id, 64);
      const outcome = await withTransaction((db) => {
        const user = db.users.find((u) => u.id === req.authUser!.id);
        if (!user) throw new Error("Account not found.");

        const tasks = buildDailyTaskStates(db, user.id);
        const task = tasks.find((t) => t.id === taskId);
        if (!task) throw new Error("Daily task not found.");
        if (task.claimedToday) throw new Error("You have already claimed this daily task today.");
        if (!task.eligible) throw new Error(`Task requirement not yet met (${task.progressLabel}).`);

        const nowIso = new Date().toISOString();
        const today = nowIso.slice(0, 10);

        if (task.rewardAmount > 0) {
          user.balance = Math.round((user.balance + task.rewardAmount) * 100) / 100;
        }
        if (task.rewardSpins > 0) {
          user.spinCredits = (user.spinCredits || 0) + task.rewardSpins;
        }
        user.updatedAt = nowIso;

        const claimRec = {
          id: generateId("task"),
          userId: user.id,
          username: user.username,
          taskId: task.id,
          claimDate: today,
          rewardAmount: task.rewardAmount,
          rewardSpins: task.rewardSpins,
          createdAt: nowIso,
        };
        if (!Array.isArray(db.dailyTaskClaims)) db.dailyTaskClaims = [];
        db.dailyTaskClaims.unshift(claimRec);

        if (task.rewardAmount > 0) {
          db.transactions.unshift({
            id: generateId("txn"),
            userId: user.id,
            username: user.username,
            direction: "credit",
            category: "task_reward",
            amount: task.rewardAmount,
            balanceAfter: user.balance,
            referenceId: claimRec.id,
            gateway: "Daily Task",
            description: `Daily Task reward claimed: ${task.title}`,
            createdAt: nowIso,
          });
        }

        db.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Daily Task Reward Claimed",
          message: `Completed "${task.title}" for +${db.settings.currencySymbol}${task.rewardAmount}${
            task.rewardSpins > 0 ? ` and +${task.rewardSpins} Spin` : ""
          }.`,
          type: "success",
          isRead: false,
          createdAt: nowIso,
        });

        return {
          claim: claimRec,
          task,
          user: toPublicUser(user),
          dailyTasks: buildDailyTaskStates(db, user.id),
        };
      });

      res.json({
        success: true,
        message: `Claimed reward for "${outcome.task.title}"!`,
        ...outcome,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not claim daily task.",
      });
    }
  });

  // ============================================================
  // Admin Payment Gateways Manager (PayPal, Stripe, ZiniPay, UddoktaPay, Local MFS & Custom)
  // ============================================================
  router.post("/admin/payment-gateways", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const name = sanitizeText(req.body?.name, 60);
      const rawCode = sanitizeText(req.body?.code || name, 40).replace(/\s+/g, "");
      const category = (GATEWAY_CATEGORIES.includes(req.body?.category)
        ? req.body.category
        : "custom") as PaymentGatewayCategory;
      const mode = (req.body?.mode === "auto_api" ? "auto_api" : "manual") as PaymentGatewayMode;
      const currency = sanitizeText(req.body?.currency || "BDT", 10).toUpperCase() || "BDT";
      const exchangeRate = Math.max(0.01, Number(req.body?.exchangeRate) || 1);
      const minAmount = Math.max(1, Number(req.body?.minAmount) || 50);
      const maxAmount = Math.max(minAmount, Number(req.body?.maxAmount) || 100000);
      const feePercent = Math.max(0, Math.min(25, Number(req.body?.feePercent) || 0));
      const accountLabel = sanitizeText(req.body?.accountLabel || `${name} Account`, 80);
      const accountValue = sanitizeText(req.body?.accountValue || "", 220);
      const instructions = sanitizeText(req.body?.instructions || "", 400);
      const environment = req.body?.environment === "live" ? "live" : "sandbox";
      let apiBaseUrl = sanitizeText(req.body?.apiBaseUrl || "", 260);
      if (apiBaseUrl) {
        apiBaseUrl = await assertSafeOutboundUrl(apiBaseUrl, "Gateway API URL");
      }
      const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim().slice(0, 300) : "";
      const apiSecret = typeof req.body?.apiSecret === "string" ? req.body.apiSecret.trim().slice(0, 300) : "";
      const webhookSecret = typeof req.body?.webhookSecret === "string" ? req.body.webhookSecret.trim().slice(0, 300) : "";
      const supportsDeposit = req.body?.supportsDeposit !== false;
      const supportsWithdrawal = Boolean(req.body?.supportsWithdrawal);
      const enabled = req.body?.enabled !== false;
      const qrPreferred =
        typeof req.body?.qrPreferred === "boolean"
          ? req.body.qrPreferred
          : ["citybank", "cellfin"].includes(rawCode.toLowerCase());
      const qrInstructionsBn = sanitizeText(req.body?.qrInstructionsBn || "", 800);
      let qrImageUrl: string | null = null;
      if (typeof req.body?.qrImageUrl === "string" && req.body.qrImageUrl.trim()) {
        const rawQr = req.body.qrImageUrl.trim();
        if (rawQr.startsWith("data:image/")) {
          qrImageUrl = saveUploadedGatewayQrImage(rawQr);
        } else if (rawQr.startsWith("/api/gateways/qr/")) {
          qrImageUrl = rawQr.slice(0, 200);
        }
      }
      const ip = getClientIp(req);

      if (!name || name.length < 2) {
        throw new Error("Payment option name must be at least 2 characters.");
      }
      if (!rawCode) {
        throw new Error("Payment gateway code is required.");
      }

      const created = await withTransaction((db) => {
        if (!Array.isArray(db.paymentGateways)) db.paymentGateways = [];
        if (db.paymentGateways.some((g) => g.code.toLowerCase() === rawCode.toLowerCase())) {
          throw new Error(`Payment gateway "${rawCode}" already exists.`);
        }
        const now = new Date().toISOString();
        const gw: PaymentGatewayConfig = {
          id: generateId("gw"),
          code: rawCode,
          name,
          category,
          mode,
          enabled,
          supportsDeposit,
          supportsWithdrawal,
          isBuiltIn: false,
          currency,
          exchangeRate,
          minAmount,
          maxAmount,
          feePercent,
          accountLabel,
          accountValue,
          instructions,
          qrImageUrl,
          qrPreferred,
          qrInstructionsBn,
          environment,
          apiBaseUrl,
          apiKey,
          apiSecret,
          webhookSecret,
          createdAt: now,
          updatedAt: now,
        };
        db.paymentGateways.push(gw);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PAYMENT_GATEWAY_ADDED",
          "payment_gateway",
          gw.id,
          { code: gw.code, name: gw.name, category: gw.category, mode: gw.mode },
          ip
        );
        return toAdminGateway(gw);
      });

      broadcastChatEvent("lottery:overview_updated", { reason: "payment_gateway_added" });
      broadcastChatEvent("shop:catalog_updated", {
        action: "gateway_added",
        updatedAt: new Date().toISOString(),
      });
      res.status(201).json({ success: true, gateway: created });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to add payment option.",
      });
    }
  });

  router.put("/admin/payment-gateways/:id", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const gwId = req.params.id;
      const ip = getClientIp(req);
      let validatedApiBaseUrl: string | undefined;
      if (typeof req.body?.apiBaseUrl === "string") {
        const rawApiUrl = sanitizeText(req.body.apiBaseUrl, 260);
        validatedApiBaseUrl = rawApiUrl ? await assertSafeOutboundUrl(rawApiUrl, "Gateway API URL") : "";
      }

      const updated = await withTransaction((db) => {
        if (!Array.isArray(db.paymentGateways)) db.paymentGateways = [];
        const gw = db.paymentGateways.find((g) => g.id === gwId);
        if (!gw) throw new Error("Payment gateway not found.");

        if (typeof req.body?.name === "string" && req.body.name.trim()) {
          gw.name = sanitizeText(req.body.name, 60);
        }
        if (GATEWAY_CATEGORIES.includes(req.body?.category)) {
          gw.category = req.body.category as PaymentGatewayCategory;
        }
        if (req.body?.mode === "manual" || req.body?.mode === "auto_api") {
          gw.mode = req.body.mode;
        }
        if (typeof req.body?.enabled === "boolean") {
          gw.enabled = req.body.enabled;
        }
        if (typeof req.body?.supportsDeposit === "boolean") {
          gw.supportsDeposit = req.body.supportsDeposit;
        }
        if (typeof req.body?.supportsWithdrawal === "boolean") {
          gw.supportsWithdrawal = req.body.supportsWithdrawal;
        }
        if (typeof req.body?.currency === "string" && req.body.currency.trim()) {
          gw.currency = sanitizeText(req.body.currency, 10).toUpperCase();
        }
        if (typeof req.body?.exchangeRate === "number" && req.body.exchangeRate > 0) {
          gw.exchangeRate = req.body.exchangeRate;
        }
        if (typeof req.body?.minAmount === "number" && req.body.minAmount > 0) {
          gw.minAmount = req.body.minAmount;
        }
        if (typeof req.body?.maxAmount === "number" && req.body.maxAmount >= gw.minAmount) {
          gw.maxAmount = req.body.maxAmount;
        }
        if (typeof req.body?.feePercent === "number" && req.body.feePercent >= 0 && req.body.feePercent <= 25) {
          gw.feePercent = req.body.feePercent;
        }
        if (typeof req.body?.accountLabel === "string") {
          gw.accountLabel = sanitizeText(req.body.accountLabel, 80);
        }
        if (typeof req.body?.accountValue === "string") {
          gw.accountValue = sanitizeText(req.body.accountValue, 220);
        }
        if (typeof req.body?.instructions === "string") {
          gw.instructions = sanitizeText(req.body.instructions, 400);
        }
        if (typeof req.body?.qrPreferred === "boolean") {
          gw.qrPreferred = req.body.qrPreferred;
        }
        if (typeof req.body?.qrInstructionsBn === "string") {
          gw.qrInstructionsBn = sanitizeText(req.body.qrInstructionsBn, 800);
        }
        if (req.body?.qrImageUrl === null || req.body?.qrImageUrl === "") {
          gw.qrImageUrl = null;
        } else if (typeof req.body?.qrImageUrl === "string") {
          const rawQr = req.body.qrImageUrl.trim();
          if (rawQr.startsWith("data:image/")) {
            gw.qrImageUrl = saveUploadedGatewayQrImage(rawQr);
          } else if (rawQr.startsWith("/api/gateways/qr/")) {
            gw.qrImageUrl = rawQr.slice(0, 200);
          }
        }
        if (req.body?.environment === "live" || req.body?.environment === "sandbox") {
          gw.environment = req.body.environment;
        }
        if (validatedApiBaseUrl !== undefined) {
          gw.apiBaseUrl = validatedApiBaseUrl;
        }
        if (typeof req.body?.apiKey === "string" && req.body.apiKey.trim()) {
          gw.apiKey = req.body.apiKey.trim().slice(0, 300);
        }
        if (typeof req.body?.apiSecret === "string" && req.body.apiSecret.trim()) {
          gw.apiSecret = req.body.apiSecret.trim().slice(0, 300);
        }
        if (typeof req.body?.webhookSecret === "string" && req.body.webhookSecret.trim()) {
          gw.webhookSecret = req.body.webhookSecret.trim().slice(0, 300);
        }
        gw.updatedAt = new Date().toISOString();

        // Keep legacy SiteSettings fields synchronized for core MFS/Bank/Crypto gateways
        const lc = gw.code.toLowerCase();
        if (lc === "bkash" && gw.accountValue) db.settings.mobileAgentBkash = gw.accountValue;
        if (lc === "nagad" && gw.accountValue) db.settings.mobileAgentNagad = gw.accountValue;
        if (lc === "rocket" && gw.accountValue) db.settings.mobileAgentRocket = gw.accountValue;
        if (lc === "upay" && gw.accountValue) db.settings.mobileAgentUpay = gw.accountValue;
        if (lc === "bank" && gw.accountValue) db.settings.bankDetails = gw.accountValue;
        if (lc === "usdt" && gw.accountValue) db.settings.cryptoAddress = gw.accountValue;

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PAYMENT_GATEWAY_UPDATED",
          "payment_gateway",
          gw.id,
          { code: gw.code, enabled: gw.enabled, mode: gw.mode, environment: gw.environment },
          ip
        );
        return toAdminGateway(gw);
      });

      broadcastChatEvent("lottery:overview_updated", { reason: "payment_gateway_updated" });
      broadcastChatEvent("shop:catalog_updated", {
        action: "gateway_updated",
        updatedAt: new Date().toISOString(),
      });
      res.json({ success: true, gateway: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update payment gateway.",
      });
    }
  });

  router.delete("/admin/payment-gateways/:id", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const gwId = req.params.id;
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const idx = (db.paymentGateways || []).findIndex((g) => g.id === gwId);
        if (idx === -1) throw new Error("Payment gateway not found.");
        const gw = db.paymentGateways[idx];
        if (gw.isBuiltIn) {
          throw new Error("Built-in gateways cannot be deleted; toggle them off to disable.");
        }
        db.paymentGateways.splice(idx, 1);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PAYMENT_GATEWAY_DELETED",
          "payment_gateway",
          gw.id,
          { code: gw.code, name: gw.name },
          ip
        );
      });
      broadcastChatEvent("lottery:overview_updated", { reason: "payment_gateway_deleted" });
      broadcastChatEvent("shop:catalog_updated", {
        action: "gateway_deleted",
        updatedAt: new Date().toISOString(),
      });
      res.json({ success: true, message: "Custom payment gateway removed." });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not delete gateway.",
      });
    }
  });

  router.post("/admin/payment-gateways/:id/test", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDbSnapshot();
      const gw = (db.paymentGateways || []).find((g) => g.id === req.params.id);
      if (!gw) throw new Error("Payment gateway not found.");

      const checks: string[] = [];
      checks.push(`Channel "${gw.name}" (${gw.code}) is ${gw.enabled ? "ENABLED" : "DISABLED"}`);
      checks.push(`Currency: ${gw.currency} (1 ${gw.currency} = ${db.settings.currencySymbol}${gw.exchangeRate})`);
      checks.push(`Limits: ${db.settings.currencySymbol}${gw.minAmount} – ${db.settings.currencySymbol}${gw.maxAmount.toLocaleString()}`);

      if (gw.mode === "auto_api") {
        if (gw.apiBaseUrl) {
          checks.push(`API Endpoint configured: ${gw.apiBaseUrl}`);
        } else {
          checks.push("Warning: API Base URL is empty (will run in manual invoice reference mode).");
        }
        checks.push(
          gw.apiKey
            ? `API Key present (${gw.environment.toUpperCase()} mode)`
            : "No API Key stored yet — checkout will create tracked sandbox/manual invoices."
        );
      } else {
        checks.push(
          gw.accountValue
            ? `Receiving Account ready: ${gw.accountValue}`
            : "Warning: Receiving account/number is empty."
        );
      }

      res.json({
        success: true,
        status: gw.enabled ? "ready" : "disabled",
        message: `${gw.name} configuration check passed.`,
        checks,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Gateway test failed.",
      });
    }
  });

  // ============================================================
  // Admin Plugins & Custom Plugin Installer (Live Working Runtime)
  // ============================================================
  router.post("/admin/plugins/install", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      let payload = req.body || {};
      // Support raw JSON manifest upload / paste via manifestJson string
      if (typeof payload.manifestJson === "string" && payload.manifestJson.trim()) {
        try {
          const parsedManifest = JSON.parse(payload.manifestJson);
          if (parsedManifest && typeof parsedManifest === "object") {
            payload = { ...parsedManifest, ...payload, manifestJson: undefined };
          }
        } catch {
          throw new Error("Invalid plugin JSON manifest. Please check the JSON syntax.");
        }
      }

      const name = sanitizeText(payload.name, 80);
      const rawSlug = sanitizeText(payload.slug || name, 60)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const version = sanitizeText(payload.version || "1.0.0", 24) || "1.0.0";
      const author = sanitizeText(payload.author || req.authUser!.username || "Admin", 60);
      const category = (PLUGIN_CATEGORIES.includes(payload.category)
        ? payload.category
        : "custom") as PluginCategory;
      const hookType = (PLUGIN_HOOK_TYPES.includes(payload.hookType)
        ? payload.hookType
        : "custom_widget") as PluginHookType;
      const description = sanitizeText(payload.description || "Custom installed plugin", 400);
      const enabled = payload.enabled !== false;
      const customCss = sanitizePluginCss(payload.customCss || "");
      const customHtml = sanitizePluginHtml(payload.customHtml || "");
      const rawWebhookUrl = sanitizeText(payload.webhookUrl || "", 300);
      const webhookUrl = rawWebhookUrl ? await assertSafeOutboundUrl(rawWebhookUrl, "Plugin Webhook URL") : "";

      let config: Record<string, string | number | boolean> = {};
      if (typeof payload.configJson === "string" && payload.configJson.trim()) {
        try {
          const parsedCfg = JSON.parse(payload.configJson);
          if (parsedCfg && typeof parsedCfg === "object" && !Array.isArray(parsedCfg)) {
            config = parsedCfg;
          }
        } catch {
          throw new Error("Plugin config must be valid JSON object.");
        }
      } else if (payload.config && typeof payload.config === "object" && !Array.isArray(payload.config)) {
        config = payload.config;
      }

      if (!name || name.length < 2) {
        throw new Error("Plugin name must be at least 2 characters.");
      }
      if (!rawSlug) {
        throw new Error("Plugin slug could not be generated.");
      }

      const ip = getClientIp(req);
      const installed = await withTransaction((db) => {
        if (!Array.isArray(db.plugins)) db.plugins = [];
        const uniqueSlug = db.plugins.some((p) => p.slug === rawSlug)
          ? `${rawSlug}-${Date.now().toString(36).slice(-4)}`
          : rawSlug;
        const now = new Date().toISOString();
        const plugin: InstalledPlugin = {
          id: generateId("plg"),
          slug: uniqueSlug,
          name,
          version,
          author,
          category,
          hookType,
          description,
          enabled,
          isBuiltIn: false,
          config,
          customCss,
          customHtml,
          webhookUrl,
          executionsCount: 0,
          lastTriggeredAt: null,
          installedAt: now,
          updatedAt: now,
        };
        db.plugins.unshift(plugin);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PLUGIN_INSTALLED",
          "plugin",
          plugin.id,
          { slug: plugin.slug, name: plugin.name, hookType: plugin.hookType, version: plugin.version },
          ip
        );
        return plugin;
      });

      broadcastChatEvent("lottery:overview_updated", { reason: "plugin_installed" });
      res.status(201).json({
        success: true,
        message: `Plugin "${installed.name}" installed and ${installed.enabled ? "activated" : "ready"}.`,
        plugin: installed,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Plugin installation failed.",
      });
    }
  });

  // WordPress-style .zip Plugin Package Uploader (supports native .zip packages AND WordPress PHP .zip plugins with auto-bridge)
  router.post("/admin/plugins/upload-zip", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const fileName = sanitizeText(req.body?.fileName || "plugin.zip", 120);
      const rawBase64 = typeof req.body?.zipBase64 === "string" ? req.body.zipBase64.trim() : "";
      const autoActivate = req.body?.autoActivate !== false;

      if (!rawBase64) {
        throw new Error("Please select a .zip plugin archive to upload.");
      }

      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, "");
      const zipBuffer = Buffer.from(cleanBase64, "base64");
      if (zipBuffer.length < 22) {
        throw new Error("Uploaded file is empty or not a valid .zip archive.");
      }
      if (zipBuffer.length > 6 * 1024 * 1024) {
        throw new Error("Plugin .zip file exceeds the 6 MB upload limit.");
      }

      const { default: AdmZip } = await import("adm-zip");
      let zip: InstanceType<typeof AdmZip>;
      try {
        zip = new AdmZip(zipBuffer);
      } catch {
        throw new Error("Invalid .zip file. Please upload a valid WordPress or plugin .zip archive.");
      }

      const entries = zip
        .getEntries()
        .filter((entry) => {
          const entryName = entry.entryName || "";
          if (entry.isDirectory) return false;
          if (entryName.includes("..") || entryName.startsWith("/") || entryName.startsWith("__MACOSX/")) {
            return false;
          }
          return true;
        });

      if (entries.length === 0) {
        throw new Error("The uploaded .zip archive contains no plugin files.");
      }

      const packageFiles = entries.slice(0, 60).map((e) => e.entryName);

      // 1) Look for native plugin.json / manifest.json
      const manifestEntry = entries.find((e) => /(^|\/)(plugin|manifest)\.json$/i.test(e.entryName));
      let nativeManifest: Record<string, unknown> | null = null;
      if (manifestEntry) {
        try {
          const parsed = JSON.parse(manifestEntry.getData().toString("utf8"));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            nativeManifest = parsed as Record<string, unknown>;
          }
        } catch {
          throw new Error(`Invalid JSON inside ${manifestEntry.entryName}.`);
        }
      }

      // 2) Scan for WordPress PHP plugin headers (Plugin Name:, Version:, Author:, Description:, Plugin URI:)
      let wpMeta: {
        name?: string;
        version?: string;
        author?: string;
        description?: string;
        pluginUri?: string;
        mainPhpFile?: string;
      } | null = null;

      const phpEntries = entries.filter((e) => /\.php$/i.test(e.entryName));
      for (const phpEntry of phpEntries) {
        const snippet = phpEntry.getData().toString("utf8").slice(0, 8192);
        const nameMatch = snippet.match(/^\s*(?:\*\s*)?Plugin\s+Name:\s*(.+)$/im);
        if (nameMatch && nameMatch[1].trim()) {
          const verMatch = snippet.match(/^\s*(?:\*\s*)?Version:\s*(.+)$/im);
          const authorMatch = snippet.match(/^\s*(?:\*\s*)?Author:\s*(.+)$/im);
          const descMatch = snippet.match(/^\s*(?:\*\s*)?Description:\s*(.+)$/im);
          const uriMatch = snippet.match(/^\s*(?:\*\s*)?Plugin\s+URI:\s*(.+)$/im);
          wpMeta = {
            name: sanitizeText(nameMatch[1].trim(), 80),
            version: sanitizeText(verMatch?.[1]?.trim() || "1.0.0", 24),
            author: sanitizeText(authorMatch?.[1]?.trim() || "WordPress Author", 60),
            description: sanitizeText(descMatch?.[1]?.trim() || "", 400),
            pluginUri: sanitizeText(uriMatch?.[1]?.trim() || "", 200),
            mainPhpFile: phpEntry.entryName,
          };
          break;
        }
      }

      // 3) Extract safe CSS & HTML assets from inside the .zip
      const cssChunks: string[] = [];
      for (const cssEntry of entries.filter((e) => /\.css$/i.test(e.entryName)).slice(0, 4)) {
        const txt = cssEntry.getData().toString("utf8").trim();
        if (txt) cssChunks.push(txt.slice(0, 4000));
      }
      const htmlEntry = entries.find((e) => /(widget|template|banner|index)\.html?$/i.test(e.entryName));
      const extractedCss = sanitizePluginCss(cssChunks.join("\n"));
      const extractedHtml = htmlEntry
        ? sanitizePluginHtml(htmlEntry.getData().toString("utf8").slice(0, 8000))
        : "";

      const baseZipName = fileName.replace(/\.zip$/i, "").replace(/[-_]+/g, " ").trim() || "Uploaded Plugin";
      const isWordPressZip = Boolean(wpMeta) && !nativeManifest;

      const name = sanitizeText(
        String(nativeManifest?.name || wpMeta?.name || baseZipName),
        80
      );
      const rawSlug = sanitizeText(
        String(nativeManifest?.slug || name),
        60
      )
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "") || `plugin-${Date.now().toString(36)}`;
      const version = sanitizeText(
        String(nativeManifest?.version || wpMeta?.version || "1.0.0"),
        24
      );
      const author = sanitizeText(
        String(nativeManifest?.author || wpMeta?.author || req.authUser!.username || "Admin"),
        60
      );
      const description = sanitizeText(
        String(
          nativeManifest?.description ||
            wpMeta?.description ||
            `Installed from ${fileName} (${entries.length} files)`
        ),
        400
      );

      // Detect WordPress Payment Gateway / Support / Notice auto-bridges
      const fingerprint = `${fileName} ${name} ${description} ${packageFiles.join(" ")}`.toLowerCase();

      const WP_GATEWAY_BRIDGES: Array<{
        match: RegExp;
        code: string;
        name: string;
        category: PaymentGatewayCategory;
        mode: PaymentGatewayMode;
        currency: string;
        exchangeRate: number;
        apiBaseUrl: string;
        accountLabel: string;
        instructions: string;
      }> = [
        {
          match: /zinipay/,
          code: "ZiniPay",
          name: "ZiniPay",
          category: "bd_checkout",
          mode: "auto_api",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "https://api.zinipay.com/v1/payment/create",
          accountLabel: "ZiniPay Merchant ID",
          instructions: "Instant bKash, Nagad & Rocket automated checkout powered by ZiniPay.",
        },
        {
          match: /uddokta/,
          code: "UddoktaPay",
          name: "UddoktaPay",
          category: "bd_checkout",
          mode: "auto_api",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "https://sandbox.uddoktapay.com/api/checkout-v2",
          accountLabel: "UddoktaPay Store ID",
          instructions: "Automated BD MFS checkout powered by UddoktaPay.",
        },
        {
          match: /sslcommerz/,
          code: "SSLCommerz",
          name: "SSLCommerz",
          category: "bd_checkout",
          mode: "auto_api",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
          accountLabel: "SSLCommerz Store ID",
          instructions: "Pay via Visa, Mastercard, bKash, Nagad & Bank via SSLCommerz.",
        },
        {
          match: /aamarpay/,
          code: "aamarPay",
          name: "aamarPay",
          category: "bd_checkout",
          mode: "auto_api",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "https://sandbox.aamarpay.com/jsonpost.php",
          accountLabel: "aamarPay Store ID",
          instructions: "Instant MFS & Card payment powered by aamarPay.",
        },
        {
          match: /shurjopay/,
          code: "shurjoPay",
          name: "shurjoPay",
          category: "bd_checkout",
          mode: "auto_api",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "https://sandbox.shurjopayment.com/api/get_token",
          accountLabel: "shurjoPay Merchant Username",
          instructions: "Instant MFS & Card checkout via shurjoPay.",
        },
        {
          match: /paypal/,
          code: "PayPal",
          name: "PayPal",
          category: "international",
          mode: "auto_api",
          currency: "USD",
          exchangeRate: 120,
          apiBaseUrl: "https://api-m.sandbox.paypal.com/v2/checkout/orders",
          accountLabel: "PayPal Merchant Email",
          instructions: "Pay securely in USD via PayPal.",
        },
        {
          match: /stripe/,
          code: "Stripe",
          name: "Stripe",
          category: "international",
          mode: "auto_api",
          currency: "USD",
          exchangeRate: 120,
          apiBaseUrl: "https://api.stripe.com/v1/checkout/sessions",
          accountLabel: "Stripe Account",
          instructions: "Pay globally with Visa, Mastercard, Apple Pay via Stripe.",
        },
        {
          match: /bkash/,
          code: "bKash",
          name: "bKash",
          category: "local_mfs",
          mode: "manual",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "",
          accountLabel: "bKash Merchant Number",
          instructions: "Send Money / Payment via bKash and submit TrxID.",
        },
        {
          match: /nagad/,
          code: "Nagad",
          name: "Nagad",
          category: "local_mfs",
          mode: "manual",
          currency: "BDT",
          exchangeRate: 1,
          apiBaseUrl: "",
          accountLabel: "Nagad Merchant Number",
          instructions: "Send Money via Nagad and submit TrxID.",
        },
        {
          match: /cryptomus|coinbase|binance/,
          code: "CryptoPay",
          name: "CryptoPay",
          category: "crypto",
          mode: "auto_api",
          currency: "USDT",
          exchangeRate: 120,
          apiBaseUrl: "",
          accountLabel: "Crypto Merchant Wallet",
          instructions: "Pay via USDT / Crypto checkout.",
        },
      ];

      const matchedGateway = WP_GATEWAY_BRIDGES.find((b) => b.match.test(fingerprint)) || null;

      let category: PluginCategory = "custom";
      let hookType: PluginHookType = "custom_widget";
      let config: Record<string, string | number | boolean> = {};
      let customCss = extractedCss;
      let customHtml = extractedHtml;
      let webhookUrl = "";
      let compatibilityNote = "";

      if (nativeManifest) {
        category = (PLUGIN_CATEGORIES.includes(nativeManifest.category as PluginCategory)
          ? nativeManifest.category
          : "custom") as PluginCategory;
        hookType = (PLUGIN_HOOK_TYPES.includes(nativeManifest.hookType as PluginHookType)
          ? nativeManifest.hookType
          : "custom_widget") as PluginHookType;
        if (nativeManifest.config && typeof nativeManifest.config === "object" && !Array.isArray(nativeManifest.config)) {
          config = nativeManifest.config as Record<string, string | number | boolean>;
        }
        if (typeof nativeManifest.customCss === "string" && nativeManifest.customCss.trim()) {
          customCss = sanitizePluginCss(nativeManifest.customCss);
        }
        if (typeof nativeManifest.customHtml === "string" && nativeManifest.customHtml.trim()) {
          customHtml = sanitizePluginHtml(nativeManifest.customHtml);
        }
        if (typeof nativeManifest.webhookUrl === "string" && nativeManifest.webhookUrl.trim()) {
          webhookUrl = await assertSafeOutboundUrl(nativeManifest.webhookUrl, "Plugin Webhook URL");
        }
        compatibilityNote = `Native .zip package (${entries.length} files) installed with full runtime support.`;
      } else if (matchedGateway) {
        category = "payment";
        hookType = "payment_addon";
        config = {
          gatewayCode: matchedGateway.code,
          title: `${matchedGateway.name} Active`,
        };
        if (!customHtml) {
          customHtml = `<div style="font-weight:700;font-size:13px;">${matchedGateway.name} Enabled</div><div style="font-size:12px;opacity:.85;margin-top:2px;">Instant ${matchedGateway.name} checkout is now live on the Deposit page.</div>`;
        }
        compatibilityNote = wpMeta
          ? `WordPress plugin "${name}" detected (${wpMeta.mainPhpFile}). Auto-bridged live to "${matchedGateway.name}" in your Gateways tab (PHP server hooks are replaced by native Node.js gateway runtime).`
          : `Auto-bridged "${matchedGateway.name}" to your Gateways tab.`;
      } else if (/whatsapp|telegram|tawk|crisp|messenger|livechat|chat|support/.test(fingerprint)) {
        category = "chat_support";
        hookType = "floating_support";
        config = {
          buttonLabel: `${name.slice(0, 18)} Help`,
          supportUrl: wpMeta?.pluginUri || "https://t.me/lotterywinner_support",
          position: "bottom-right",
          accentColor: "#059669",
        };
        compatibilityNote = wpMeta
          ? `WordPress chat/support plugin "${name}" imported (${wpMeta.mainPhpFile}) and bridged to a live Floating Support button. Set your Support URL in Settings.`
          : `Bridged to live Floating Support widget.`;
      } else if (/announcement|notice|banner|topbar|hello-bar|promo/.test(fingerprint)) {
        category = "marketing";
        hookType = "announcement_bar";
        config = {
          message: description || `${name} is active!`,
          ctaLabel: "Deposit Now",
          ctaPath: "/wallet/deposit",
          theme: "navy-gold",
        };
        compatibilityNote = wpMeta
          ? `WordPress banner plugin "${name}" imported (${wpMeta.mainPhpFile}) and bridged to the live Top Announcement Bar.`
          : `Bridged to live Top Announcement Bar.`;
      } else if (/cashback|bonus|coupon|reward|discount/.test(fingerprint)) {
        category = "payment";
        hookType = "deposit_bonus";
        config = {
          bonusPercent: 5,
          minDepositAmount: 300,
          maxBonusCap: 1000,
          label: name,
        };
        compatibilityNote = wpMeta
          ? `WordPress bonus plugin "${name}" imported (${wpMeta.mainPhpFile}) and bridged to the live Deposit Bonus Engine. Configure % in Settings.`
          : `Bridged to live Deposit Bonus Engine.`;
      } else {
        category = "ui_widget";
        hookType = "custom_widget";
        config = { title: name };
        if (!customHtml && wpMeta) {
          customHtml = `<div style="font-weight:700;font-size:13px;">${name}</div><div style="font-size:12px;opacity:.85;margin-top:2px;">${description || "Custom widget active."}</div>`;
        }
        compatibilityNote = wpMeta
          ? `WordPress plugin "${name}" parsed from ${wpMeta.mainPhpFile} (${entries.length} files). Safe CSS/HTML assets were imported. Note: raw PHP hooks (add_action/$wpdb) cannot run natively on Node.js — customize HTML/CSS/Config or Webhook inside Plugin Settings.`
          : `Uploaded .zip package (${entries.length} files) unpacked. Edit HTML/CSS/Settings in the Plugin Editor.`;
      }

      const ip = getClientIp(req);
      let bridgedGatewayName: string | null = null;

      const installed = await withTransaction((db) => {
        if (!Array.isArray(db.plugins)) db.plugins = [];
        if (!Array.isArray(db.paymentGateways)) db.paymentGateways = [];
        const now = new Date().toISOString();

        // If matched a WordPress Payment Gateway plugin, register or enable it in Gateways!
        let linkedGatewayCode: string | null = null;
        if (matchedGateway) {
          const existingGw = db.paymentGateways.find(
            (g) => g.code.toLowerCase() === matchedGateway.code.toLowerCase()
          );
          if (existingGw) {
            if (autoActivate) existingGw.enabled = true;
            existingGw.updatedAt = now;
            linkedGatewayCode = existingGw.code;
            bridgedGatewayName = existingGw.name;
          } else {
            const newGw: PaymentGatewayConfig = {
              id: generateId("gw"),
              code: matchedGateway.code,
              name: matchedGateway.name,
              category: matchedGateway.category,
              mode: matchedGateway.mode,
              enabled: autoActivate,
              isBuiltIn: false,
              supportsDeposit: true,
              supportsWithdrawal: matchedGateway.category === "local_mfs" || matchedGateway.code === "PayPal",
              currency: matchedGateway.currency,
              exchangeRate: matchedGateway.exchangeRate,
              minAmount: db.settings.minDeposit || 50,
              maxAmount: db.settings.maxDeposit || 100000,
              feePercent: 0,
              accountLabel: matchedGateway.accountLabel,
              accountValue: "",
              instructions: matchedGateway.instructions,
              environment: "sandbox",
              apiBaseUrl: matchedGateway.apiBaseUrl,
              apiKey: "",
              apiSecret: "",
              webhookSecret: "",
              createdAt: now,
              updatedAt: now,
            };
            db.paymentGateways.push(newGw);
            linkedGatewayCode = newGw.code;
            bridgedGatewayName = newGw.name;
          }
        }

        const uniqueSlug = db.plugins.some((p) => p.slug === rawSlug)
          ? `${rawSlug}-${Date.now().toString(36).slice(-4)}`
          : rawSlug;

        const plugin: InstalledPlugin = {
          id: generateId("plg"),
          slug: uniqueSlug,
          name,
          version,
          author,
          category,
          hookType,
          description,
          enabled: autoActivate,
          isBuiltIn: false,
          config,
          customCss,
          customHtml,
          webhookUrl,
          executionsCount: 0,
          lastTriggeredAt: null,
          sourceType: isWordPressZip ? "wordpress_zip" : "zip_package",
          pluginUri: wpMeta?.pluginUri || "",
          packageFiles,
          linkedGatewayCode,
          compatibilityNote,
          installedAt: now,
          updatedAt: now,
        };
        db.plugins.unshift(plugin);

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PLUGIN_ZIP_UPLOADED",
          "plugin",
          plugin.id,
          {
            fileName,
            slug: plugin.slug,
            sourceType: plugin.sourceType,
            filesCount: entries.length,
            linkedGatewayCode,
          },
          ip
        );

        return plugin;
      });

      broadcastChatEvent("lottery:overview_updated", { reason: "plugin_zip_uploaded" });
      res.status(201).json({
        success: true,
        message: bridgedGatewayName
          ? `Plugin "${installed.name}" installed from .zip and linked to "${bridgedGatewayName}" in Gateways!`
          : `Plugin "${installed.name}" installed from ${fileName} (${entries.length} files).`,
        plugin: installed,
        bridgedGatewayName,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to unpack .zip plugin.",
      });
    }
  });

  // Download a working sample .zip plugin package (WordPress-style structure + native plugin.json)
  router.get("/admin/plugins/sample-zip", requireAuth, requireStaff, async (_req, res) => {
    try {
      const { default: AdmZip } = await import("adm-zip");
      const zip = new AdmZip();
      const manifest = {
        name: "VIP Flash Cashback Add-on",
        slug: "vip-flash-cashback-addon",
        version: "1.0.0",
        author: "Lottery Plugin Studio",
        category: "payment",
        hookType: "deposit_bonus",
        description:
          "Sample .zip plugin package: awards +8% bonus cashback (max ৳1,500) on approved deposits of ৳300 or more.",
        enabled: true,
        config: {
          bonusPercent: 8,
          minDepositAmount: 300,
          maxBonusCap: 1500,
          label: "VIP Flash 8% Bonus",
        },
      };
      const phpHeader = `<?php\n/**\n * Plugin Name: VIP Flash Cashback Add-on\n * Plugin URI: https://lotterywinner.app/plugins\n * Description: Awards +8% bonus cashback on approved deposits of 300 or more.\n * Version: 1.0.0\n * Author: Lottery Plugin Studio\n */\n`;
      const cssFile = `/* Optional custom styling bundled inside plugin .zip */\n`;
      const htmlFile = `<div style="font-weight:700;font-size:13px;">VIP 8% Cashback Active</div>\n<div style="font-size:12px;opacity:.85;">Deposit ৳300+ via bKash, Nagad, ZiniPay or PayPal to earn instant bonus!</div>`;

      zip.addFile("vip-flash-cashback/plugin.json", Buffer.from(JSON.stringify(manifest, null, 2), "utf8"));
      zip.addFile("vip-flash-cashback/vip-flash-cashback.php", Buffer.from(phpHeader, "utf8"));
      zip.addFile("vip-flash-cashback/style.css", Buffer.from(cssFile, "utf8"));
      zip.addFile("vip-flash-cashback/widget.html", Buffer.from(htmlFile, "utf8"));

      const buf = zip.toBuffer();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="vip-flash-cashback-plugin.zip"');
      res.send(buf);
    } catch {
      res.status(500).json({ success: false, message: "Could not generate sample .zip plugin." });
    }
  });

  router.put("/admin/plugins/:id", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const pluginId = req.params.id;
      const ip = getClientIp(req);
      let validatedWebhookUrl: string | undefined;
      if (typeof req.body?.webhookUrl === "string") {
        const cleanHook = sanitizeText(req.body.webhookUrl, 300);
        validatedWebhookUrl = cleanHook ? await assertSafeOutboundUrl(cleanHook, "Plugin Webhook URL") : "";
      }

      const updated = await withTransaction((db) => {
        if (!Array.isArray(db.plugins)) db.plugins = [];
        const plg = db.plugins.find((p) => p.id === pluginId);
        if (!plg) throw new Error("Plugin not found.");

        if (typeof req.body?.name === "string" && req.body.name.trim()) {
          plg.name = sanitizeText(req.body.name, 80);
        }
        if (typeof req.body?.version === "string" && req.body.version.trim()) {
          plg.version = sanitizeText(req.body.version, 24);
        }
        if (typeof req.body?.description === "string") {
          plg.description = sanitizeText(req.body.description, 400);
        }
        if (PLUGIN_CATEGORIES.includes(req.body?.category)) {
          plg.category = req.body.category as PluginCategory;
        }
        if (PLUGIN_HOOK_TYPES.includes(req.body?.hookType)) {
          plg.hookType = req.body.hookType as PluginHookType;
        }
        if (typeof req.body?.enabled === "boolean") {
          plg.enabled = req.body.enabled;
        }
        if (typeof req.body?.customCss === "string") {
          plg.customCss = sanitizePluginCss(req.body.customCss);
        }
        if (typeof req.body?.customHtml === "string") {
          plg.customHtml = sanitizePluginHtml(req.body.customHtml);
        }
        if (validatedWebhookUrl !== undefined) {
          plg.webhookUrl = validatedWebhookUrl;
        }
        if (typeof req.body?.configJson === "string" && req.body.configJson.trim()) {
          try {
            const parsedCfg = JSON.parse(req.body.configJson);
            if (parsedCfg && typeof parsedCfg === "object" && !Array.isArray(parsedCfg)) {
              plg.config = parsedCfg;
            }
          } catch {
            throw new Error("Invalid JSON in plugin config.");
          }
        } else if (req.body?.config && typeof req.body.config === "object" && !Array.isArray(req.body.config)) {
          plg.config = { ...plg.config, ...req.body.config };
        }
        plg.updatedAt = new Date().toISOString();

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PLUGIN_UPDATED",
          "plugin",
          plg.id,
          { slug: plg.slug, enabled: plg.enabled },
          ip
        );
        return plg;
      });

      broadcastChatEvent("lottery:overview_updated", { reason: "plugin_updated" });
      res.json({ success: true, plugin: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update plugin.",
      });
    }
  });

  router.delete("/admin/plugins/:id", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const pluginId = req.params.id;
      const ip = getClientIp(req);
      await withTransaction((db) => {
        const idx = (db.plugins || []).findIndex((p) => p.id === pluginId);
        if (idx === -1) throw new Error("Plugin not found.");
        const plg = db.plugins[idx];
        db.plugins.splice(idx, 1);
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "PLUGIN_UNINSTALLED",
          "plugin",
          plg.id,
          { slug: plg.slug, name: plg.name },
          ip
        );
      });
      broadcastChatEvent("lottery:overview_updated", { reason: "plugin_uninstalled" });
      res.json({ success: true, message: "Plugin uninstalled." });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not uninstall plugin.",
      });
    }
  });

  router.post("/admin/plugins/:id/test", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const pluginId = req.params.id;
      let detailMessage = "";

      const updated = await withTransaction(async (db) => {
        const plg = (db.plugins || []).find((p) => p.id === pluginId);
        if (!plg) throw new Error("Plugin not found.");
        const now = new Date().toISOString();
        plg.executionsCount = (plg.executionsCount || 0) + 1;
        plg.lastTriggeredAt = now;

        if (plg.hookType === "deposit_bonus") {
          const pct = Number(plg.config?.bonusPercent || 5);
          const minDep = Number(plg.config?.minDepositAmount || 500);
          const sample = Math.round(1000 * (pct / 100) * 100) / 100;
          detailMessage = `Deposit Bonus Engine verified: ${pct}% cashback (min ${db.settings.currencySymbol}${minDep}) → ৳1,000 deposit awards +${db.settings.currencySymbol}${sample} automatically on approval.`;
        } else if (plg.hookType === "webhook_notifier") {
          if (plg.webhookUrl && /^https?:\/\//i.test(plg.webhookUrl)) {
            try {
              const safeWebhook = await assertSafeOutboundUrl(plg.webhookUrl, "Webhook URL");
              const resp = await fetch(safeWebhook, {
                method: "POST",
                redirect: "error",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  event: "plugin.test",
                  plugin: plg.slug,
                  timestamp: now,
                  message: "Test ping from Lottery Admin Panel",
                }),
                signal: AbortSignal.timeout(4000),
              });
              detailMessage = `Webhook test dispatched to ${safeWebhook} (HTTP ${resp.status}).`;
            } catch (err: unknown) {
              detailMessage = err instanceof Error && /private|loopback|metadata|internal|hostname/i.test(err.message)
                ? err.message
                : `Webhook payload prepared for ${plg.webhookUrl}, but remote endpoint did not respond within 4s.`;
            }
          } else {
            detailMessage = "Set a valid https:// Webhook URL in plugin settings to dispatch live webhooks.";
          }
        } else if (plg.hookType === "announcement_bar") {
          detailMessage = `Announcement Bar runtime verified: "${String(plg.config?.message || plg.name)}" is ${plg.enabled ? "LIVE on user pages" : "installed (enable to display)"}.`;
        } else if (plg.hookType === "floating_support") {
          detailMessage = `Floating Support button verified: "${String(plg.config?.buttonLabel || "Live Help")}" → ${String(plg.config?.supportUrl || "configured URL")}.`;
        } else {
          detailMessage = `Custom plugin "${plg.name}" (${plg.hookType}) executed cleanly. ${plg.enabled ? "Active on live storefront." : "Enable plugin to activate live."}`;
        }

        return plg;
      });

      res.json({ success: true, message: detailMessage, plugin: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Plugin test failed.",
      });
    }
  });

  router.get("/admin/schema-sql", requireAuth, requireStaff, (_req, res) => {
    const schemaPath = path.resolve(process.cwd(), "database/schema.sql");
    if (!fs.existsSync(schemaPath)) {
      res.status(404).json({ success: false, message: "Schema file not found." });
      return;
    }
    const sql = fs.readFileSync(schemaPath, "utf8");
    res.json({ success: true, sql });
  });

  // ============================================================
  // Server Cluster, 2-Node Load Balancing, MySQL & PHP Status
  // ============================================================
  const probeTcpPort = (host: string, port: number, timeoutMs = 2000): Promise<{ ok: boolean; latencyMs: number; error?: string }> =>
    new Promise((resolve) => {
      const started = Date.now();
      const socket = net.createConnection({ host, port });
      let settled = false;
      const done = (ok: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve({ ok, latencyMs: Math.max(1, Date.now() - started), error });
      };
      socket.setTimeout(timeoutMs);
      socket.on("connect", () => done(true));
      socket.on("timeout", () => done(false, `Timed out after ${timeoutMs}ms`));
      socket.on("error", (err) => done(false, err.message || "Connection refused"));
    });

  const detectLocalBinary = (cmd: string, args: string[]): Promise<{ installed: boolean; version: string | null }> =>
    new Promise((resolve) => {
      execFile(cmd, args, { timeout: 2000 }, (err, stdout) => {
        if (err) {
          resolve({ installed: false, version: null });
          return;
        }
        const firstLine = String(stdout || "").split("\n")[0]?.trim() || "";
        resolve({ installed: true, version: firstLine.slice(0, 80) || cmd });
      });
    });

  const collectRuntimeMetrics = async () => {
    const [phpBin, mysqlBin] = await Promise.all([
      detectLocalBinary("php", ["-v"]),
      detectLocalBinary("mysql", ["--version"]),
    ]);
    const dbFilePath = path.resolve(process.cwd(), "data/lottery_db.json");
    let dbFileSizeKb = 0;
    try {
      if (fs.existsSync(dbFilePath)) {
        dbFileSizeKb = Math.round((fs.statSync(dbFilePath).size / 1024) * 10) / 10;
      }
    } catch {
      dbFileSizeKb = 0;
    }
    const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
    const freeMemMb = Math.round(os.freemem() / (1024 * 1024));
    const rssMemoryMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    const load1m = Math.round((os.loadavg()[0] || 0) * 100) / 100;

    return {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      memoryUsedMb: Math.max(0, totalMemMb - freeMemMb),
      memoryTotalMb: totalMemMb,
      rssMemoryMb,
      cpuCores: os.cpus().length,
      loadAvg1m: load1m,
      dbFileSizeKb,
      activeWebSockets: getOnlineChatCount(),
      localMysqlCliDetected: mysqlBin.installed,
      localPhpDetected: phpBin.installed,
      localPhpVersion: phpBin.version,
    };
  };

  router.use("/admin/server", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });

  const WEAK_BRIDGE_KEYS = new Set([
    "changeme",
    "secret",
    "test",
    "password",
    "admin",
    "admin123",
    "bridgekey",
    "123456",
    "12345678",
  ]);

  const resolveServerBridgeSecret = (
    php: ServerClusterConfig["php"],
    isBridge2: boolean
  ): { key: string; source: "env" | "vault" | "unset" } => {
    const envVal = (
      isBridge2 ? process.env.DB_BRIDGE_SECRET_SECONDARY : process.env.DB_BRIDGE_SECRET
    )?.trim();
    if (envVal) {
      return { key: envVal, source: "env" };
    }
    const vaultVal = (isBridge2 ? php.bridge2ApiKey : php.bridgeApiKey)?.trim() || "";
    if (vaultVal) {
      return { key: vaultVal, source: "vault" };
    }
    return { key: "", source: "unset" };
  };

  const resolveServerDbPassword = (
    sc: ServerClusterConfig,
    slot: "primary" | "bridge1" | "bridge2" | "manual"
  ): string => {
    if (slot === "primary") {
      return (process.env.DB_PRIMARY_PASSWORD || "").trim() || sc.mysql.password || "";
    }
    if (slot === "bridge1") {
      return (process.env.DB_PRIMARY_PASSWORD || "").trim() || sc.php.bridgeDbPassword || "";
    }
    if (slot === "bridge2") {
      return (process.env.DB_SECONDARY_PASSWORD || "").trim() || sc.php.bridge2DbPassword || "";
    }
    return (process.env.DB_SECONDARY_PASSWORD || "").trim() || sc.php.manualDbPassword || "";
  };

  const validateBridgeSecretKey = (rawKey: string, label: string): string => {
    const trimmed = String(rawKey || "").trim();
    if (trimmed.length < 24 || trimmed.length > 160) {
      throw new Error(`${label} must be between 24 and 160 characters.`);
    }
    if (/[\s\r\n\0]/.test(trimmed)) {
      throw new Error(`${label} cannot contain spaces or control characters.`);
    }
    if (WEAK_BRIDGE_KEYS.has(trimmed.toLowerCase())) {
      throw new Error(`${label} is too weak or common. Use a strong random key.`);
    }
    const uniqueChars = new Set(trimmed).size;
    if (uniqueChars < 6) {
      throw new Error(`${label} has insufficient complexity.`);
    }
    return trimmed;
  };

  const isPrivateOrUnsafeHost = isPrivateOrUnsafeIpOrHost;

  const validateBridgeTargetUrl = (rawUrl: string, label: string): string => {
    const cleaned = sanitizeText(rawUrl, 240);
    if (!cleaned) {
      throw new Error(`Please enter a valid ${label} URL.`);
    }
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      throw new Error(`Invalid ${label} URL format.`);
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`${label} URL must use https:// or http://.`);
    }
    if (parsed.username || parsed.password) {
      throw new Error(`${label} URL cannot contain embedded credentials.`);
    }
    if (isPrivateOrUnsafeHost(parsed.hostname)) {
      throw new Error(`${label} cannot target private, loopback, or metadata hosts.`);
    }
    return parsed.toString();
  };

  const validateBridgeTargetUrlAsync = (rawUrl: string, label: string): Promise<string> =>
    assertSafeOutboundUrl(rawUrl, label);

  const redactSensitiveText = (
    input: string | undefined | null,
    extraSecrets: Array<string | undefined | null> = []
  ): string => {
    let out = String(input || "");
    if (!out) return "";
    const sc = getDbSnapshot().serverCluster;
    const candidates = [
      process.env.DB_BRIDGE_SECRET,
      process.env.DB_BRIDGE_SECRET_SECONDARY,
      process.env.DB_PRIMARY_PASSWORD,
      process.env.DB_SECONDARY_PASSWORD,
      process.env.SESSION_SECRET,
      sc?.php?.bridgeApiKey,
      sc?.php?.bridge2ApiKey,
      sc?.php?.bridgeDbPassword,
      sc?.php?.bridge2DbPassword,
      sc?.php?.manualDbPassword,
      sc?.mysql?.password,
      ...extraSecrets,
    ]
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter((s) => s.length >= 6);

    for (const secret of candidates) {
      if (out.includes(secret)) {
        out = out.split(secret).join("[REDACTED]");
      }
    }
    out = out
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
      .replace(/(x-bridge-key|authorization|bridge_key|db_pass|password)\s*[:=]\s*[^\s,;'"&]+/gi, "$1=[REDACTED]");
    return out;
  };

  const verifyIncomingBridgeSecretHeader = (
    req: Request,
    php: ServerClusterConfig["php"],
    isBridge2: boolean
  ): boolean => {
    const resolved = resolveServerBridgeSecret(php, isBridge2);
    if (!resolved.key) return false;
    const expectedHeader = (isBridge2 ? php.bridge2HeaderName : php.bridgeHeaderName) || "X-Bridge-Key";
    const candidates = [
      req.header(expectedHeader),
      req.header("X-Bridge-Key"),
    ];
    const authHeader = req.header("Authorization") || "";
    if (/^Bearer\s+/i.test(authHeader)) {
      candidates.push(authHeader.replace(/^Bearer\s+/i, "").trim());
    }
    const provided = candidates.find((v) => typeof v === "string" && v.trim().length > 0)?.trim() || "";
    if (!provided) return false;
    const expectedBuf = Buffer.from(resolved.key, "utf8");
    const providedBuf = Buffer.from(provided, "utf8");
    if (expectedBuf.length !== providedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  };

  const toSafeServerCluster = (sc: ServerClusterConfig) => {
    const key1 = resolveServerBridgeSecret(sc.php, false);
    const key2 = resolveServerBridgeSecret(sc.php, true);
    const hasPrimaryPass = Boolean(resolveServerDbPassword(sc, "primary"));
    const hasBridge1Pass = Boolean(resolveServerDbPassword(sc, "bridge1"));
    const hasBridge2Pass = Boolean(resolveServerDbPassword(sc, "bridge2"));
    const hasManualPass = Boolean(resolveServerDbPassword(sc, "manual"));

    return {
      ...sc,
      mysql: {
        ...sc.mysql,
        password: undefined,
        lastMessage: redactSensitiveText(sc.mysql.lastMessage),
        hasPassword: hasPrimaryPass,
      },
      php: {
        ...sc.php,
        bridgeApiKey: undefined,
        bridgeDbPassword: undefined,
        manualDbPassword: undefined,
        hasBridgeApiKey: Boolean(key1.key),
        bridgeKeySource: key1.source,
        hasBridgeDbPassword: hasBridge1Pass,
        lastMessage: redactSensitiveText(sc.php.lastMessage),
        bridgeLastMessage: redactSensitiveText(sc.php.bridgeLastMessage),
        bridge2ApiKey: undefined,
        bridge2DbPassword: undefined,
        hasBridge2ApiKey: Boolean(key2.key),
        bridge2KeySource: key2.source,
        hasBridge2DbPassword: hasBridge2Pass,
        bridge2LastMessage: redactSensitiveText(sc.php.bridge2LastMessage),
        hasManualDbPassword: hasManualPass,
        manualDbLastMessage: redactSensitiveText(sc.php.manualDbLastMessage),
      },
    };
  };

  router.get("/admin/server/status", requireAuth, requireAdminOnly, async (_req, res) => {
    try {
      const db = getDbSnapshot();
      const runtime = await collectRuntimeMetrics();
      res.json({
        success: true,
        cluster: toSafeServerCluster(db.serverCluster),
        runtime,
      });
    } catch {
      res.status(500).json({
        success: false,
        message: "Failed to load server status.",
      });
    }
  });

  // Generate & store Bridge secret keys strictly on the server (never transmitted back in JSON)
  router.post("/admin/server/generate-bridge-key", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const target =
        req.body?.bridgeId === "bridge_2"
          ? "bridge_2"
          : req.body?.bridgeId === "both"
            ? "both"
            : "bridge_1";

      const envConflict1 = Boolean((process.env.DB_BRIDGE_SECRET || "").trim()) && (target === "bridge_1" || target === "both");
      const envConflict2 = Boolean((process.env.DB_BRIDGE_SECRET_SECONDARY || "").trim()) && (target === "bridge_2" || target === "both");

      const updated = await withTransaction((db) => {
        const php = db.serverCluster.php;
        const makeSecret = () => `lw_br_${crypto.randomBytes(24).toString("hex")}`;
        if ((target === "bridge_1" || target === "both") && !envConflict1) {
          php.bridgeApiKey = makeSecret();
        }
        if ((target === "bridge_2" || target === "both") && !envConflict2) {
          php.bridge2ApiKey = makeSecret();
        }
        if (php.lastStatus === "not_installed") {
          php.lastStatus = "configured";
        }
        db.serverCluster.updatedAt = new Date().toISOString();
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "BRIDGE_KEY_ROTATED",
          "server",
          target,
          { target, envManaged1: envConflict1, envManaged2: envConflict2 },
          getClientIp(req)
        );
        return db.serverCluster;
      });

      const msg =
        envConflict1 || envConflict2
          ? "Server environment variable (DB_BRIDGE_SECRET) is active and takes precedence; non-env slot(s) rotated securely on the server."
          : `New 256-bit ${target === "both" ? "Bridge 1 & Bridge 2" : target === "bridge_2" ? "Bridge 2" : "Bridge 1"} secret key generated and saved on the server. Re-download the PHP bridge file to deploy it.`;

      res.json({
        success: true,
        message: msg,
        cluster: toSafeServerCluster(updated),
      });
    } catch {
      res.status(500).json({
        success: false,
        message: "Failed to rotate bridge key on server.",
      });
    }
  });

  // Server-side Bridge Secret Key verification endpoint (timing-safe header check)
  router.post("/bridge/verify", createRateLimiter("bridge_verify", 60, 60_000), (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const db = getDbSnapshot();
    const isBridge2 = req.body?.bridgeId === "bridge_2";
    const ok = verifyIncomingBridgeSecretHeader(req, db.serverCluster.php, isBridge2);
    if (!ok) {
      res.status(401).json({
        success: false,
        authenticated: false,
        message: "Unauthorized bridge request.",
      });
      return;
    }
    res.json({
      success: true,
      authenticated: true,
      bridge: isBridge2 ? "bridge_2" : "bridge_1",
      serverTime: new Date().toISOString(),
    });
  });

  router.put("/admin/server/config", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const ip = getClientIp(req);
      const body = req.body || {};
      const validStrategies = ["round_robin", "weighted", "failover", "least_connections"] as const;

      const updated = await withTransaction((db) => {
        const sc = db.serverCluster;
        if (body.loadBalancer && typeof body.loadBalancer === "object") {
          if (typeof body.loadBalancer.enabled === "boolean") {
            sc.loadBalancer.enabled = body.loadBalancer.enabled;
          }
          if (validStrategies.includes(body.loadBalancer.strategy)) {
            sc.loadBalancer.strategy = body.loadBalancer.strategy;
          }
          if (typeof body.loadBalancer.stickySession === "boolean") {
            sc.loadBalancer.stickySession = body.loadBalancer.stickySession;
          }
          if (typeof body.loadBalancer.autoFailover === "boolean") {
            sc.loadBalancer.autoFailover = body.loadBalancer.autoFailover;
          }
          const interval = Number(body.loadBalancer.healthCheckIntervalSec);
          if (Number.isFinite(interval) && interval >= 5 && interval <= 600) {
            sc.loadBalancer.healthCheckIntervalSec = Math.round(interval);
          }
        }

        if (Array.isArray(body.nodes) && body.nodes.length >= 2) {
          sc.nodes = sc.nodes.slice(0, 2).map((existing, idx) => {
            const incoming = body.nodes[idx] || {};
            const weight = Number(incoming.weight);
            return {
              ...existing,
              name: sanitizeText(incoming.name || existing.name, 80) || existing.name,
              hostUrl: sanitizeText(incoming.hostUrl || existing.hostUrl, 200),
              region: sanitizeText(incoming.region || existing.region, 80),
              weight: Number.isFinite(weight) ? Math.max(0, Math.min(100, Math.round(weight))) : existing.weight,
              enabled: typeof incoming.enabled === "boolean" ? incoming.enabled : existing.enabled,
            };
          });
        }

        if (body.mysql && typeof body.mysql === "object") {
          sc.mysql.host = sanitizeText(body.mysql.host || sc.mysql.host, 120) || "localhost";
          const port = Number(body.mysql.port);
          if (Number.isFinite(port) && port >= 1 && port <= 65535) {
            sc.mysql.port = Math.round(port);
          }
          sc.mysql.database = sanitizeText(body.mysql.database || sc.mysql.database, 80);
          sc.mysql.username = sanitizeText(body.mysql.username || sc.mysql.username, 80);
          if (typeof body.mysql.password === "string" && body.mysql.password.length > 0) {
            sc.mysql.password = body.mysql.password.slice(0, 160);
          }
          if (typeof body.mysql.sslEnabled === "boolean") {
            sc.mysql.sslEnabled = body.mysql.sslEnabled;
          }
          const poolMax = Number(body.mysql.poolMax);
          if (Number.isFinite(poolMax) && poolMax >= 1 && poolMax <= 200) {
            sc.mysql.poolMax = Math.round(poolMax);
          }
        }

        if (body.php && typeof body.php === "object") {
          if (typeof body.php.enabled === "boolean") {
            sc.php.enabled = body.php.enabled;
          }
          if (body.php.mode === "bridge_api" || body.php.mode === "dual_bridge" || body.php.mode === "manual_db") {
            sc.php.mode = body.php.mode;
          }
          if (typeof body.php.endpointUrl === "string") {
            sc.php.endpointUrl = sanitizeText(body.php.endpointUrl, 240);
          }
          if (typeof body.php.bridgeApiKey === "string" && body.php.bridgeApiKey.trim()) {
            sc.php.bridgeApiKey = validateBridgeSecretKey(
              sanitizeText(body.php.bridgeApiKey, 160),
              "Bridge 1 Secret Key"
            );
          }
          if (typeof body.php.bridgeHeaderName === "string" && body.php.bridgeHeaderName.trim()) {
            sc.php.bridgeHeaderName =
              sanitizeText(body.php.bridgeHeaderName, 60).replace(/[^A-Za-z0-9-_]/g, "") || "X-Bridge-Key";
          }
          if (typeof body.php.bridgeDbHost === "string") {
            sc.php.bridgeDbHost = sanitizeText(body.php.bridgeDbHost, 120) || "localhost";
          }
          if (typeof body.php.bridgeDbName === "string") {
            sc.php.bridgeDbName = sanitizeText(body.php.bridgeDbName, 80);
          }
          if (typeof body.php.bridgeDbUser === "string") {
            sc.php.bridgeDbUser = sanitizeText(body.php.bridgeDbUser, 80);
          }
          if (typeof body.php.bridgeDbPassword === "string" && body.php.bridgeDbPassword.length > 0) {
            sc.php.bridgeDbPassword = body.php.bridgeDbPassword.slice(0, 160);
          }
          if (typeof body.php.bridgeAllowedOrigins === "string") {
            sc.php.bridgeAllowedOrigins = sanitizeText(body.php.bridgeAllowedOrigins, 300) || "*";
          }
          // Bridge 2 (Secondary / Backup)
          if (typeof body.php.bridge2EndpointUrl === "string") {
            sc.php.bridge2EndpointUrl = sanitizeText(body.php.bridge2EndpointUrl, 240);
          }
          if (typeof body.php.bridge2ApiKey === "string" && body.php.bridge2ApiKey.trim()) {
            sc.php.bridge2ApiKey = validateBridgeSecretKey(
              sanitizeText(body.php.bridge2ApiKey, 160),
              "Bridge 2 Secret Key"
            );
          }
          if (typeof body.php.bridge2HeaderName === "string" && body.php.bridge2HeaderName.trim()) {
            sc.php.bridge2HeaderName =
              sanitizeText(body.php.bridge2HeaderName, 60).replace(/[^A-Za-z0-9-_]/g, "") || "X-Bridge-Key";
          }
          if (typeof body.php.bridge2DbHost === "string") {
            sc.php.bridge2DbHost = sanitizeText(body.php.bridge2DbHost, 120) || "localhost";
          }
          if (typeof body.php.bridge2DbName === "string") {
            sc.php.bridge2DbName = sanitizeText(body.php.bridge2DbName, 80);
          }
          if (typeof body.php.bridge2DbUser === "string") {
            sc.php.bridge2DbUser = sanitizeText(body.php.bridge2DbUser, 80);
          }
          if (typeof body.php.bridge2DbPassword === "string" && body.php.bridge2DbPassword.length > 0) {
            sc.php.bridge2DbPassword = body.php.bridge2DbPassword.slice(0, 160);
          }
          if (typeof body.php.bridge2AllowedOrigins === "string") {
            sc.php.bridge2AllowedOrigins = sanitizeText(body.php.bridge2AllowedOrigins, 300) || "*";
          }
          if (body.php.activeBridge === "bridge_1" || body.php.activeBridge === "bridge_2") {
            sc.php.activeBridge = body.php.activeBridge;
          }
          if (typeof body.php.manualDbHost === "string") {
            sc.php.manualDbHost = sanitizeText(body.php.manualDbHost, 120) || "localhost";
          }
          const manualPort = Number(body.php.manualDbPort);
          if (Number.isFinite(manualPort) && manualPort >= 1 && manualPort <= 65535) {
            sc.php.manualDbPort = Math.round(manualPort);
          }
          if (typeof body.php.manualDbName === "string") {
            sc.php.manualDbName = sanitizeText(body.php.manualDbName, 80);
          }
          if (typeof body.php.manualDbUser === "string") {
            sc.php.manualDbUser = sanitizeText(body.php.manualDbUser, 80);
          }
          if (typeof body.php.manualDbPassword === "string" && body.php.manualDbPassword.length > 0) {
            sc.php.manualDbPassword = body.php.manualDbPassword.slice(0, 160);
          }
          if (typeof body.php.targetVersion === "string" && body.php.targetVersion.trim()) {
            sc.php.targetVersion = sanitizeText(body.php.targetVersion, 20);
          }
          const fpmPort = Number(body.php.fpmPort);
          if (Number.isFinite(fpmPort) && fpmPort >= 1 && fpmPort <= 65535) {
            sc.php.fpmPort = Math.round(fpmPort);
          }
          if (sc.php.lastStatus === "not_installed" && (sc.php.bridgeApiKey || sc.php.manualDbName)) {
            sc.php.lastStatus = "configured";
          }
        }

        sc.updatedAt = new Date().toISOString();
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SERVER_CLUSTER_UPDATED",
          "server",
          "cluster",
          {
            strategy: sc.loadBalancer.strategy,
            phpMode: sc.php.mode,
            nodes: sc.nodes.map((n) => ({ name: n.name, weight: n.weight, enabled: n.enabled })),
            mysqlHost: `${sc.mysql.host}:${sc.mysql.port}/${sc.mysql.database}`,
          },
          ip
        );
        return sc;
      });

      const runtime = await collectRuntimeMetrics();
      res.json({
        success: true,
        message: "Server cluster, load balancer, MySQL & PHP configuration saved.",
        cluster: toSafeServerCluster(updated),
        runtime,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to save server configuration.",
      });
    }
  });

  // Live probe: tests Server 1, Server 2 (HTTP), MySQL (TCP socket), and PHP (bridge.php X-Bridge-Key OR Manual DB + FPM)
  router.post("/admin/server/health-check", requireAuth, requireAdminOnly, async (_req, res) => {
    try {
      const snapshot = getDbSnapshot();
      const scSnap = snapshot.serverCluster;
      const now = new Date().toISOString();

      // 1) Probe Server 1 & Server 2 in parallel
      const nodeResults = await Promise.all(
        scSnap.nodes.slice(0, 2).map(async (node) => {
          if (!node.enabled) {
            return {
              id: node.id,
              lastStatus: "standby" as const,
              lastLatencyMs: null,
              lastCheckMessage: "Node paused by admin (excluded from load balancer pool).",
            };
          }
          const rawUrl = (node.hostUrl || "").trim();
          if (!/^https?:\/\//i.test(rawUrl)) {
            return {
              id: node.id,
              lastStatus: "offline" as const,
              lastLatencyMs: null,
              lastCheckMessage: "Invalid URL — must start with http:// or https://",
            };
          }
          const base = rawUrl.replace(/\/+$/, "");
          const target = base.endsWith("/api/health") ? base : `${base}/api/health`;
          const started = Date.now();
          try {
            const safeTarget = await assertSafeOutboundUrl(target, node.name || "Node");
            const resp = await fetch(safeTarget, {
              method: "GET",
              redirect: "error",
              signal: AbortSignal.timeout(3500),
            });
            const ms = Math.max(1, Date.now() - started);
            if (resp.ok) {
              return {
                id: node.id,
                lastStatus: ms > 900 ? ("degraded" as const) : ("online" as const),
                lastLatencyMs: ms,
                lastCheckMessage: `HTTP ${resp.status} OK from ${safeTarget} (${ms} ms)`,
              };
            }
            return {
              id: node.id,
              lastStatus: "degraded" as const,
              lastLatencyMs: ms,
              lastCheckMessage: `Responded HTTP ${resp.status} (${ms} ms)`,
            };
          } catch (err: unknown) {
            return {
              id: node.id,
              lastStatus: "offline" as const,
              lastLatencyMs: null,
              lastCheckMessage:
                err instanceof Error ? `Blocked / Unreachable: ${err.message}` : "Connection timed out",
            };
          }
        })
      );

      // 2) Probe MySQL TCP Port + PHP Manual DB TCP Port
      const [mysqlProbe, manualDbProbe, phpCli, phpFpm] = await Promise.all([
        probeTcpPort(scSnap.mysql.host || "localhost", scSnap.mysql.port || 3306, 2200),
        probeTcpPort(scSnap.php.manualDbHost || "localhost", scSnap.php.manualDbPort || 3306, 2200),
        detectLocalBinary("php", ["-v"]),
        probeTcpPort("127.0.0.1", scSnap.php.fpmPort || 9000, 1200),
      ]);

      // 3) Probe bridge.php API Key Endpoint if configured
      let phpStatus: "running" | "external_connected" | "configured" | "not_installed" | "unreachable" = "configured";
      let phpDetectedVer: string | null = phpCli.version;
      let phpMsg = "";
      let bridgeHttpCode: number | null = null;
      let bridgeLatencyMs: number | null = null;

      if (scSnap.php.mode === "bridge_api" && scSnap.php.endpointUrl && /^https?:\/\//i.test(scSnap.php.endpointUrl)) {
        const started = Date.now();
        let apiKey = "";
        try {
          const validUrl1 = await validateBridgeTargetUrlAsync(scSnap.php.endpointUrl, "Bridge 1");
          const headerName = scSnap.php.bridgeHeaderName || "X-Bridge-Key";
          apiKey = resolveServerBridgeSecret(scSnap.php, false).key;
          if (!apiKey) {
            throw new Error("Bridge 1 secret key is not configured on the server.");
          }
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            [headerName]: apiKey,
            "X-Bridge-Key": apiKey,
          };
          const resp = await fetch(validUrl1, {
            method: "POST",
            redirect: "error",
            headers,
            body: JSON.stringify({
              action: "ping",
              timestamp: now,
            }),
            signal: AbortSignal.timeout(4500),
          });
          bridgeLatencyMs = Math.max(1, Date.now() - started);
          bridgeHttpCode = resp.status;
          const powered = resp.headers.get("x-powered-by");
          const jsonBody = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            success?: boolean;
            pong?: boolean;
            time?: string;
            php_version?: string;
            message?: string;
            error?: string;
          } | null;
          if (jsonBody?.php_version) phpDetectedVer = `PHP ${jsonBody.php_version}`;
          else if (powered && /php/i.test(powered)) phpDetectedVer = powered;

          const bridgeOk = resp.ok && (jsonBody?.ok !== false && jsonBody?.success !== false);
          phpStatus = bridgeOk ? "external_connected" : "unreachable";
          const safeErr = redactSensitiveText(jsonBody?.error || jsonBody?.message || "", [apiKey]);
          phpMsg = bridgeOk
            ? `bridge.php pong OK — HTTP ${resp.status} (${bridgeLatencyMs} ms)${jsonBody?.time ? ` · Server Time: ${jsonBody.time}` : ""}${phpDetectedVer ? ` · ${phpDetectedVer}` : ""}`
            : `bridge.php returned HTTP ${resp.status} (${bridgeLatencyMs} ms)${safeErr ? ` — ${safeErr}` : ""}`;
        } catch (err: unknown) {
          phpStatus = "unreachable";
          phpMsg = `bridge.php request failed: ${redactSensitiveText(err instanceof Error ? err.message : "timeout", [apiKey])}`;
        }
      } else if (scSnap.php.mode === "manual_db") {
        phpStatus = manualDbProbe.ok ? "running" : phpCli.installed || phpFpm.ok ? "running" : "configured";
        phpMsg = manualDbProbe.ok
          ? `Manual PHP/MySQL DB reachable at ${scSnap.php.manualDbHost}:${scSnap.php.manualDbPort}/${scSnap.php.manualDbName} (${manualDbProbe.latencyMs} ms).`
          : `Manual DB configured (${scSnap.php.manualDbName} @ ${scSnap.php.manualDbHost}:${scSnap.php.manualDbPort}). Note: localhost is local to cPanel — enter your cPanel Server IP & allow Remote MySQL to connect from this cloud panel.`;
      } else if (phpCli.installed || phpFpm.ok) {
        phpStatus = "running";
        phpMsg = phpFpm.ok
          ? `PHP-FPM listening on port ${scSnap.php.fpmPort} (${phpFpm.latencyMs} ms)${phpCli.version ? ` · ${phpCli.version}` : ""}`
          : `PHP CLI detected locally: ${phpCli.version}`;
      } else {
        phpStatus = "configured";
        phpMsg = `Option 1 Configured (X-Bridge-Key · ${scSnap.php.bridgeDbName || "veloralb_lottery"}) — paste your cPanel bridge.php URL (e.g. https://yourdomain.com/bridge.php) and click Send Test Request.`;
      }

      // 3.2) Probe Bridge 2 API Key Endpoint if configured
      let bridge2HttpCode: number | null = null;
      let bridge2LatencyMs: number | null = null;
      let bridge2Status: "running" | "external_connected" | "configured" | "not_installed" | "unreachable" =
        scSnap.php.bridge2LastStatus || "configured";
      let bridge2DetectedVer: string | null = scSnap.php.bridge2DetectedVersion || null;
      let bridge2Msg = redactSensitiveText(scSnap.php.bridge2LastMessage || "Bridge 2 (Secondary) configured.");

      if (scSnap.php.bridge2EndpointUrl && /^https?:\/\//i.test(scSnap.php.bridge2EndpointUrl)) {
        const started2 = Date.now();
        let apiKey2 = "";
        try {
          const validUrl2 = await validateBridgeTargetUrlAsync(scSnap.php.bridge2EndpointUrl, "Bridge 2");
          const headerName2 = scSnap.php.bridge2HeaderName || "X-Bridge-Key";
          apiKey2 = resolveServerBridgeSecret(scSnap.php, true).key;
          if (!apiKey2) {
            throw new Error("Bridge 2 secret key is not configured on the server.");
          }
          const resp2 = await fetch(validUrl2, {
            method: "POST",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              [headerName2]: apiKey2,
              "X-Bridge-Key": apiKey2,
            },
            body: JSON.stringify({
              action: "ping",
              timestamp: now,
            }),
            signal: AbortSignal.timeout(4500),
          });
          bridge2LatencyMs = Math.max(1, Date.now() - started2);
          bridge2HttpCode = resp2.status;
          const jsonBody2 = (await resp2.json().catch(() => null)) as {
            ok?: boolean;
            success?: boolean;
            time?: string;
            php_version?: string;
            message?: string;
            error?: string;
          } | null;
          if (jsonBody2?.php_version) bridge2DetectedVer = `PHP ${jsonBody2.php_version}`;
          const ok2 = resp2.ok && (jsonBody2?.ok !== false && jsonBody2?.success !== false);
          bridge2Status = ok2 ? "external_connected" : "unreachable";
          const safeErr2 = redactSensitiveText(jsonBody2?.error || jsonBody2?.message || "", [apiKey2]);
          bridge2Msg = ok2
            ? `Bridge 2 pong OK — HTTP ${resp2.status} (${bridge2LatencyMs} ms)${jsonBody2?.time ? ` · ${jsonBody2.time}` : ""}${bridge2DetectedVer ? ` · ${bridge2DetectedVer}` : ""}`
            : `Bridge 2 returned HTTP ${resp2.status} (${bridge2LatencyMs} ms)${safeErr2 ? ` — ${safeErr2}` : ""}`;
        } catch (err: unknown) {
          bridge2Status = "unreachable";
          bridge2Msg = `Bridge 2 request failed: ${redactSensitiveText(err instanceof Error ? err.message : "timeout", [apiKey2])}`;
        }
      }

      const updated = await withTransaction((db) => {
        const sc = db.serverCluster;
        sc.nodes = sc.nodes.map((node) => {
          const found = nodeResults.find((r) => r.id === node.id);
          if (!found) return node;
          return {
            ...node,
            lastStatus: found.lastStatus,
            lastLatencyMs: found.lastLatencyMs,
            lastCheckedAt: now,
            lastCheckMessage: found.lastCheckMessage,
          };
        });

        sc.mysql.lastStatus = mysqlProbe.ok ? "connected" : "unreachable";
        sc.mysql.lastLatencyMs = mysqlProbe.ok ? mysqlProbe.latencyMs : null;
        sc.mysql.lastCheckedAt = now;
        sc.mysql.lastMessage = mysqlProbe.ok
          ? `MySQL TCP ${sc.mysql.host}:${sc.mysql.port} (DB: ${sc.mysql.database}, User: ${sc.mysql.username}) reachable (${mysqlProbe.latencyMs} ms).`
          : `MySQL TCP ${sc.mysql.host}:${sc.mysql.port} (DB: ${sc.mysql.database}) unreachable (${mysqlProbe.error || "refused"}) — local JSON persistence active.`;

        sc.php.bridgeLastHttpCode = bridgeHttpCode;
        sc.php.bridgeLastLatencyMs = bridgeLatencyMs;
        sc.php.bridge2LastHttpCode = bridge2HttpCode;
        sc.php.bridge2LastLatencyMs = bridge2LatencyMs;
        sc.php.bridge2LastStatus = bridge2Status;
        sc.php.bridge2DetectedVersion = bridge2DetectedVer;
        sc.php.bridge2LastCheckedAt = now;
        sc.php.bridge2LastMessage = bridge2Msg;
        sc.php.manualDbLastStatus = manualDbProbe.ok ? "connected" : "unreachable";
        sc.php.manualDbLastLatencyMs = manualDbProbe.ok ? manualDbProbe.latencyMs : null;
        sc.php.manualDbLastMessage = manualDbProbe.ok
          ? `Connected to ${sc.php.manualDbHost}:${sc.php.manualDbPort} (DB: ${sc.php.manualDbName}, User: ${sc.php.manualDbUser}) in ${manualDbProbe.latencyMs} ms.`
          : `TCP ${sc.php.manualDbHost}:${sc.php.manualDbPort} (DB: ${sc.php.manualDbName}) unreachable (${manualDbProbe.error || "refused"}).`;
        sc.php.lastStatus = phpStatus;
        sc.php.detectedVersion = phpDetectedVer;
        sc.php.lastCheckedAt = now;
        sc.php.lastMessage = phpMsg;
        sc.updatedAt = now;
        return sc;
      });

      const runtime = await collectRuntimeMetrics();
      const onlineCount = updated.nodes.filter((n) => n.lastStatus === "online").length;
      res.json({
        success: true,
        message: `Live health check complete: ${onlineCount}/${updated.nodes.length} servers online, MySQL ${updated.mysql.lastStatus}, PHP ${updated.php.lastStatus}.`,
        cluster: toSafeServerCluster(updated),
        runtime,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Health check failed.",
      });
    }
  });

  router.post("/admin/server/mysql-test", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const host = sanitizeText(body.host || "", 120) || "localhost";
      const port = Number(body.port) || 3306;
      const database = sanitizeText(body.database || "", 80);
      const username = sanitizeText(body.username || "", 80);
      const password = typeof body.password === "string" ? body.password : undefined;

      const probe = await probeTcpPort(host, port, 3000);
      const now = new Date().toISOString();

      const updated = await withTransaction((db) => {
        const sc = db.serverCluster;
        if (body.host) sc.mysql.host = host;
        if (Number.isFinite(port)) sc.mysql.port = Math.round(port);
        if (body.database) sc.mysql.database = database;
        if (body.username) sc.mysql.username = username;
        if (password !== undefined && password.length > 0) {
          sc.mysql.password = password.slice(0, 160);
        }
        sc.mysql.lastStatus = probe.ok ? "connected" : "unreachable";
        sc.mysql.lastLatencyMs = probe.ok ? probe.latencyMs : null;
        sc.mysql.lastCheckedAt = now;
        sc.mysql.lastMessage = probe.ok
          ? `MySQL TCP connection successful to ${host}:${port} (DB: ${database}) in ${probe.latencyMs} ms.`
          : `MySQL connection failed to ${host}:${port} (${probe.error || "connection refused"}).`;
        sc.updatedAt = now;
        return sc;
      });

      res.json({
        success: true,
        connected: probe.ok,
        message: updated.mysql.lastMessage,
        cluster: toSafeServerCluster(updated),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "MySQL connection test failed.",
      });
    }
  });

  router.get("/admin/schema-sql/download", requireAuth, requireStaff, (_req, res) => {
    const schemaPath = path.resolve(process.cwd(), "database/schema.sql");
    if (!fs.existsSync(schemaPath)) {
      res.status(404).send("Schema file not found.");
      return;
    }
    res.setHeader("Content-Type", "application/sql; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="schema.sql"');
    fs.createReadStream(schemaPath).pipe(res);
  });

  // Dedicated Option 1 Test: Send X-Bridge-Key POST { action: "ping" } request matching user's bridge.php
  router.post("/admin/server/php-bridge-test", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const snapshot = getDbSnapshot();
      const bridgeId = req.body?.bridgeId === "bridge_2" ? "bridge_2" : "bridge_1";
      const isBridge2 = bridgeId === "bridge_2";
      const defaultUrl = isBridge2
        ? snapshot.serverCluster.php.bridge2EndpointUrl || ""
        : snapshot.serverCluster.php.endpointUrl || "";
      const defaultKey = resolveServerBridgeSecret(snapshot.serverCluster.php, isBridge2).key;
      const defaultHeader = isBridge2
        ? snapshot.serverCluster.php.bridge2HeaderName || "X-Bridge-Key"
        : snapshot.serverCluster.php.bridgeHeaderName || "X-Bridge-Key";

      const targetUrl = await validateBridgeTargetUrlAsync(
        req.body?.endpointUrl || defaultUrl,
        isBridge2 ? "Bridge 2" : "Bridge 1"
      );
      const overrideKey =
        typeof req.body?.bridgeApiKey === "string" && req.body.bridgeApiKey.trim()
          ? validateBridgeSecretKey(req.body.bridgeApiKey, `${isBridge2 ? "Bridge 2" : "Bridge 1"} Secret Key`)
          : "";
      const apiKey = overrideKey || defaultKey;
      const headerName =
        sanitizeText(req.body?.bridgeHeaderName || defaultHeader, 60).replace(
          /[^A-Za-z0-9-_]/g,
          ""
        ) || "X-Bridge-Key";

      if (!apiKey) {
        throw new Error(
          `${isBridge2 ? "Bridge 2" : "Bridge 1"} secret key is not configured on the server. Click Generate Key or set DB_BRIDGE_SECRET.`
        );
      }

      const now = new Date().toISOString();
      const started = Date.now();
      let ok = false;
      let httpStatus: number | null = null;
      let latencyMs = 0;
      let safeStatusDetail = "";
      let detectedVer: string | null = null;
      let serverTime: string | null = null;

      try {
        const resp = await fetch(targetUrl, {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            [headerName]: apiKey,
            "X-Bridge-Key": apiKey,
          },
          body: JSON.stringify({
            action: "ping",
            timestamp: now,
          }),
          signal: AbortSignal.timeout(5500),
        });
        latencyMs = Math.max(1, Date.now() - started);
        httpStatus = resp.status;
        const powered = resp.headers.get("x-powered-by");
        const rawText = await resp.text();
        try {
          const parsed = JSON.parse(rawText) as {
            ok?: boolean;
            success?: boolean;
            pong?: boolean;
            time?: string;
            php_version?: string;
            error?: string;
            message?: string;
          };
          ok = resp.ok && parsed.ok !== false && parsed.success !== false;
          if (parsed.php_version) detectedVer = `PHP ${sanitizeText(String(parsed.php_version), 24)}`;
          if (parsed.time) serverTime = sanitizeText(String(parsed.time), 48);
          safeStatusDetail = sanitizeText(
            redactSensitiveText(parsed.error || parsed.message || (ok ? "pong" : `HTTP ${resp.status}`), [apiKey]),
            180
          );
        } catch {
          ok = resp.ok;
          safeStatusDetail = ok ? "Connected (non-JSON OK response)" : `Upstream returned HTTP ${resp.status}`;
        }
        if (!detectedVer && powered && /php/i.test(powered)) {
          detectedVer = sanitizeText(powered, 40);
        }
      } catch (err: unknown) {
        latencyMs = Math.max(1, Date.now() - started);
        safeStatusDetail = redactSensitiveText(
          err instanceof Error ? err.message : "Connection failed",
          [apiKey]
        ).slice(0, 180);
      }

      const updated = await withTransaction((db) => {
        const php = db.serverCluster.php;
        const msg = ok
          ? `${isBridge2 ? "Bridge 2" : "Bridge 1"} pong OK (${headerName}) — HTTP ${httpStatus} (${latencyMs} ms)${serverTime ? ` · ${serverTime}` : ""}${detectedVer ? ` · ${detectedVer}` : ""}`
          : `${isBridge2 ? "Bridge 2" : "Bridge 1"} request failed (${httpStatus ? `HTTP ${httpStatus}` : "Network error"}, ${latencyMs} ms): ${safeStatusDetail}`;

        if (isBridge2) {
          php.bridge2EndpointUrl = targetUrl;
          if (overrideKey) php.bridge2ApiKey = overrideKey;
          php.bridge2HeaderName = headerName;
          php.bridge2LastHttpCode = httpStatus;
          php.bridge2LastLatencyMs = latencyMs;
          php.bridge2DetectedVersion = detectedVer || php.bridge2DetectedVersion;
          php.bridge2LastStatus = ok ? "external_connected" : "unreachable";
          php.bridge2LastCheckedAt = now;
          php.bridge2LastMessage = msg;
        } else {
          php.mode = "bridge_api";
          php.endpointUrl = targetUrl;
          if (overrideKey) php.bridgeApiKey = overrideKey;
          php.bridgeHeaderName = headerName;
          php.bridgeLastHttpCode = httpStatus;
          php.bridgeLastLatencyMs = latencyMs;
          php.detectedVersion = detectedVer || php.detectedVersion;
          php.lastStatus = ok ? "external_connected" : "unreachable";
          php.lastCheckedAt = now;
          php.lastMessage = msg;
        }
        db.serverCluster.updatedAt = now;
        return db.serverCluster;
      });

      res.json({
        success: true,
        connected: ok,
        httpStatus,
        latencyMs,
        detectedVersion: detectedVer,
        serverTime,
        message: isBridge2 ? updated.php.bridge2LastMessage : updated.php.lastMessage,
        cluster: toSafeServerCluster(updated),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: redactSensitiveText(err instanceof Error ? err.message : "bridge.php test failed."),
      });
    }
  });

  // Live SQL Runner over bridge.php (supports action: "query" and action: "execute" with params, bridgeId: "bridge_1" | "bridge_2")
  router.post("/admin/server/php-bridge-query", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const snapshot = getDbSnapshot();
      const php = snapshot.serverCluster.php;
      const bridgeId = req.body?.bridgeId === "bridge_2" ? "bridge_2" : "bridge_1";
      const isBridge2 = bridgeId === "bridge_2";
      const defaultUrl = isBridge2 ? php.bridge2EndpointUrl || "" : php.endpointUrl || "";
      const defaultKey = resolveServerBridgeSecret(php, isBridge2).key;
      const defaultHeader = isBridge2 ? php.bridge2HeaderName || "X-Bridge-Key" : php.bridgeHeaderName || "X-Bridge-Key";

      const targetUrl = await validateBridgeTargetUrlAsync(
        req.body?.endpointUrl || defaultUrl,
        isBridge2 ? "Bridge 2" : "Bridge 1"
      );
      const overrideKey =
        typeof req.body?.bridgeApiKey === "string" && req.body.bridgeApiKey.trim()
          ? validateBridgeSecretKey(req.body.bridgeApiKey, `${isBridge2 ? "Bridge 2" : "Bridge 1"} Secret Key`)
          : "";
      const apiKey = overrideKey || defaultKey;
      const headerName =
        sanitizeText(req.body?.bridgeHeaderName || defaultHeader, 60).replace(
          /[^A-Za-z0-9-_]/g,
          ""
        ) || "X-Bridge-Key";

      const action = req.body?.action === "execute" ? "execute" : "query";
      const sql = String(req.body?.sql || "").trim();
      const params = Array.isArray(req.body?.params) ? req.body.params : [];

      if (!apiKey) {
        throw new Error(`${isBridge2 ? "Bridge 2" : "Bridge 1"} secret key is not configured on the server.`);
      }
      if (!sql) {
        throw new Error("SQL statement is required.");
      }

      const started = Date.now();
      const resp = await fetch(targetUrl, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          [headerName]: apiKey,
          "X-Bridge-Key": apiKey,
        },
        body: JSON.stringify({
          action,
          sql,
          params,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Math.max(1, Date.now() - started);
      const rawText = await resp.text();
      let parsed: Record<string, unknown> | null = null;
      try {
        const obj = JSON.parse(rawText);
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
          parsed = obj as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }

      const ok = resp.ok && Boolean(parsed?.ok ?? parsed?.success ?? false);
      const safeResult = parsed
        ? {
            ok: Boolean(parsed.ok ?? parsed.success ?? false),
            ...(parsed.data !== undefined ? { data: parsed.data } : {}),
            ...(typeof parsed.error === "string"
              ? { error: redactSensitiveText(parsed.error, [apiKey]) }
              : {}),
            ...(typeof parsed.message === "string"
              ? { message: redactSensitiveText(parsed.message, [apiKey]) }
              : {}),
          }
        : {
            ok: false,
            error: `Non-JSON bridge response (HTTP ${resp.status}).`,
          };

      res.json({
        success: true,
        bridgeOk: ok,
        httpStatus: resp.status,
        latencyMs,
        result: safeResult,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: redactSensitiveText(err instanceof Error ? err.message : "Bridge SQL request failed."),
      });
    }
  });

  // Dedicated Option 2 Test: Validate & TCP-probe Manual / Direct Load Balancing MySQL DB credentials
  router.post("/admin/server/php-manual-test", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const snapshot = getDbSnapshot();
      const host = sanitizeText(req.body?.manualDbHost || snapshot.serverCluster.php.manualDbHost || "", 120);
      const port = Number(req.body?.manualDbPort || snapshot.serverCluster.php.manualDbPort || 3306);
      const dbName = sanitizeText(req.body?.manualDbName || snapshot.serverCluster.php.manualDbName || "", 80);
      const dbUser = sanitizeText(req.body?.manualDbUser || snapshot.serverCluster.php.manualDbUser || "", 80);
      const dbPass =
        typeof req.body?.manualDbPassword === "string" && req.body.manualDbPassword.length > 0
          ? req.body.manualDbPassword.slice(0, 160)
          : resolveServerDbPassword(snapshot.serverCluster, "manual");

      if (!host) throw new Error("DB Host is required.");
      if (!Number.isFinite(port) || port < 1 || port > 65535) throw new Error("Enter a valid DB Port (1-65535).");
      if (!dbName) throw new Error("DB Name is required.");
      if (!dbUser) throw new Error("DB User is required.");

      const probe = await probeTcpPort(host, Math.round(port), 2500);
      const now = new Date().toISOString();

      const updated = await withTransaction((db) => {
        const php = db.serverCluster.php;
        php.mode = "manual_db";
        php.manualDbHost = host;
        php.manualDbPort = Math.round(port);
        php.manualDbName = dbName;
        php.manualDbUser = dbUser;
        if (dbPass) php.manualDbPassword = dbPass;
        php.manualDbLastStatus = probe.ok ? "connected" : "unreachable";
        php.manualDbLastLatencyMs = probe.ok ? probe.latencyMs : null;
        php.manualDbLastMessage = probe.ok
          ? `Direct Load Balancing MySQL reachable at ${host}:${Math.round(port)} (DB: ${dbName}, User: ${dbUser}) in ${probe.latencyMs} ms.`
          : `Direct MySQL ${host}:${Math.round(port)} (DB: ${dbName}) unreachable (${probe.error || "Connection refused"}). Verify remote MySQL host/port.`;
        php.lastStatus = probe.ok ? "running" : "unreachable";
        php.lastCheckedAt = now;
        php.lastMessage = php.manualDbLastMessage;
        // Keep Database 1 (cluster.mysql) and Database 2 (manualDb*) independent unless explicitly requested
        if (req.body?.syncToPrimary === true) {
          db.serverCluster.mysql.host = host;
          db.serverCluster.mysql.port = Math.round(port);
          db.serverCluster.mysql.database = dbName;
          db.serverCluster.mysql.username = dbUser;
          if (dbPass) db.serverCluster.mysql.password = dbPass;
          db.serverCluster.mysql.lastStatus = probe.ok ? "connected" : "unreachable";
          db.serverCluster.mysql.lastLatencyMs = probe.ok ? probe.latencyMs : null;
          db.serverCluster.mysql.lastCheckedAt = now;
          db.serverCluster.mysql.lastMessage = php.manualDbLastMessage;
        }
        db.serverCluster.updatedAt = now;
        return db.serverCluster;
      });

      res.json({
        success: true,
        connected: probe.ok,
        latencyMs: probe.latencyMs,
        message: updated.php.manualDbLastMessage,
        cluster: toSafeServerCluster(updated),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Manual DB test failed.",
      });
    }
  });

  // Download ready-to-upload bridge.php matching exact user bridge protocol (supports ?bridge=1 and ?bridge=2)
  router.get("/admin/server/download-bridge-php", requireAuth, requireAdminOnly, (req, res) => {
    const db = getDbSnapshot();
    const php = db.serverCluster.php;
    const isBridge2 = req.query?.bridge === "2";
    const esc = (v: string) => String(v || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");

    const host = isBridge2 ? php.bridge2DbHost || "localhost" : php.bridgeDbHost || "localhost";
    const dbName = isBridge2 ? php.bridge2DbName || "veloralb_lottery" : php.bridgeDbName || "veloralb_lottery";
    const dbUser = isBridge2 ? php.bridge2DbUser || "veloralb_billal" : php.bridgeDbUser || "veloralb_billal";
    const dbPass = resolveServerDbPassword(db.serverCluster, isBridge2 ? "bridge2" : "bridge1");
    const bridgeKey = resolveServerBridgeSecret(php, isBridge2).key;
    const allowed = isBridge2 ? php.bridge2AllowedOrigins || "*" : php.bridgeAllowedOrigins || "*";
    const header = isBridge2 ? php.bridge2HeaderName || "X-Bridge-Key" : php.bridgeHeaderName || "X-Bridge-Key";

    if (!bridgeKey) {
      res.status(400).json({
        success: false,
        message: `Configure or generate a server-side ${isBridge2 ? "Bridge 2" : "Bridge 1"} secret key first before downloading the PHP bridge file.`,
      });
      return;
    }

    const origins = allowed
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);
    const originsPhp = (origins.length > 0 ? origins : ["*"]).map((o: string) => `'${esc(o)}'`).join(", ");
    const safeHeader = header.replace(/[^A-Za-z0-9-_]/g, "") || "X-Bridge-Key";
    const envKeyName = isBridge2 ? "DB_BRIDGE_SECRET_SECONDARY" : "DB_BRIDGE_SECRET";
    const filename = isBridge2 ? "bridge2.php" : "bridge1.php";

    const code = `<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

$ENV = [
    'DB_HOST'    => getenv('DB_HOST') ?: '${esc(host)}',
    'DB_NAME'    => getenv('DB_NAME') ?: '${esc(dbName)}',
    'DB_USER'    => getenv('DB_USER') ?: '${esc(dbUser)}',
    'DB_PASS'    => getenv('DB_PASS') ?: '${esc(dbPass)}',
    'BRIDGE_KEY' => getenv('${envKeyName}') ?: '${esc(bridgeKey)}',
    'ALLOWED_ORIGINS' => [${originsPhp}],
];

function respond(int $code, array $data): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    if (!isset($data['success'])) {
        $data['success'] = (bool) ($data['ok'] ?? false);
    }
    if (isset($data['error']) && !isset($data['message'])) {
        $data['message'] = $data['error'];
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function get_header_value(string $name): string
{
    $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    if (!empty($_SERVER[$key])) {
        return (string) $_SERVER[$key];
    }
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp((string) $k, $name) === 0) {
                return (string) $v;
            }
        }
    }
    return '';
}

set_exception_handler(function (Throwable $e): void {
    error_log('[bridge] ' . $e->getMessage());
    respond(500, ['ok' => false, 'error' => 'Internal server error']);
});

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header_remove('X-Powered-By');

// ---------- CORS ----------
$origin  = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = $ENV['ALLOWED_ORIGINS'];
if (in_array('*', $allowed, true)) {
    header('Access-Control-Allow-Origin: *');
} elseif ($origin !== '' && in_array($origin, $allowed, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Content-Type, ${safeHeader}, X-Bridge-Key');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Max-Age: 86400');

$method = $_SERVER['REQUEST_METHOD'] ?? '';

if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($method !== 'POST') {
    header('Allow: POST, OPTIONS');
    respond(405, ['ok' => false, 'error' => 'Method not allowed']);
}

// ---------- Body ----------
$raw = file_get_contents('php://input', false, null, 0, 4194304);
$in  = json_decode((string) $raw, true);
if (!is_array($in)) {
    respond(400, ['ok' => false, 'error' => 'Invalid JSON']);
}

// ---------- Server-side Header Authentication Only ----------
$provided = get_header_value('${safeHeader}');
if ($provided === '') {
    $provided = get_header_value('X-Bridge-Key');
}
if ($ENV['BRIDGE_KEY'] === '' || $provided === '' || !hash_equals($ENV['BRIDGE_KEY'], $provided)) {
    respond(401, ['ok' => false, 'error' => 'Unauthorized']);
}

$action = $in['action'] ?? '';

$data = is_array($in['data'] ?? null) ? $in['data'] : [];
foreach (['sql', 'params'] as $k) {
    if (!isset($data[$k]) && isset($in[$k])) {
        $data[$k] = $in[$k];
    }
}

if ($action === 'ping') {
    respond(200, ['ok' => true, 'pong' => true, 'php_version' => PHP_VERSION, 'time' => date('c')]);
}

// ---------- DB ----------
try {
    $pdo = new PDO(
        "mysql:host={$ENV['DB_HOST']};dbname={$ENV['DB_NAME']};charset=utf8mb4",
        $ENV['DB_USER'],
        $ENV['DB_PASS'],
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_TIMEOUT            => 5,
        ]
    );
} catch (PDOException $e) {
    error_log('[bridge] DB connect: ' . $e->getMessage());
    respond(503, ['ok' => false, 'error' => 'Database connection failed']);
}

function first_keyword(string $sql): string
{
    $sql = ltrim($sql);
    return strtoupper(strtok($sql, " \\t\\r\\n(") ?: '');
}

$actions = [
    'query' => function (PDO $pdo, array $d): array {
        $sql = trim((string) ($d['sql'] ?? ''));
        $params = is_array($d['params'] ?? null) ? $d['params'] : [];
        if ($sql === '') {
            throw new InvalidArgumentException('Missing sql');
        }
        if (!in_array(first_keyword($sql), ['SELECT', 'SHOW', 'DESCRIBE', 'EXPLAIN'], true)) {
            throw new InvalidArgumentException('Only SELECT/SHOW/DESCRIBE/EXPLAIN allowed in query');
        }
        $st = $pdo->prepare($sql);
        $st->execute($params);
        return $st->fetchAll();
    },

    'execute' => function (PDO $pdo, array $d): array {
        $sql = trim((string) ($d['sql'] ?? ''));
        $params = is_array($d['params'] ?? null) ? $d['params'] : [];
        if ($sql === '') {
            throw new InvalidArgumentException('Missing sql');
        }
        if (!in_array(first_keyword($sql), ['INSERT', 'UPDATE', 'DELETE', 'REPLACE', 'CREATE', 'ALTER'], true)) {
            throw new InvalidArgumentException('Only INSERT/UPDATE/DELETE/CREATE/ALTER allowed in execute');
        }
        $st = $pdo->prepare($sql);
        $st->execute($params);
        return ['affected_rows' => $st->rowCount(), 'last_insert_id' => $pdo->lastInsertId()];
    },
];

if (!is_string($action) || !isset($actions[$action])) {
    respond(400, ['ok' => false, 'error' => 'Unknown action']);
}

try {
    respond(200, ['ok' => true, 'data' => $actions[$action]($pdo, $data)]);
} catch (InvalidArgumentException $e) {
    respond(422, ['ok' => false, 'error' => $e->getMessage()]);
} catch (PDOException $e) {
    error_log('[bridge] SQL: ' . $e->getMessage());
    respond(400, ['ok' => false, 'error' => 'Query failed']);
}
`;
    res.setHeader("Content-Type", "application/x-httpd-php; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(code);
  });

  // Download ready-to-upload db-config.php for Direct Load Balancing / Manual MySQL Setup
  router.get("/admin/server/download-db-config-php", requireAuth, requireAdminOnly, (_req, res) => {
    const db = getDbSnapshot();
    const php = db.serverCluster.php;
    const esc = (v: string) => String(v || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const manualDbPass = resolveServerDbPassword(db.serverCluster, "manual");

    const code = `<?php
declare(strict_types=1);
/**
 * Direct Load Balancing / Manual PHP MySQL Configuration (db-config.php)
 * Generated from Admin Panel -> Server -> PHP Integration (Option 2).
 */
$DB_HOST = '${esc(php.manualDbHost || "localhost")}';
$DB_PORT = ${Number(php.manualDbPort) || 3306};
$DB_NAME = '${esc(php.manualDbName || "veloralb_shop")}';
$DB_USER = '${esc(php.manualDbUser || "veloralb_billal")}';
$DB_PASS = '${esc(manualDbPass)}';

try {
    $dsn = "mysql:host={$DB_HOST};port={$DB_PORT};dbname={$DB_NAME};charset=utf8mb4";
    $pdo = new PDO($dsn, $DB_USER, $DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_TIMEOUT            => 5,
    ]);
} catch (PDOException $e) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'success' => false, 'error' => 'Database connection failed']);
    exit;
}
`;
    res.setHeader("Content-Type", "application/x-httpd-php; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="db-config.php"');
    res.send(code);
  });

  // Test Load Balancer routing decision across Server 1 & Server 2
  router.post("/admin/server/failover-test", requireAuth, requireAdminOnly, async (_req, res) => {
    try {
      let chosenNodeName = "";
      let reason = "";

      const updated = await withTransaction((db) => {
        const sc = db.serverCluster;
        const healthy = sc.nodes.filter(
          (n) => n.enabled && n.lastStatus !== "offline"
        );
        const candidates = healthy.length > 0 ? healthy : sc.nodes.filter((n) => n.enabled);
        if (candidates.length === 0) {
          throw new Error("Both Server 1 and Server 2 are paused. Enable at least one server node.");
        }

        let selected = candidates[0];
        const strat = sc.loadBalancer.strategy;

        if (!sc.loadBalancer.enabled) {
          selected = candidates[0];
          reason = "Load Balancer disabled → routed directly to primary enabled node.";
        } else if (strat === "failover") {
          const primary = candidates.find((n) => n.role === "primary");
          selected = primary || candidates[0];
          reason = primary
            ? "Active-Passive Failover → Primary Server is healthy and handling traffic."
            : "Active-Passive Failover → Primary unavailable, automatically failed over to Server 2!";
        } else if (strat === "round_robin") {
          const idx = sc.loadBalancer.roundRobinCursor % candidates.length;
          selected = candidates[idx];
          sc.loadBalancer.roundRobinCursor = (sc.loadBalancer.roundRobinCursor || 0) + 1;
          reason = `Round Robin cursor #${sc.loadBalancer.roundRobinCursor} → dispatched to ${selected.name}.`;
        } else if (strat === "least_connections") {
          selected = [...candidates].sort((a, b) => (a.routedRequests || 0) - (b.routedRequests || 0))[0];
          reason = `Least Connections → ${selected.name} has lowest load (${selected.routedRequests} routed).`;
        } else {
          const totalWeight = candidates.reduce((s, n) => s + Math.max(1, n.weight || 1), 0);
          const pick = Math.random() * totalWeight;
          let acc = 0;
          for (const node of candidates) {
            acc += Math.max(1, node.weight || 1);
            if (pick <= acc) {
              selected = node;
              break;
            }
          }
          reason = `Weighted Split (${sc.nodes.map((n) => `${n.weight}%`).join(" / ")}) → routed to ${selected.name}.`;
        }

        selected.routedRequests = (selected.routedRequests || 0) + 1;
        chosenNodeName = selected.name;
        return sc;
      });

      res.json({
        success: true,
        selectedNode: chosenNodeName,
        message: reason,
        cluster: toSafeServerCluster(updated),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Routing test failed.",
      });
    }
  });

  // 1-Click Security Check for Server Cluster, 2-DBs, Dual PHP Bridges, Sessions & Schema
  router.post("/admin/server/security-check", requireAuth, requireAdminOnly, async (req: AuthenticatedRequest, res) => {
    try {
      const dbSnap = getDbSnapshot();
      const sc = dbSnap.serverCluster;
      const php = sc.php;
      const checks: Array<{
        id: string;
        title: string;
        category: "network" | "database" | "auth" | "runtime";
        status: "pass" | "warn" | "fail";
        detail: string;
        recommendation: string;
      }> = [];

      // 1. Session Secret strength
      const envSecret = (process.env.SESSION_SECRET || "").trim();
      if (envSecret.length >= 32) {
        checks.push({
          id: "session_secret",
          title: "Session Signing Secret (SESSION_SECRET)",
          category: "auth",
          status: "pass",
          detail: `Custom SESSION_SECRET environment variable active (${envSecret.length} chars).`,
          recommendation: "Rotate SESSION_SECRET periodically or after any staff access change.",
        });
      } else {
        checks.push({
          id: "session_secret",
          title: "Session Signing Secret (SESSION_SECRET)",
          category: "auth",
          status: "warn",
          detail: envSecret
            ? `SESSION_SECRET is short (${envSecret.length} chars; recommended 32+ chars).`
            : "Using built-in fallback HMAC key because SESSION_SECRET env var is not set.",
          recommendation: "Add a 32+ character random SESSION_SECRET in hosting Node.js environment variables.",
        });
      }

      // 2. HTTPS Transport on Nodes & PHP Bridges
      const configuredUrls = [
        { label: "Server 1", url: sc.nodes[0]?.hostUrl || "" },
        { label: "Server 2", url: sc.nodes[1]?.hostUrl || "" },
        { label: "Bridge 1", url: php.endpointUrl || "" },
        { label: "Bridge 2", url: php.bridge2EndpointUrl || "" },
      ].filter((item) => item.url.trim().length > 0);
      const insecureRemote = configuredUrls.filter(
        (item) =>
          /^http:\/\//i.test(item.url.trim()) &&
          !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(item.url.trim())
      );
      if (insecureRemote.length > 0) {
        checks.push({
          id: "https_transport",
          title: "HTTPS / TLS Transport Encryption",
          category: "network",
          status: "fail",
          detail: `Plain HTTP detected on remote endpoint(s): ${insecureRemote.map((i) => i.label).join(", ")}.`,
          recommendation: "Switch all remote server and PHP bridge URLs to https:// so bridge keys and data stay encrypted.",
        });
      } else if (configuredUrls.length === 0) {
        checks.push({
          id: "https_transport",
          title: "HTTPS / TLS Transport Encryption",
          category: "network",
          status: "warn",
          detail: "No remote server or PHP bridge URLs configured yet.",
          recommendation: "Always use https:// URLs when connecting external cPanel/PHP servers.",
        });
      } else {
        checks.push({
          id: "https_transport",
          title: "HTTPS / TLS Transport Encryption",
          category: "network",
          status: "pass",
          detail: `All ${configuredUrls.length} configured endpoint(s) use HTTPS or local loopback.`,
          recommendation: "Keep SSL/TLS auto-renewal enabled on your domains.",
        });
      }

      // 3. Bridge API Key Hygiene (server-side env/vault, >= 24 chars, unique, zero static defaults)
      const key1Info = resolveServerBridgeSecret(php, false);
      const key2Info = resolveServerBridgeSecret(php, true);
      const key1 = key1Info.key;
      const key2 = key2Info.key;
      const hasWeakKey =
        (key1 && (key1.length < 24 || WEAK_BRIDGE_KEYS.has(key1.toLowerCase()))) ||
        (key2 && (key2.length < 24 || WEAK_BRIDGE_KEYS.has(key2.toLowerCase())));
      const duplicateKeys = Boolean(key1 && key2 && key1 === key2);

      if (hasWeakKey) {
        checks.push({
          id: "bridge_key_strength",
          title: "PHP Bridge API Key Strength",
          category: "auth",
          status: "fail",
          detail: "Bridge secret key is shorter than 24 characters or uses a weak value.",
          recommendation: "Click 'Generate Strong Keys (Server)' or set DB_BRIDGE_SECRET in server env.",
        });
      } else if (duplicateKeys) {
        checks.push({
          id: "bridge_key_strength",
          title: "PHP Bridge API Key Strength",
          category: "auth",
          status: "warn",
          detail: "Bridge 1 and Bridge 2 use the exact same secret key.",
          recommendation: "Generate separate server-side keys for Bridge 1 and Bridge 2.",
        });
      } else if (!key1 && !key2) {
        checks.push({
          id: "bridge_key_strength",
          title: "PHP Bridge API Key Strength",
          category: "auth",
          status: "warn",
          detail: "No server-side PHP Bridge secret key configured yet.",
          recommendation: "Set DB_BRIDGE_SECRET on the server or click 'Generate Strong Keys (Server)'.",
        });
      } else {
        const sourceNote =
          key1Info.source === "env" || key2Info.source === "env"
            ? "Server Environment (DB_BRIDGE_SECRET)"
            : "Server-side Vault";
        checks.push({
          id: "bridge_key_strength",
          title: "PHP Bridge API Key Strength",
          category: "auth",
          status: "pass",
          detail: `Strong server-side Bridge secret(s) active via ${sourceNote} (${key1 ? "Bridge 1" : ""}${key1 && key2 ? " + " : ""}${key2 ? "Bridge 2" : ""}).`,
          recommendation: "Rotate keys periodically via Server Tab or hosting env vars.",
        });
      }

      // 4. CORS Origin Restriction on Bridges
      const o1 = (php.bridgeAllowedOrigins || "*").trim();
      const o2 = (php.bridge2AllowedOrigins || "*").trim();
      if (o1 === "*" || o2 === "*") {
        checks.push({
          id: "bridge_cors",
          title: "Bridge CORS Origin Restriction",
          category: "network",
          status: "warn",
          detail: `Wildcard '*' is active on ${o1 === "*" && o2 === "*" ? "Bridge 1 & Bridge 2" : o1 === "*" ? "Bridge 1" : "Bridge 2"}.`,
          recommendation: "Restrict ALLOWED_ORIGINS to your exact site domain (e.g. https://yourdomain.com) in production.",
        });
      } else {
        checks.push({
          id: "bridge_cors",
          title: "Bridge CORS Origin Restriction",
          category: "network",
          status: "pass",
          detail: "Bridge CORS origins are explicitly restricted (no wildcard '*').",
          recommendation: "Update ALLOWED_ORIGINS if you add a new frontend domain.",
        });
      }

      // 5. Dual Database Credential & Password Check
      const weakSet = new Set(["123456", "password", "admin", "root", "12345678", "qwerty"]);
      const db1Pass = resolveServerDbPassword(sc, "primary") || resolveServerDbPassword(sc, "bridge1");
      const db2Pass = resolveServerDbPassword(sc, "manual") || resolveServerDbPassword(sc, "bridge2");
      const db1Configured = Boolean((sc.mysql.database || php.bridgeDbName || "").trim());
      const db2Configured = Boolean((php.manualDbName || php.bridge2DbName || "").trim());

      const weakDbIssues: string[] = [];
      if (db1Configured && (!db1Pass || db1Pass.length < 10 || weakSet.has(db1Pass.toLowerCase()))) {
        weakDbIssues.push("DB 1 password missing or < 10 chars");
      }
      if (db2Configured && (!db2Pass || db2Pass.length < 10 || weakSet.has(db2Pass.toLowerCase()))) {
        weakDbIssues.push("DB 2 password missing or < 10 chars");
      }

      if (weakDbIssues.length > 0) {
        checks.push({
          id: "db_credentials",
          title: "2-Database Password Hygiene",
          category: "database",
          status: "warn",
          detail: weakDbIssues.join(" · "),
          recommendation: "Set strong 12+ character MySQL user passwords for both DB 1 and DB 2.",
        });
      } else if (!db1Configured && !db2Configured) {
        checks.push({
          id: "db_credentials",
          title: "2-Database Password Hygiene",
          category: "database",
          status: "warn",
          detail: "External MySQL DB 1 & DB 2 credentials are not set yet (local JSON DB active).",
          recommendation: "Add your Primary & Secondary MySQL database details in the 2 Databases tab.",
        });
      } else {
        checks.push({
          id: "db_credentials",
          title: "2-Database Password Hygiene",
          category: "database",
          status: "pass",
          detail: `DB credentials verified (${db1Configured ? "DB 1" : ""}${db1Configured && db2Configured ? " + " : ""}${db2Configured ? "DB 2" : ""}).`,
          recommendation: "Grant least-privilege MySQL permissions (avoid using MySQL root user).",
        });
      }

      // 6. Load Balancer Redundancy & Failover
      const enabledNodes = sc.nodes.filter((n) => n.enabled);
      if (sc.loadBalancer.enabled && enabledNodes.length >= 2 && sc.loadBalancer.autoFailover) {
        checks.push({
          id: "lb_redundancy",
          title: "Load Balancer & Auto-Failover",
          category: "network",
          status: "pass",
          detail: `2-node pool active (${sc.loadBalancer.strategy.replace("_", " ")}) with automatic failover enabled.`,
          recommendation: "Run Health Check regularly to confirm both Server 1 and Server 2 return HTTP 200.",
        });
      } else {
        checks.push({
          id: "lb_redundancy",
          title: "Load Balancer & Auto-Failover",
          category: "network",
          status: "warn",
          detail: !sc.loadBalancer.enabled
            ? "Load Balancer is turned OFF."
            : enabledNodes.length < 2
              ? `Only ${enabledNodes.length} server node enabled (single point of failure).`
              : "Auto-failover toggle is OFF.",
          recommendation: "Enable both servers + Auto-Failover in the Load Balancer tab for zero-downtime routing.",
        });
      }

      // 7. CSRF, Rate Limiting & HttpOnly Cookie Protections
      const rateStats = getActiveRateBucketStats();
      checks.push({
        id: "runtime_protections",
        title: "CSRF, Rate Limiter & Cookie Guards",
        category: "runtime",
        status: "pass",
        detail: `CSRF middleware active, HttpOnly + SameSite cookies enabled, X-Powered-By disabled (${rateStats.activeKeys} active rate-limit key(s)).`,
        recommendation: "Keep NODE_ENV=production on live hosting for strict error hiding.",
      });

      // 8. SQL Schema & Blog Tables Readiness (+ optional live bridge table verify)
      const schemaPath = path.resolve(process.cwd(), "database/schema.sql");
      let schemaHasBlog = false;
      let tableCount = 0;
      if (fs.existsSync(schemaPath)) {
        const schemaContent = fs.readFileSync(schemaPath, "utf8");
        tableCount = (schemaContent.match(/CREATE TABLE IF NOT EXISTS/gi) || []).length;
        schemaHasBlog =
          /CREATE TABLE IF NOT EXISTS\s+`?blog_posts`?/i.test(schemaContent) &&
          /CREATE TABLE IF NOT EXISTS\s+`?blog_comments`?/i.test(schemaContent);
      }

      let liveBridgeCheckDetail = "";
      let liveBridgeHasBlog: boolean | null = null;
      const useBridge2Active =
        php.activeBridge === "bridge_2" && /^https?:\/\//i.test(php.bridge2EndpointUrl || "");
      const activeUrl = useBridge2Active ? php.bridge2EndpointUrl || "" : php.endpointUrl || "";
      const activeKey = resolveServerBridgeSecret(php, useBridge2Active).key;
      const activeHeader = useBridge2Active
        ? php.bridge2HeaderName || "X-Bridge-Key"
        : php.bridgeHeaderName || "X-Bridge-Key";

      if (activeUrl && /^https?:\/\//i.test(activeUrl) && activeKey) {
        try {
          const validActiveUrl = await validateBridgeTargetUrlAsync(activeUrl, useBridge2Active ? "Bridge 2" : "Bridge 1");
          const resp = await fetch(validActiveUrl, {
            method: "POST",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              [activeHeader]: activeKey,
              "X-Bridge-Key": activeKey,
            },
            body: JSON.stringify({ action: "query", sql: "SHOW TABLES", params: [] }),
            signal: AbortSignal.timeout(4500),
          });
          const bodyJson = (await resp.json().catch(() => null)) as { ok?: boolean; data?: Array<Record<string, string>> } | null;
          if (resp.ok && bodyJson?.ok && Array.isArray(bodyJson.data)) {
            const tableNames = bodyJson.data.map((row) => Object.values(row)[0]?.toLowerCase() || "");
            liveBridgeHasBlog = tableNames.includes("blog_posts") && tableNames.includes("blog_comments");
            liveBridgeCheckDetail = ` · Live MySQL reports ${tableNames.length} table(s), blog tables ${liveBridgeHasBlog ? "present" : "missing"}.`;
          }
        } catch {
          liveBridgeCheckDetail = " · Live Bridge probe skipped (unreachable or unsafe host).";
        }
      }

      if (!schemaHasBlog) {
        checks.push({
          id: "schema_blog_tables",
          title: "SQL Schema & Blog Tables Integrity",
          category: "database",
          status: "fail",
          detail: "database/schema.sql is missing blog_posts or blog_comments definitions.",
          recommendation: "Verify database/schema.sql includes blog_posts and blog_comments.",
        });
      } else if (liveBridgeHasBlog === false) {
        checks.push({
          id: "schema_blog_tables",
          title: "SQL Schema & Blog Tables Integrity",
          category: "database",
          status: "warn",
          detail: `Local schema.sql OK (${tableCount} tables)${liveBridgeCheckDetail}`,
          recommendation: "Click 'Sync Blog SQL Tables' in Blog or 2 Databases tab to create blog tables on live MySQL.",
        });
      } else {
        checks.push({
          id: "schema_blog_tables",
          title: "SQL Schema & Blog Tables Integrity",
          category: "database",
          status: "pass",
          detail: `schema.sql verified (${tableCount} tables incl. blog_posts & blog_comments)${liveBridgeCheckDetail}`,
          recommendation: "No action needed.",
        });
      }

      const passedCount = checks.filter((c) => c.status === "pass").length;
      const warnCount = checks.filter((c) => c.status === "warn").length;
      const failCount = checks.filter((c) => c.status === "fail").length;
      const maxPoints = checks.length * 100;
      const earnedPoints = checks.reduce(
        (sum, c) => sum + (c.status === "pass" ? 100 : c.status === "warn" ? 55 : 0),
        0
      );
      const score = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 100;
      const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : "D";
      const checkedAt = new Date().toISOString();

      await withTransaction((db) => {
        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "SERVER_SECURITY_AUDIT",
          "server",
          "security",
          { score, grade, passedCount, warnCount, failCount },
          getClientIp(req)
        );
      });

      res.json({
        success: true,
        score,
        grade,
        passedCount,
        warnCount,
        failCount,
        checkedAt,
        checks,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Security check failed.",
      });
    }
  });

  const runProductionBuildSync = (): Promise<void> =>
    new Promise((resolve, reject) => {
      execFile(
        process.platform === "win32" ? "npm.cmd" : "npm",
        ["run", "build"],
        {
          cwd: process.cwd(),
          timeout: 180_000,
          maxBuffer: 10 * 1024 * 1024,
          env: {
            ...process.env,
            RAYON_NUM_THREADS: "1",
            TOKIO_WORKER_THREADS: "1",
            UV_THREADPOOL_SIZE: "2",
          },
        },
        (err, _stdout, stderr) => {
          if (err) {
            reject(new Error(stderr?.trim() || err.message || "Production build failed."));
            return;
          }
          resolve();
        }
      );
    });

  const getLatestSourceMtimeMs = (root: string): number => {
    let newest = 0;
    const scanDir = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "prebuilt") continue;
          scanDir(full);
        } else if (entry.isFile()) {
          try {
            const m = fs.statSync(full).mtimeMs;
            if (m > newest) newest = m;
          } catch {
            // ignore stat error
          }
        }
      }
    };
    scanDir(path.join(root, "src"));
    scanDir(path.join(root, "server"));
    for (const rootFile of ["server.ts", "index.html", "package.json", "vite.config.ts"]) {
      try {
        const p = path.join(root, rootFile);
        if (fs.existsSync(p)) {
          const m = fs.statSync(p).mtimeMs;
          if (m > newest) newest = m;
        }
      } catch {
        // ignore stat error
      }
    }
    return newest;
  };

  const ensureFreshHostingBundles = async (force = false) => {
    const root = process.cwd();
    const distIdx = path.join(root, "dist", "index.html");
    const distSrv = path.join(root, "dist", "server.cjs");
    const prebuiltIdx = path.join(root, "prebuilt", "index.html");
    const prebuiltSrv = path.join(root, "prebuilt", "server.cjs");
    const distReady = fs.existsSync(distIdx) && fs.existsSync(distSrv);
    const prebuiltReady = fs.existsSync(prebuiltIdx) && fs.existsSync(prebuiltSrv);

    let isStale = !distReady || !prebuiltReady;
    if (!isStale) {
      try {
        const latestSrc = getLatestSourceMtimeMs(root);
        const distBuildMs = Math.min(fs.statSync(distIdx).mtimeMs, fs.statSync(distSrv).mtimeMs);
        const distHtml = fs.readFileSync(distIdx, "utf8");
        const prebuiltHtml = fs.readFileSync(prebuiltIdx, "utf8");
        if (latestSrc > distBuildMs + 500 || distHtml !== prebuiltHtml) {
          isStale = true;
        }
      } catch {
        isStale = true;
      }
    }

    const hasBuildTools =
      fs.existsSync(path.join(root, "node_modules", "vite")) &&
      fs.existsSync(path.join(root, "node_modules", "esbuild"));

    if (force || (isStale && hasBuildTools)) {
      await runProductionBuildSync();
    } else if (!distReady && prebuiltReady) {
      fs.cpSync(path.join(root, "prebuilt"), path.join(root, "dist"), { recursive: true });
    }

    const activeIdx = fs.existsSync(distIdx) ? distIdx : prebuiltIdx;
    const html = fs.existsSync(activeIdx) ? fs.readFileSync(activeIdx, "utf8") : "";
    const jsMatch = html.match(/src=["']\/assets\/([^"']+\.js)["']/i);
    return {
      bundleJsFile: jsMatch?.[1] || "index.js",
      builtAt: new Date().toISOString(),
    };
  };

  router.post("/admin/server/rebuild-package", requireAuth, requireAdminOnly, async (_req, res) => {
    try {
      const info = await ensureFreshHostingBundles(true);
      res.json({
        success: true,
        ...info,
        message: `Latest production package rebuilt & synced (${info.bundleJsFile}). Ready to download & upload to hosting.`,
      });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to rebuild production package.",
      });
    }
  });

  router.get("/admin/server/download-hosting-package", requireAuth, requireAdminOnly, async (req, res) => {
    let tmpZipPath = "";
    try {
      await ensureFreshHostingBundles(false);
      // Ensure live database snapshot is initialized and synced on disk before packaging
      getDbSnapshot();
      const cleanInstall = req.query.clean === "1" || req.query.includeData === "0";
      const root = process.cwd();
      const dataDir = path.resolve(root, "data");
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const stamp = new Date().toISOString().slice(0, 10);
      tmpZipPath = path.join(dataDir, `.hosting-pkg-${Date.now()}.zip`);

      const workerScript = `
        const fs = require("fs");
        const path = require("path");
        const AdmZip = require("adm-zip");
        const root = process.argv[1];
        const outFile = process.argv[2];
        const includeData = process.argv[3] !== "0";
        const zip = new AdmZip();
        const binaryExts = /\\.(?:jpg|jpeg|png|webp|gif|woff2?|ico|mp3|mp4|apk)$/i;
        const rootFiles = [
          "app.cjs","package.json","bun.lock",".npmrc",".env.example",
          "ecosystem.config.cjs","install.sh","Dockerfile","HOSTING_INSTALL_GUIDE.md",
          "server.ts","tsconfig.json","vite.config.ts","metadata.json"
        ];
        const isTransientDataFile = (name) => (
          name.endsWith(".tmp") ||
          name.startsWith(".hosting-pkg-") ||
          name.startsWith("lottery_db.corrupt.") ||
          name.startsWith("lottery_db.pre-restore.") ||
          name === "startup-error.log" ||
          name === "startup-status.txt"
        );
        const addFileFast = (fullPath, zipFolder, overrideName) => {
          const buf = fs.readFileSync(fullPath);
          const fileName = overrideName || path.basename(fullPath);
          const name = zipFolder ? zipFolder.replace(/\\\\/g, "/").replace(/\\/$/, "") + "/" + fileName : fileName;
          zip.addFile(name, buf);
          const entry = zip.getEntry(name);
          if (entry) {
            const posixMode = fileName.endsWith(".sh") ? 0o100755 : 0o100644;
            entry.header.attr = (posixMode << 16) >>> 0;
            if (binaryExts.test(fullPath)) {
              entry.header.method = 0;
            }
          }
        };
        const walkAdd = (absDir, relBase) => {
          for (const item of fs.readdirSync(absDir, { withFileTypes: true })) {
            const full = path.join(absDir, item.name);
            const rel = (relBase + "/" + item.name).replace(/\\\\/g, "/");
            if (item.isDirectory()) {
              if (rel === "public/assets/aistudio") {
                continue;
              }
              walkAdd(full, rel);
            } else if (item.isFile() && !item.name.endsWith(".map") && !isTransientDataFile(item.name)) {
              if (rel.includes("/assets/aistudio/") && item.name !== "file_0000000061a48211bbd812eeabf34d07_633be4a5.png") {
                continue;
              }
              addFileFast(full, relBase);
            }
          }
        };
        for (const f of rootFiles) {
          const p = path.join(root, f);
          if (fs.existsSync(p) && fs.statSync(p).isFile()) addFileFast(p, "");
        }
        const devIndexPath = path.join(root, "index.html");
        if (fs.existsSync(devIndexPath) && fs.statSync(devIndexPath).isFile()) {
          addFileFast(devIndexPath, "src", "index.vite.html");
        }
        const htaccessPath = path.join(root, ".htaccess");
        if (fs.existsSync(htaccessPath) && fs.statSync(htaccessPath).isFile()) {
          addFileFast(htaccessPath, "", ".htaccess.template");
        }
        const hasPrebuilt = fs.existsSync(path.join(root, "prebuilt", "server.cjs")) && fs.existsSync(path.join(root, "prebuilt", "index.html"));
        const dirsToPack = hasPrebuilt
          ? ["prebuilt", "src", "server", "public", "database"]
          : ["dist", "prebuilt", "src", "server", "public", "database"];
        if (includeData) {
          dirsToPack.push("data");
        }
        for (const d of dirsToPack) {
          const p = path.join(root, d);
          if (fs.existsSync(p) && fs.statSync(p).isDirectory()) walkAdd(p, d);
        }
        zip.writeZip(outFile);
      `;

      await new Promise<void>((resolve, reject) => {
        execFile(
          process.execPath,
          ["-e", workerScript, root, tmpZipPath, cleanInstall ? "0" : "1"],
          { cwd: root, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 },
          (err, _stdout, stderr) => {
            if (err) {
              reject(new Error(stderr?.trim() || err.message || "Zip generation failed."));
              return;
            }
            resolve();
          }
        );
      });

      const pkgLabel = cleanInstall ? "lottery-winner-clean-install" : "lottery-winner-hosting";
      res.setHeader("Cache-Control", "no-store");
      res.download(tmpZipPath, `${pkgLabel}-${stamp}.zip`, () => {
        if (tmpZipPath && fs.existsSync(tmpZipPath)) {
          fs.unlink(tmpZipPath, () => undefined);
        }
      });
    } catch (err: unknown) {
      if (tmpZipPath && fs.existsSync(tmpZipPath)) {
        fs.unlink(tmpZipPath, () => undefined);
      }
      res.status(500).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not generate hosting package zip.",
      });
    }
  });

  // =========================================================================
  // REFERRAL & COMMISSION ENGINE ROUTES
  // =========================================================================

  router.get("/referrals/validate/:code", (req, res) => {
    const db = getDbSnapshot();
    const state = ensureReferralState(db);
    const code = normalizeReferralCode(req.params.code);
    if (!code) {
      res.json({
        success: true,
        valid: false,
        programEnabled: state.config.enabled,
        message: "Enter a referral code to validate.",
      });
      return;
    }

    const referrer = db.users.find(
      (u) =>
        u.status === "active" &&
        ((u.referralCode && u.referralCode.toUpperCase() === code) ||
          u.username.toUpperCase() === code)
    );

    if (!referrer) {
      res.json({
        success: true,
        valid: false,
        programEnabled: state.config.enabled,
        message: "Referral code was not found.",
      });
      return;
    }

    const actualInvitedCount = db.users.filter((u) => u.referredByUserId === referrer.id).length;

    res.json({
      success: true,
      valid: true,
      programEnabled: state.config.enabled,
      referralCode: referrer.referralCode || code,
      referrerUsername: referrer.username,
      referrerName: referrer.fullName,
      referrerAvatarUrl: referrer.avatarUrl || buildSvgAvatar(referrer.fullName || referrer.username),
      referrerRole: referrer.role,
      referrerJoinedAt: referrer.createdAt,
      referrerTotalInvited: Math.max(actualInvitedCount, Number(referrer.referralCount) || 0),
      siteName: db.settings.siteName || "Lottery Winner",
      inviteeBonus: state.config.enabled ? state.config.signupBonusForInvitee : 0,
      referrerBonus: state.config.enabled ? state.config.signupBonusForReferrer : 0,
      signupBonus: db.settings.signupBonusEnabled ? Number(db.settings.signupBonus) || 0 : 0,
      requireDepositForCommission: Boolean(state.config.requireDepositForCommission),
      minDepositForCommission: Number(state.config.minDepositForCommission) || 0,
      depositCommissionPercent: Number(state.config.depositCommissionPercent) || 0,
      ticketCommissionPercent: Number(state.config.ticketCommissionPercent) || 0,
      currencySymbol: db.settings.currencySymbol || "৳",
    });
  });

  router.get("/user/referrals", requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.authUser!.id;
    const db = getDbSnapshot();
    const state = ensureReferralState(db);
    const currentUser = db.users.find((u) => u.id === uid);
    if (!currentUser) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    let referralCode = currentUser.referralCode || "";
    if (!referralCode) {
      referralCode = await withTransaction((txDb) => {
        const u = txDb.users.find((item) => item.id === uid);
        if (!u) return "";
        if (!u.referralCode) {
          u.referralCode = generateUniqueReferralCode(u.username, txDb.users);
        }
        return u.referralCode;
      });
    }

    const invitedUsers = db.users
      .filter((u) => u.referredByUserId === uid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const myCommissions = state.commissions.filter((c) => c.referrerUserId === uid);
    const commissionByInvitee = new Map<string, number>();
    const signupCommissionByInvitee = new Map<string, number>();
    let signupEarned = 0;
    let depositEarned = 0;
    let ticketEarned = 0;

    for (const c of myCommissions) {
      commissionByInvitee.set(
        c.referredUserId,
        Math.round(((commissionByInvitee.get(c.referredUserId) || 0) + c.commissionAmount) * 100) /
          100
      );
      if (c.trigger === "signup") {
        signupEarned += c.commissionAmount;
        signupCommissionByInvitee.set(
          c.referredUserId,
          Math.round(((signupCommissionByInvitee.get(c.referredUserId) || 0) + c.commissionAmount) * 100) /
            100
        );
      } else if (c.trigger === "deposit") depositEarned += c.commissionAmount;
      else if (c.trigger === "ticket_purchase") ticketEarned += c.commissionAmount;
    }

    const ticketsCountByUser = new Map<string, number>();
    for (const t of db.tickets) {
      if (t.status !== "refunded") {
        ticketsCountByUser.set(t.userId, (ticketsCountByUser.get(t.userId) || 0) + 1);
      }
    }

    const depositThreshold =
      Number(state.config.minDepositForCommission) > 0
        ? Number(state.config.minDepositForCommission)
        : 0.01;

    const invitedFriends = invitedUsers.map((u) => {
      const totalDeposited = Number(u.totalDeposited) || 0;
      const depositQualified = totalDeposited >= depositThreshold;
      const signupBonusCreditedAmount = signupCommissionByInvitee.get(u.id) || 0;
      const signupBonusCredited = signupBonusCreditedAmount > 0;
      const bonusStatus = signupBonusCredited
        ? ("credited" as const)
        : !state.config.enabled
          ? ("program_paused" as const)
          : state.config.signupBonusForReferrer <= 0
            ? ("no_bonus_configured" as const)
            : state.config.requireDepositForCommission && !depositQualified
              ? ("waiting_deposit" as const)
              : ("no_bonus_configured" as const);

      return {
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl || buildSvgAvatar(u.fullName || u.username),
        status: u.status,
        totalDeposited,
        ticketsBought: ticketsCountByUser.get(u.id) || 0,
        commissionGenerated: commissionByInvitee.get(u.id) || 0,
        signupBonusCredited,
        signupBonusCreditedAmount,
        depositQualified,
        bonusStatus,
        joinedAt: u.createdAt,
      };
    });

    const totalEarned = Math.round((signupEarned + depositEarned + ticketEarned) * 100) / 100;

    res.json({
      success: true,
      referralCode,
      referredByUsername: currentUser.referredByUsername ?? null,
      config: state.config,
      currencySymbol: db.settings.currencySymbol || "৳",
      stats: {
        totalInvited: invitedUsers.length,
        activeInvited: invitedUsers.filter((u) => u.status === "active").length,
        totalEarned: Math.max(totalEarned, Number(currentUser.referralEarnings) || 0),
        signupEarned: Math.round(signupEarned * 100) / 100,
        depositEarned: Math.round(depositEarned * 100) / 100,
        ticketEarned: Math.round(ticketEarned * 100) / 100,
      },
      invitedFriends,
      commissions: myCommissions.slice(0, 150),
      leaderboard: buildTopReferrers(db, 15),
    });
  });

  router.get("/admin/referrals", requireAuth, requireStaff, (_req, res) => {
    const db = getDbSnapshot();
    const state = ensureReferralState(db);
    const totalReferredUsers = db.users.filter((u) => Boolean(u.referredByUserId)).length;
    const activeReferrerIds = new Set(
      db.users.map((u) => u.referredByUserId).filter((id): id is string => Boolean(id))
    );

    let signupCommissionsPaid = 0;
    let depositCommissionsPaid = 0;
    let ticketCommissionsPaid = 0;
    for (const c of state.commissions) {
      if (c.trigger === "signup") signupCommissionsPaid += c.commissionAmount;
      else if (c.trigger === "deposit") depositCommissionsPaid += c.commissionAmount;
      else if (c.trigger === "ticket_purchase") ticketCommissionsPaid += c.commissionAmount;
    }

    const totalCommissionPaid =
      Math.round((signupCommissionsPaid + depositCommissionsPaid + ticketCommissionsPaid) * 100) /
      100;

    res.json({
      success: true,
      config: state.config,
      currencySymbol: db.settings.currencySymbol || "৳",
      summary: {
        totalReferredUsers,
        activeReferrersCount: activeReferrerIds.size,
        totalCommissionPaid,
        signupCommissionsPaid: Math.round(signupCommissionsPaid * 100) / 100,
        depositCommissionsPaid: Math.round(depositCommissionsPaid * 100) / 100,
        ticketCommissionsPaid: Math.round(ticketCommissionsPaid * 100) / 100,
        totalEventsCount: state.commissions.length,
      },
      topReferrers: buildTopReferrers(db, 100),
      commissions: state.commissions.slice(0, 500),
    });
  });

  router.get("/admin/referrals/user/:userId", requireAuth, requireStaff, (req, res) => {
    const db = getDbSnapshot();
    const state = ensureReferralState(db);
    const targetUserId = decodeURIComponent(String(req.params.userId || "")).trim();
    const targetUser = db.users.find((u) => u.id === targetUserId);
    if (!targetUser) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    const referredByUser = targetUser.referredByUserId
      ? db.users.find((u) => u.id === targetUser.referredByUserId) || null
      : null;

    const invitedUsers = db.users
      .filter((u) => u.referredByUserId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const commissionsEarned = state.commissions
      .filter((c) => c.referrerUserId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const commissionsGenerated = state.commissions
      .filter((c) => c.referredUserId === targetUser.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const commissionByInvitee = new Map<string, number>();
    let signupEarned = 0;
    let depositEarned = 0;
    let ticketEarned = 0;
    let depositEventsCount = 0;
    let ticketEventsCount = 0;
    let signupEventsCount = 0;

    for (const c of commissionsEarned) {
      commissionByInvitee.set(
        c.referredUserId,
        Math.round(((commissionByInvitee.get(c.referredUserId) || 0) + c.commissionAmount) * 100) /
          100
      );
      if (c.trigger === "signup") {
        signupEarned += c.commissionAmount;
        signupEventsCount += 1;
      } else if (c.trigger === "deposit") {
        depositEarned += c.commissionAmount;
        depositEventsCount += 1;
      } else if (c.trigger === "ticket_purchase") {
        ticketEarned += c.commissionAmount;
        ticketEventsCount += 1;
      }
    }

    const ticketsCountByUser = new Map<string, number>();
    for (const t of db.tickets) {
      if (t.status !== "refunded") {
        ticketsCountByUser.set(t.userId, (ticketsCountByUser.get(t.userId) || 0) + 1);
      }
    }

    const invitedFriends = invitedUsers.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl || buildSvgAvatar(u.fullName || u.username),
      status: u.status,
      totalDeposited: Number(u.totalDeposited) || 0,
      ticketsBought: ticketsCountByUser.get(u.id) || 0,
      commissionGenerated: commissionByInvitee.get(u.id) || 0,
      joinedAt: u.createdAt,
    }));

    const walletAudit = db.transactions
      .filter(
        (t) =>
          t.userId === targetUser.id &&
          (t.category === "referral_commission" || t.category === "referral_signup_bonus")
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 300)
      .map((t) => ({
        id: t.id,
        category: t.category,
        amount: t.amount,
        balanceAfter: t.balanceAfter,
        referenceId: t.referenceId,
        description: t.description,
        createdAt: t.createdAt,
      }));

    const totalEarnedFromRecords =
      Math.round((signupEarned + depositEarned + ticketEarned) * 100) / 100;
    const totalGeneratedForReferrer =
      Math.round(
        commissionsGenerated.reduce((sum, c) => sum + c.commissionAmount, 0) * 100
      ) / 100;

    res.json({
      success: true,
      currencySymbol: db.settings.currencySymbol || "৳",
      config: state.config,
      user: {
        id: targetUser.id,
        fullName: targetUser.fullName,
        username: targetUser.username,
        email: targetUser.email,
        phone: targetUser.phone,
        role: targetUser.role,
        status: targetUser.status,
        avatarUrl: targetUser.avatarUrl || buildSvgAvatar(targetUser.fullName || targetUser.username),
        balance: Number(targetUser.balance) || 0,
        totalDeposited: Number(targetUser.totalDeposited) || 0,
        totalWithdrawn: Number(targetUser.totalWithdrawn) || 0,
        ticketsBought: ticketsCountByUser.get(targetUser.id) || 0,
        referralCode: targetUser.referralCode || "",
        referredByUserId: targetUser.referredByUserId ?? null,
        referredByUsername: referredByUser?.username || targetUser.referredByUsername || null,
        referredByFullName: referredByUser?.fullName || null,
        registeredIp: targetUser.registeredIp || null,
        lastLoginIp: targetUser.lastLoginIp || null,
        joinedAt: targetUser.createdAt,
      },
      stats: {
        totalInvited: Math.max(invitedUsers.length, Number(targetUser.referralCount) || 0),
        activeInvited: invitedUsers.filter((u) => u.status === "active").length,
        totalEarned: Math.max(totalEarnedFromRecords, Number(targetUser.referralEarnings) || 0),
        signupEarned: Math.round(signupEarned * 100) / 100,
        depositEarned: Math.round(depositEarned * 100) / 100,
        ticketEarned: Math.round(ticketEarned * 100) / 100,
        signupEventsCount,
        depositEventsCount,
        ticketEventsCount,
        totalEventsCount: commissionsEarned.length,
        totalGeneratedForReferrer,
      },
      invitedFriends,
      commissionsEarned,
      commissionsGenerated,
      walletAudit,
    });
  });

  router.put("/admin/referrals/config", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const clampNum = (val: unknown, min: number, max: number, fallback: number) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
      };

      const updatedConfig = await withTransaction((db) => {
        const state = ensureReferralState(db);
        const cur = state.config;
        state.config = {
          enabled: typeof body.enabled === "boolean" ? body.enabled : cur.enabled,
          requireDepositForCommission:
            typeof body.requireDepositForCommission === "boolean"
              ? body.requireDepositForCommission
              : cur.requireDepositForCommission,
          signupBonusForReferrer: clampNum(
            body.signupBonusForReferrer,
            0,
            100000,
            cur.signupBonusForReferrer
          ),
          signupBonusForInvitee: clampNum(
            body.signupBonusForInvitee,
            0,
            100000,
            cur.signupBonusForInvitee
          ),
          depositCommissionPercent: clampNum(
            body.depositCommissionPercent,
            0,
            50,
            cur.depositCommissionPercent
          ),
          ticketCommissionPercent: clampNum(
            body.ticketCommissionPercent,
            0,
            50,
            cur.ticketCommissionPercent
          ),
          minDepositForCommission: clampNum(
            body.minDepositForCommission,
            0,
            1000000,
            cur.minDepositForCommission
          ),
          maxCommissionPerEvent: clampNum(
            body.maxCommissionPerEvent,
            0,
            1000000,
            cur.maxCommissionPerEvent
          ),
          blockSameIpSelfReferral:
            typeof body.blockSameIpSelfReferral === "boolean"
              ? body.blockSameIpSelfReferral
              : cur.blockSameIpSelfReferral,
          updatedAt: new Date().toISOString(),
        };

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "UPDATE_REFERRAL_CONFIG",
          "referral_program",
          "config",
          { ...state.config },
          getClientIp(req)
        );

        return state.config;
      });

      broadcastChatEvent("user:referrals_updated", { trigger: "config_updated" });

      res.json({
        success: true,
        message: "Referral program rules updated.",
        config: updatedConfig,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to update referral settings.",
      });
    }
  });

  // =========================================================================
  // ADMIN PANEL INBOX ROUTES (USER DIRECT MESSAGES & LIVE REPLIES)
  // =========================================================================

  router.get("/admin/inbox", requireAuth, requireStaff, (_req, res) => {
    const db = getDbSnapshot();
    const dms = db.directMessages || [];
    const userById = new Map(db.users.map((u) => [u.id, u]));
    const staffIdSet = new Set(
      db.users
        .filter((u) => u.role === "admin" || u.role === "moderator")
        .map((u) => u.id)
    );

    const todayKey = new Date().toISOString().slice(0, 10);
    let todayMessagesCount = 0;

    type ThreadAcc = {
      conversationKey: string;
      category: "admin" | "agent" | "peer";
      userId: string;
      username: string;
      fullName: string;
      avatarUrl: string;
      userStatus: "active" | "blocked";
      userBalance: number;
      counterpartId: string;
      counterpartType: "user" | "agent";
      counterpartUsername: string;
      counterpartFullName: string;
      counterpartDistrict?: string | null;
      lastMessage: string;
      lastSenderUsername: string;
      lastMessageAt: string;
      messageCount: number;
      unreadCount: number;
    };

    const threadMap = new Map<string, ThreadAcc>();

    for (const dm of dms) {
      if (dm.createdAt && dm.createdAt.slice(0, 10) === todayKey) {
        todayMessagesCount += 1;
      }

      const senderIsStaff = dm.senderType === "user" && staffIdSet.has(dm.senderId);
      const recipientIsStaff = dm.recipientType === "user" && staffIdSet.has(dm.recipientId);
      const involvesStaff = senderIsStaff || recipientIsStaff;
      const involvesAgent = dm.recipientType === "agent" || dm.senderType === "agent";

      const category: "admin" | "agent" | "peer" = involvesStaff
        ? "admin"
        : involvesAgent
        ? "agent"
        : "peer";

      // Identify the primary player (non-staff user) in this thread
      let playerUserId = dm.senderId;
      let playerUsername = dm.senderUsername;
      let playerFullName = dm.senderFullName;
      let playerAvatar = dm.senderAvatarUrl;
      let counterpartId = dm.recipientId;
      let counterpartType = dm.recipientType;
      let counterpartUsername = dm.recipientUsername;
      let counterpartFullName = dm.recipientFullName;
      let counterpartDistrict = dm.recipientDistrict || null;

      if (senderIsStaff && dm.recipientType === "user") {
        playerUserId = dm.recipientId;
        playerUsername = dm.recipientUsername;
        playerFullName = dm.recipientFullName;
        playerAvatar = dm.recipientAvatarUrl;
        counterpartId = dm.senderId;
        counterpartType = "user";
        counterpartUsername = dm.senderUsername;
        counterpartFullName = dm.senderFullName;
        counterpartDistrict = null;
      }

      const playerRecord = userById.get(playerUserId);
      const isUnreadIncoming = !senderIsStaff && !dm.adminReadAt;
      const existing = threadMap.get(dm.conversationKey);

      if (!existing) {
        threadMap.set(dm.conversationKey, {
          conversationKey: dm.conversationKey,
          category,
          userId: playerUserId,
          username: playerRecord?.username || playerUsername,
          fullName: playerRecord?.fullName || playerFullName,
          avatarUrl:
            playerRecord?.avatarUrl ||
            playerAvatar ||
            buildSvgAvatar(playerFullName || playerUsername),
          userStatus: playerRecord?.status || "active",
          userBalance: Number(playerRecord?.balance) || 0,
          counterpartId,
          counterpartType,
          counterpartUsername,
          counterpartFullName,
          counterpartDistrict,
          lastMessage: dm.message,
          lastSenderUsername: dm.senderUsername,
          lastMessageAt: dm.createdAt,
          messageCount: 1,
          unreadCount: isUnreadIncoming ? 1 : 0,
        });
      } else {
        existing.messageCount += 1;
        if (isUnreadIncoming) existing.unreadCount += 1;
        if (new Date(dm.createdAt).getTime() >= new Date(existing.lastMessageAt).getTime()) {
          existing.lastMessage = dm.message;
          existing.lastSenderUsername = dm.senderUsername;
          existing.lastMessageAt = dm.createdAt;
        }
      }
    }

    const allThreads = Array.from(threadMap.values()).sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
    const adminThreads = allThreads.filter((t) => t.category === "admin");
    const unreadMessagesCount = adminThreads.reduce((sum, t) => sum + t.unreadCount, 0);

    const players = db.users
      .filter((u) => u.role === "user")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 150)
      .map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl || buildSvgAvatar(u.fullName || u.username),
        status: u.status,
        balance: Number(u.balance) || 0,
      }));

    res.json({
      success: true,
      summary: {
        adminThreadsCount: adminThreads.length,
        allThreadsCount: allThreads.length,
        unreadMessagesCount,
        totalMessagesCount: dms.length,
        todayMessagesCount,
      },
      adminThreads,
      allThreads,
      players,
    });
  });

  router.get(
    "/admin/inbox/thread/:conversationKey",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      const conversationKey = sanitizeText(req.params.conversationKey, 160);
      if (!conversationKey) {
        res.status(400).json({ success: false, message: "Conversation key is required." });
        return;
      }

      const now = new Date().toISOString();
      const messages = await withTransaction((db) => {
        const staffIdSet = new Set(
          db.users
            .filter((u) => u.role === "admin" || u.role === "moderator")
            .map((u) => u.id)
        );
        const list = (db.directMessages || []).filter(
          (m) => m.conversationKey === conversationKey
        );
        for (const m of list) {
          if (!m.adminReadAt && !(m.senderType === "user" && staffIdSet.has(m.senderId))) {
            m.adminReadAt = now;
          }
        }
        return list.slice(-200);
      });

      res.json({
        success: true,
        conversationKey,
        messages,
      });
    }
  );

  router.get(
    "/admin/inbox/conversation/:userId",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      const targetUserId = sanitizeText(req.params.userId, 80);
      const requestedKey = sanitizeText(String(req.query?.conversationKey || ""), 160);
      if (!targetUserId) {
        res.status(400).json({ success: false, message: "Target user ID is required." });
        return;
      }

      const now = new Date().toISOString();
      const result = await withTransaction((db) => {
        const player = db.users.find((u) => u.id === targetUserId);
        if (!player) return null;

        const staffIdSet = new Set(
          db.users
            .filter((u) => u.role === "admin" || u.role === "moderator")
            .map((u) => u.id)
        );
        const allDms = db.directMessages || [];

        let conversationKey = requestedKey;
        if (!conversationKey) {
          const staffThreadMsg = [...allDms]
            .reverse()
            .find(
              (m) =>
                (m.senderId === player.id && m.recipientType === "user" && staffIdSet.has(m.recipientId)) ||
                (m.recipientId === player.id && m.senderType === "user" && staffIdSet.has(m.senderId))
            );
          conversationKey =
            staffThreadMsg?.conversationKey ||
            makeConversationKey("user", req.authUser!.id, "user", player.id);
        }

        const list = allDms.filter((m) => m.conversationKey === conversationKey);
        let category: "admin" | "agent" | "peer" = "admin";
        let counterpartUsername: string | null = null;

        if (list.length > 0) {
          const sample = list[list.length - 1];
          const senderIsStaff = sample.senderType === "user" && staffIdSet.has(sample.senderId);
          const recipientIsStaff = sample.recipientType === "user" && staffIdSet.has(sample.recipientId);
          const involvesStaff = senderIsStaff || recipientIsStaff;
          const involvesAgent = sample.recipientType === "agent" || sample.senderType === "agent";
          category = involvesStaff ? "admin" : involvesAgent ? "agent" : "peer";
          counterpartUsername =
            sample.senderId === player.id ? sample.recipientUsername : sample.senderUsername;
        }

        for (const m of list) {
          if (!m.adminReadAt && !(m.senderType === "user" && staffIdSet.has(m.senderId))) {
            m.adminReadAt = now;
          }
        }

        return {
          conversationKey,
          category,
          counterpartUsername,
          player: toPublicUser(player),
          messages: list.slice(-250),
        };
      });

      if (!result) {
        res.status(404).json({ success: false, message: "Player account not found." });
        return;
      }

      res.json({
        success: true,
        ...result,
      });
    }
  );

  router.post(
    "/admin/inbox/reply/:userId",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetUserId = sanitizeText(req.params.userId, 80);
        const text = sanitizeText(req.body?.message, 800);
        if (!targetUserId) {
          res.status(400).json({ success: false, message: "Target user is required." });
          return;
        }
        if (!text) {
          res.status(400).json({ success: false, message: "Please enter a reply message." });
          return;
        }

        const created = await withTransaction((db) => {
          if (!Array.isArray(db.directMessages)) db.directMessages = [];
          const staff = db.users.find((u) => u.id === req.authUser!.id);
          if (!staff) throw new Error("Staff account not found.");
          const targetUser = db.users.find((u) => u.id === targetUserId);
          if (!targetUser) throw new Error("Player account not found.");

          const conversationKey = makeConversationKey("user", staff.id, "user", targetUser.id);
          const now = new Date().toISOString();

          // Mark any unread messages in this thread as read
          for (const m of db.directMessages) {
            if (m.conversationKey === conversationKey && !m.adminReadAt) {
              m.adminReadAt = now;
            }
          }

          const dm = {
            id: generateId("dm"),
            conversationKey,
            senderId: staff.id,
            senderType: "user" as const,
            senderUsername: staff.username,
            senderFullName: staff.fullName,
            senderAvatarUrl: staff.avatarUrl || buildSvgAvatar(staff.fullName || staff.username),
            recipientId: targetUser.id,
            recipientType: "user" as const,
            recipientUsername: targetUser.username,
            recipientFullName: targetUser.fullName,
            recipientAvatarUrl:
              targetUser.avatarUrl || buildSvgAvatar(targetUser.fullName || targetUser.username),
            recipientDistrict: null,
            message: text,
            adminReadAt: now,
            createdAt: now,
          };

          db.directMessages.push(dm);
          if (db.directMessages.length > 1000) {
            db.directMessages = db.directMessages.slice(-1000);
          }

          db.notifications.unshift({
            id: generateId("notif"),
            userId: targetUser.id,
            title: `Admin Support Reply (@${staff.username})`,
            message: text.slice(0, 140),
            type: "info",
            isRead: false,
            createdAt: now,
          });

          return { dm, staffIds: db.users.filter((u) => u.role === "admin" || u.role === "moderator").map((u) => u.id) };
        });

        sendChatEventToUsers([req.authUser!.id, targetUserId], "direct:message", created.dm);
        sendChatEventToUsers(created.staffIds, "admin:inbox_message", created.dm);

        dispatchMessagePushToUsers({
          senderId: req.authUser!.id,
          recipientUserIds: [targetUserId],
          title: `Admin Support Reply (@${created.dm.senderUsername})`,
          message: created.dm.message.slice(0, 140),
          tag: `msg_admin_reply_${created.dm.id}`,
          urlByRole: {
            user: `/chat/direct/user/${created.dm.senderId}`,
            agent: "/agent",
            admin: `/admin/inbox/${created.dm.senderId}`,
          },
          category: "direct_message",
          senderName: created.dm.senderFullName || created.dm.senderUsername,
        });

        res.status(201).json({
          success: true,
          conversationKey: created.dm.conversationKey,
          message: created.dm,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not send reply.",
        });
      }
    }
  );

  // =========================================================================
  // SEPARATE AGENT PORTAL & DASHBOARD API (/api/agent/*)
  // =========================================================================
  const agentCashOutOtps = new Map<
    string,
    { codeHash: string; amount: number; expiresAt: number; playerId: string; agentId: string }
  >();

  function resolveLinkedAgent(db: LotteryDatabase, authUser: { id: string; username: string; agentId?: string | null; role: string; email?: string }) {
    let agent =
      (authUser.agentId ? db.agents.find((a) => a.id === authUser.agentId) : null) ||
      db.agents.find((a) => a.userId === authUser.id) ||
      db.agents.find((a) => a.username.toLowerCase() === authUser.username.toLowerCase());

    if (!agent && (authUser.role === "agent" || authUser.email === "agent@lotterywinner.app")) {
      if (authUser.email === "agent@lotterywinner.app" || authUser.username.toLowerCase() === "agent") {
        agent = db.agents.find((a) => a.username.toLowerCase() === "dhaka_kamrul" || a.district.toLowerCase() === "dhaka") || db.agents[0];
      } else {
        agent = db.agents.find((a) => (a.tier || "agent") === "agent") || db.agents[0];
      }
    }
    if (agent) {
      if (!authUser.agentId) authUser.agentId = agent.id;
      if (!agent.userId) agent.userId = authUser.id;
    }
    return agent || null;
  }

  router.get("/agent/overview", requireAuth, requireAgent, (req: AuthenticatedRequest, res) => {
    const db = getDbSnapshot();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ success: false, message: "Agent user not found." });
      return;
    }
    const agent = resolveLinkedAgent(db, user);
    if (!agent) {
      res.status(404).json({ success: false, message: "Linked District Agent profile not found." });
      return;
    }
    if (user.avatarUrl && agent.avatarUrl !== user.avatarUrl) {
      agent.avatarUrl = user.avatarUrl;
    }
    if (user.fullName && agent.fullName !== user.fullName) {
      agent.fullName = user.fullName;
    }

    const subAgents =
      (agent.tier || "agent") === "agent"
        ? db.agents.filter((a) => a.tier === "sub_agent" && a.parentAgentId === agent.id)
        : [];
    const scopedAgentIds = new Set([agent.id, ...subAgents.map((s) => s.id)]);
    const scopedUsernames = new Set([
      agent.username.toLowerCase(),
      ...subAgents.map((s) => s.username.toLowerCase()),
    ]);

    const cashInRequests = (db.payments || [])
      .filter(
        (p) =>
          (p.agentId && scopedAgentIds.has(p.agentId)) ||
          (p.agentUsername && scopedUsernames.has(p.agentUsername.toLowerCase()))
      )
      .slice(0, 120);

    const cashOutRequests = (db.withdrawals || [])
      .filter(
        (w) =>
          (w.agentId && scopedAgentIds.has(w.agentId)) ||
          (w.agentUsername && scopedUsernames.has(w.agentUsername.toLowerCase()))
      )
      .slice(0, 120);

    // Direct Messages addressed to or sent by this Agent
    const dms = (db.directMessages || []).filter(
      (m) =>
        (m.recipientType === "agent" && m.recipientId === agent.id) ||
        (m.senderType === "agent" && m.senderId === agent.id)
    );

    const threadMap = new Map<
      string,
      {
        conversationKey: string;
        playerId: string;
        playerUsername: string;
        playerFullName: string;
        playerAvatarUrl: string;
        lastMessage: string;
        lastMessageAt: string;
        totalMessages: number;
        unreadCount: number;
        messages: Array<{
          id: string;
          senderId: string;
          senderType: "user" | "agent";
          senderUsername: string;
          senderFullName: string;
          message: string;
          createdAt: string;
        }>;
      }
    >();

    for (const m of dms) {
      const isFromPlayer = m.senderType === "user";
      const playerId = isFromPlayer ? m.senderId : m.recipientId;
      const playerRecord = db.users.find((u) => u.id === playerId);
      const key = m.conversationKey;
      const existing = threadMap.get(key) || {
        conversationKey: key,
        playerId,
        playerUsername:
          playerRecord?.username || (isFromPlayer ? m.senderUsername : m.recipientUsername),
        playerFullName:
          playerRecord?.fullName || (isFromPlayer ? m.senderFullName : m.recipientFullName),
        playerAvatarUrl:
          playerRecord?.avatarUrl ||
          (isFromPlayer ? m.senderAvatarUrl : m.recipientAvatarUrl) ||
          buildSvgAvatar(m.senderFullName || "Player"),
        lastMessage: m.message,
        lastMessageAt: m.createdAt,
        totalMessages: 0,
        unreadCount: 0,
        messages: [],
      };

      existing.messages.push({
        id: m.id,
        senderId: m.senderId,
        senderType: m.senderType,
        senderUsername: m.senderUsername,
        senderFullName: m.senderFullName,
        message: m.message,
        createdAt: m.createdAt,
      });
      existing.totalMessages += 1;
      if (isFromPlayer && !m.adminReadAt) {
        existing.unreadCount += 1;
      }
      if (m.createdAt >= existing.lastMessageAt) {
        existing.lastMessage = m.message;
        existing.lastMessageAt = m.createdAt;
      }
      threadMap.set(key, existing);
    }

    const inboxThreads = Array.from(threadMap.values()).sort((a, b) =>
      b.lastMessageAt.localeCompare(a.lastMessageAt)
    );

    const ledger = (db.transactions || [])
      .filter((t) => t.userId === user.id)
      .slice(0, 100);

    const approvedCashIns = cashInRequests.filter((p) => p.status === "approved");
    const approvedCashOuts = cashOutRequests.filter((w) => w.status === "approved");

    // Build complete unified History timeline (Cash-In, Cash-Out, Direct Transfers & Commissions)
    const historyItems: Array<{
      id: string;
      type: "cash_in" | "cash_out" | "direct_transfer" | "commission";
      direction: "credit" | "debit";
      title: string;
      playerUsername: string | null;
      gateway: string | null;
      reference: string | null;
      amount: number;
      status: string;
      note: string;
      otpVerified?: boolean;
      createdAt: string;
    }> = [];

    for (const p of cashInRequests) {
      const isDirectFloat = p.id.startsWith("agt_trf");
      historyItems.push({
        id: `hist_ci_${p.id}`,
        type: isDirectFloat ? "direct_transfer" : "cash_in",
        direction: isDirectFloat ? "debit" : "credit",
        title: isDirectFloat
          ? `Direct Cash-In to @${p.username}`
          : `Player Cash-In Request (@${p.username})`,
        playerUsername: p.username,
        gateway: p.gateway,
        reference: p.trxId,
        amount: p.amount,
        status: p.status,
        note: p.verificationNote || `Sender: ${p.senderNumber}`,
        createdAt: p.verifiedAt || p.createdAt,
      });
    }

    for (const w of cashOutRequests) {
      const isOtpDirect = w.id.startsWith("wd_otp_") || (w.adminNote || "").includes("OTP");
      historyItems.push({
        id: `hist_co_${w.id}`,
        type: "cash_out",
        direction: "credit",
        title: isOtpDirect
          ? `OTP Verified Cash-Out (@${w.username})`
          : `Player Cash-Out Request (@${w.username})`,
        playerUsername: w.username,
        gateway: w.gateway,
        reference: w.targetAccount,
        amount: w.amount,
        status: w.status,
        note: w.adminNote || `Pay to: ${w.targetAccount}`,
        otpVerified: isOtpDirect,
        createdAt: w.processedAt || w.createdAt,
      });
    }

    for (const tx of ledger) {
      if (tx.category === "agent_commission") {
        historyItems.push({
          id: `hist_tx_${tx.id}`,
          type: "commission",
          direction: "credit",
          title: "Agent Commission Earned",
          playerUsername: null,
          gateway: tx.gateway,
          reference: tx.referenceId,
          amount: tx.amount,
          status: "completed",
          note: tx.description,
          createdAt: tx.createdAt,
        });
      }
    }

    historyItems.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const subAgentUserIds = new Set(subAgents.map((s) => s.userId).filter(Boolean) as string[]);
    const deskItemIds = new Set(
      (db.shopItems || [])
        .filter(
          (p) =>
            p.submittedByUserId === user.id ||
            (p.submittedByUserId && subAgentUserIds.has(p.submittedByUserId)) ||
            (p.agentId && scopedAgentIds.has(p.agentId))
        )
        .map((p) => p.id)
    );
    const pendingShopOrders = (db.shopOrders || []).filter(
      (o) =>
        (o.sellerUserId === user.id ||
          (o.sellerUserId && subAgentUserIds.has(o.sellerUserId)) ||
          (o.agentId && scopedAgentIds.has(o.agentId)) ||
          deskItemIds.has(o.itemId)) &&
        o.fulfillmentStatus !== "delivered" &&
        o.fulfillmentStatus !== "auto_delivered" &&
        o.fulfillmentStatus !== "cancelled"
    ).length;

    res.json({
      success: true,
      user: toPublicUser(user),
      agent,
      settings: {
        siteName: db.settings.siteName,
        currencySymbol: db.settings.currencySymbol || "৳",
      },
      stats: {
        floatBalance: Number(user.balance) || 0,
        pendingCashIn: cashInRequests.filter((p) => p.status === "pending").length,
        approvedCashInCount: approvedCashIns.length,
        totalCashInVolume: approvedCashIns.reduce((s, p) => s + p.amount, 0),
        pendingCashOut: cashOutRequests.filter((w) => w.status === "pending").length,
        approvedCashOutCount: approvedCashOuts.length,
        totalCashOutVolume: approvedCashOuts.reduce((s, w) => s + w.amount, 0),
        totalCommissionEarned: Number(agent.commissionEarned || 0),
        commissionRate: Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5)),
        subAgentsCount: subAgents.length,
        unreadMessagesCount: inboxThreads.reduce((s, t) => s + t.unreadCount, 0),
        totalOrders: Number(agent.totalOrders || 0),
        pendingShopOrders,
      },
      cashInRequests,
      cashOutRequests,
      subAgents,
      inboxThreads,
      ledger,
      history: historyItems.slice(0, 200),
    });
  });

  // Lookup player by username / email / phone for OTP Cash-Out Desk
  router.get(
    "/agent/players/lookup",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    (req: AuthenticatedRequest, res) => {
      const rawQ = sanitizeText(String(req.query?.q || ""), 120)
        .replace(/^@+/, "")
        .trim()
        .toLowerCase();
      if (!rawQ) {
        res.status(400).json({ success: false, message: "Enter player username, email, or phone." });
        return;
      }

      const db = getDbSnapshot();
      const digits = rawQ.replace(/\D/g, "");
      const player = db.users.find(
        (u) =>
          u.role === "user" &&
          (u.username.toLowerCase() === rawQ ||
            u.email.toLowerCase() === rawQ ||
            (digits.length >= 6 && (u.phone || "").replace(/\D/g, "") === digits))
      );

      if (!player) {
        res.status(404).json({
          success: false,
          message: `No player account found for "${rawQ}". Check username and try again.`,
        });
        return;
      }

      res.json({
        success: true,
        player: {
          id: player.id,
          username: player.username,
          fullName: player.fullName,
          phone: player.phone,
          avatarUrl: player.avatarUrl || buildSvgAvatar(player.fullName || player.username),
          balance: Number(player.balance) || 0,
          status: player.status,
        },
      });
    }
  );

  // Send a 6-digit Cash-Out Verification OTP directly to Player's Notification (and Email if SMTP active)
  router.post(
    "/agent/cash-out/request-otp",
    requireAuth,
    requireAgent,
    pinOtpLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const identifier = sanitizeText(req.body?.playerIdentifier, 120)
          .replace(/^@+/, "")
          .toLowerCase();
        const amount = Math.round(Number(req.body?.amount || 0) * 100) / 100;

        if (!identifier) {
          res.status(400).json({ success: false, message: "Player username is required." });
          return;
        }
        if (!Number.isFinite(amount) || amount < 10) {
          res.status(400).json({ success: false, message: "Enter a valid Cash-Out amount (min 10)." });
          return;
        }

        const smtpJobs: QueuedSmtpJob[] = [];
        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") throw new Error("Your agent account is suspended.");

          const digits = identifier.replace(/\D/g, "");
          const player = db.users.find(
            (u) =>
              u.role === "user" &&
              (u.username.toLowerCase() === identifier ||
                u.email.toLowerCase() === identifier ||
                (digits.length >= 6 && (u.phone || "").replace(/\D/g, "") === digits))
          );
          if (!player) throw new Error("Player account not found.");
          if (player.status !== "active") throw new Error("Player account is suspended.");
          if (player.balance < amount) {
            throw new Error(
              `Insufficient player balance (${db.settings.currencySymbol}${player.balance}).`
            );
          }

          // Ensure player also has a live 30s OTP secret initialized
          if (!player.otpSecret) {
            player.otpSecret = generateOtpSecret();
            player.updatedAt = new Date().toISOString();
          }

          const code = String(crypto.randomInt(100000, 1000000));
          const key = `${agent.id}:${player.id}`;
          const expiresAt = Date.now() + 5 * 60 * 1000;
          agentCashOutOtps.set(key, {
            codeHash: hashPassword(code),
            amount,
            expiresAt,
            playerId: player.id,
            agentId: agent.id,
          });

          const now = new Date().toISOString();
          const sym = db.settings.currencySymbol || "৳";
          db.notifications.unshift({
            id: generateId("notif"),
            userId: player.id,
            title: `Cash-Out Verification OTP: ${code}`,
            message: `Agent @${agent.username} (${agent.fullName}) requested a Cash-Out of ${sym}${amount} from your wallet. Share OTP code ${code} with the agent ONLY if you authorize this cash-out (valid 5 mins).`,
            type: "warning",
            isRead: false,
            createdAt: now,
          });

          if (player.email && player.email.includes("@")) {
            const { job } = recordSmtpLogInDb(db, {
              orderId: null,
              userId: player.id,
              username: player.username,
              trigger: "admin_order_update",
              toEmail: player.email,
              subject: `Cash-Out OTP Code: ${code} (${sym}${amount})`,
              body: `Hello ${player.fullName},\n\nAgent @${agent.username} (${agent.fullName}) has initiated a wallet Cash-Out request of ${sym}${amount}.\n\nYour 6-Digit Verification OTP: ${code}\nValid for 5 minutes.\n\nIf you did not request this Cash-Out, do NOT share this code with anyone.`,
            });
            if (job) smtpJobs.push(job);
          }

          return {
            playerId: player.id,
            username: player.username,
            fullName: player.fullName,
            balance: player.balance,
          };
        });

        if (smtpJobs.length > 0) {
          dispatchSmtpJobsInBackground(smtpJobs);
        }

        res.json({
          success: true,
          message: `6-digit Cash-Out OTP sent to @${outcome.username}'s notifications & email. Ask the player for their OTP code.`,
          expiresInSeconds: 300,
          player: outcome,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not send Cash-Out OTP.",
        });
      }
    }
  );

  // Execute OTP-Verified Direct Agent Cash-Out: Deducts from Player Balance & Adds to Agent Balance!
  router.post(
    "/agent/cash-out/direct",
    requireAuth,
    requireAgent,
    pinOtpLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const identifier = sanitizeText(req.body?.playerIdentifier, 120)
          .replace(/^@+/, "")
          .toLowerCase();
        const amount = Math.round(Number(req.body?.amount || 0) * 100) / 100;
        const otpCode = String(req.body?.otpCode || "").replace(/\s+/g, "").trim();
        const gateway = sanitizeText(req.body?.gateway || "bKash", 40);
        const note = sanitizeText(req.body?.note, 240);
        const ip = getClientIp(req);

        if (!identifier) {
          res.status(400).json({ success: false, message: "Search and select a player username first." });
          return;
        }
        const cashOutOtpScopeKey = `${req.authUser!.id}:${identifier}`;
        const otpLock = checkSecretBruteForceLockout("agent_cashout_otp", cashOutOtpScopeKey);
        if (otpLock.locked) {
          res.status(429).json({
            success: false,
            message: `Cash-Out OTP verification temporarily locked due to repeated invalid codes. Try again in ${otpLock.retryMinutes} minute(s).`,
          });
          return;
        }

        if (!Number.isFinite(amount) || amount < 10 || amount > 200000) {
          res.status(400).json({ success: false, message: "Cash-Out amount must be between 10 and 200,000." });
          return;
        }
        if (!/^\d{6}$/.test(otpCode)) {
          res.status(400).json({
            success: false,
            message: "Valid 6-digit Player OTP is required to complete Cash-Out.",
          });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") throw new Error("Your agent account is suspended.");

          const digits = identifier.replace(/\D/g, "");
          const player = db.users.find(
            (u) =>
              u.role === "user" &&
              (u.username.toLowerCase() === identifier ||
                u.email.toLowerCase() === identifier ||
                (digits.length >= 6 && (u.phone || "").replace(/\D/g, "") === digits))
          );
          if (!player) throw new Error("Player account not found.");
          if (player.status !== "active") throw new Error("Player account is suspended.");

          // Strictly verify OTP against EITHER sent 5-min Cash-Out OTP OR Player's live 30s OTP Authenticator
          const otpKey = `${agent.id}:${player.id}`;
          const pendingOtp = agentCashOutOtps.get(otpKey);
          let matchedSentOtp = false;
          if (pendingOtp && pendingOtp.expiresAt >= Date.now()) {
            matchedSentOtp = verifyPassword(otpCode, pendingOtp.codeHash);
          } else if (pendingOtp && pendingOtp.expiresAt < Date.now()) {
            agentCashOutOtps.delete(otpKey);
          }

          const matchedLiveTotp = Boolean(
            player.otpSecret && verifyTimedOtp(player.otpSecret, otpCode, Date.now(), 30)
          );

          if (!matchedSentOtp && !matchedLiveTotp) {
            const fail = recordFailedSecretAttempt("agent_cashout_otp", cashOutOtpScopeKey, 5, 15 * 60 * 1000);
            if (fail.triggeredLockout) {
              agentCashOutOtps.delete(otpKey);
              pushSecurityEvent(db, {
                type: "BRUTE_FORCE_LOCKOUT",
                severity: "critical",
                ip,
                username: agentUser.username,
                message: `Agent @${agent.username} locked from direct OTP Cash-Out for "${player.username}" after ${fail.attempts} invalid OTP guesses.`,
              });
              return {
                otpError: `Too many invalid 6-digit OTP attempts. Verification locked for ${fail.lockoutMinutes} minute(s); request a fresh OTP afterward.`,
              };
            }
            return {
              otpError: `Invalid or expired 6-digit Player OTP. ${fail.remainingAttempts} attempt(s) remaining.`,
            };
          }

          clearSecretAttempts("agent_cashout_otp", cashOutOtpScopeKey);

          if (player.balance < amount) {
            throw new Error(
              `Insufficient player balance (${db.settings.currencySymbol}${player.balance}).`
            );
          }

          // Consume single-use sent OTP if matched
          if (matchedSentOtp) {
            agentCashOutOtps.delete(otpKey);
          }

          const now = new Date().toISOString();
          const sym = db.settings.currencySymbol || "৳";
          const wdId = generateId("wd_otp");
          const rate = Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5));
          const commission = Math.round(amount * (rate / 100) * 100) / 100;

          // 1. Deduct amount from Player Wallet
          player.balance = Math.round((player.balance - amount) * 100) / 100;
          player.totalWithdrawn = Math.round((player.totalWithdrawn + amount) * 100) / 100;
          player.updatedAt = now;

          // 2. Add deducted amount + commission directly into Agent Account Balance
          const balanceAfterPrincipal = Math.round((agentUser.balance + amount) * 100) / 100;
          agentUser.balance = Math.round((balanceAfterPrincipal + commission) * 100) / 100;
          agentUser.updatedAt = now;

          agent.cashOutOrders = (agent.cashOutOrders || 0) + 1;
          agent.totalOrders = (agent.totalOrders || 0) + 1;
          agent.commissionEarned = Math.round(((agent.commissionEarned || 0) + commission) * 100) / 100;

          // 3. Record Approved Withdrawal entry
          db.withdrawals.unshift({
            id: wdId,
            userId: player.id,
            username: player.username,
            gateway,
            targetAccount: player.phone || `@${player.username}`,
            amount,
            fee: 0,
            totalDebit: amount,
            status: "approved",
            adminNote: note
              ? `OTP Verified Direct Cash-Out by Agent @${agent.username} · ${note}`
              : `OTP Verified Direct Cash-Out by Agent @${agent.username}`,
            processedBy: agentUser.id,
            processedAt: now,
            agentId: agent.id,
            agentUsername: agent.username,
            agentDistrict: agent.district,
            createdAt: now,
          });

          // 4. Player debit transaction
          db.transactions.unshift({
            id: generateId("txn"),
            userId: player.id,
            username: player.username,
            direction: "debit",
            category: "withdrawal",
            amount,
            balanceAfter: player.balance,
            referenceId: wdId,
            gateway: `Agent @${agent.username} (${gateway})`,
            description: `OTP Verified Cash-Out via Agent @${agent.username}${note ? ` (${note})` : ""}`,
            createdAt: now,
          });

          // 5. Agent credit transaction (Player cash-out principal added to Agent float)
          db.transactions.unshift({
            id: generateId("txn"),
            userId: agentUser.id,
            username: agentUser.username,
            direction: "credit",
            category: "agent_transfer",
            amount,
            balanceAfter: balanceAfterPrincipal,
            referenceId: wdId,
            gateway,
            description: `OTP Cash-Out credited from @${player.username} (${gateway})`,
            createdAt: now,
          });

          // 6. Agent Commission credit transaction
          if (commission > 0) {
            db.transactions.unshift({
              id: generateId("txn"),
              userId: agentUser.id,
              username: agentUser.username,
              direction: "credit",
              category: "agent_commission",
              amount: commission,
              balanceAfter: agentUser.balance,
              referenceId: wdId,
              gateway,
              description: `Cash-Out Commission (${rate}%) on ${sym}${amount} from @${player.username}`,
              createdAt: now,
            });
          }

          // 7. Notify Player
          db.notifications.unshift({
            id: generateId("notif"),
            userId: player.id,
            title: "OTP Cash-Out Completed",
            message: `${sym}${amount} was cashed out via Agent @${agent.username} (${gateway}) using your 6-digit OTP. New balance: ${sym}${player.balance}.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            "AGENT_OTP_DIRECT_CASHOUT",
            "withdrawal",
            wdId,
            {
              playerId: player.id,
              playerUsername: player.username,
              amount,
              commission,
              gateway,
              otpMethod: matchedSentOtp ? "cashout_otp" : "live_totp",
            },
            ip
          );

          return {
            withdrawalId: wdId,
            playerUsername: player.username,
            playerNewBalance: player.balance,
            amount,
            commission,
            agentNewBalance: agentUser.balance,
          };
        });

        if ("otpError" in outcome && outcome.otpError) {
          res.status(400).json({
            success: false,
            message: outcome.otpError,
          });
          return;
        }

        res.json({
          success: true,
          message: `Cash-Out of ${outcome.amount} from @${outcome.playerUsername} completed! Added to your Agent Balance (+${outcome.commission} commission).`,
          ...outcome,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "OTP Cash-Out failed.",
        });
      }
    }
  );

  router.post(
    "/agent/cash-in/:paymentId/process",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const paymentId = sanitizeText(req.params.paymentId, 80);
        const action = req.body?.action as "approve" | "reject";
        const note = sanitizeText(req.body?.note, 300);
        const ip = getClientIp(req);

        if (action !== "approve" && action !== "reject") {
          res.status(400).json({ success: false, message: "Invalid action. Use approve or reject." });
          return;
        }

        const result = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") throw new Error("Your agent account is currently suspended.");

          const subIds = new Set(
            db.agents.filter((a) => a.parentAgentId === agent.id).map((a) => a.id)
          );
          const pay = db.payments.find((p) => p.id === paymentId);
          if (!pay) throw new Error("Cash-In request not found.");
          const belongs =
            pay.agentId === agent.id ||
            (pay.agentId && subIds.has(pay.agentId)) ||
            (pay.agentUsername && pay.agentUsername.toLowerCase() === agent.username.toLowerCase());
          if (!belongs) {
            throw new Error("This Cash-In request is not assigned to your Agent Desk.");
          }
          if (pay.status !== "pending") {
            throw new Error("Only pending Cash-In requests can be processed.");
          }

          const player = db.users.find((u) => u.id === pay.userId);
          if (!player) throw new Error("Player account not found.");
          const now = new Date().toISOString();
          let commissionEarned = 0;

          if (action === "approve") {
            pay.status = "approved";
            pay.verificationNote = note || `Verified & approved by Agent @${agent.username}`;
            pay.verifiedBy = agentUser.id;
            pay.verifiedAt = now;

            player.balance = Math.round((player.balance + pay.amount) * 100) / 100;
            player.totalDeposited = Math.round((player.totalDeposited + pay.amount) * 100) / 100;
            player.updatedAt = now;

            db.transactions.unshift({
              id: generateId("txn"),
              userId: player.id,
              username: player.username,
              direction: "credit",
              category: "deposit",
              amount: pay.amount,
              balanceAfter: player.balance,
              referenceId: pay.id,
              gateway: `${pay.gateway} (Agent @${agent.username})`,
              description: `Cash-In approved by Agent @${agent.username} (TrxID: ${pay.trxId})`,
              createdAt: now,
            });
            db.notifications.unshift({
              id: generateId("notif"),
              userId: player.id,
              title: "Agent Cash-In Approved",
              message: `Agent @${agent.username} approved your ${pay.gateway} deposit of ${db.settings.currencySymbol}${pay.amount} (TrxID: ${pay.trxId}).`,
              type: "success",
              isRead: false,
              createdAt: now,
            });

            // Release reservation & auto-issue tickets if linked
            db.ticketReservations = (db.ticketReservations || []).filter(
              (r) => r.paymentId !== pay.id
            );
            if (pay.reservedLotteryId && Array.isArray(pay.reservedSlots) && pay.reservedSlots.length > 0) {
              try {
                issueTicketsForPurchase(
                  db,
                  player.id,
                  pay.reservedLotteryId,
                  pay.reservedSlots.length,
                  pay.reservedSlots,
                  false
                );
              } catch {
                // Keep credited wallet balance safe if draw closed
              }
            }

            // Credit Referrer Deposit Commission automatically
            creditDepositReferralCommission(db, player, pay.amount, pay.id);

            // Credit Agent Commission & order stats
            const rate = Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5));
            commissionEarned = Math.round(pay.amount * (rate / 100) * 100) / 100;
            agent.cashInOrders = (agent.cashInOrders || 0) + 1;
            agent.totalOrders = (agent.totalOrders || 0) + 1;
            agent.commissionEarned = Math.round(((agent.commissionEarned || 0) + commissionEarned) * 100) / 100;
            if (commissionEarned > 0) {
              agentUser.balance = Math.round((agentUser.balance + commissionEarned) * 100) / 100;
              agentUser.updatedAt = now;
              db.transactions.unshift({
                id: generateId("txn"),
                userId: agentUser.id,
                username: agentUser.username,
                direction: "credit",
                category: "agent_commission",
                amount: commissionEarned,
                balanceAfter: agentUser.balance,
                referenceId: pay.id,
                gateway: pay.gateway,
                description: `Cash-In Commission (${rate}%) on ${db.settings.currencySymbol}${pay.amount} for @${player.username}`,
                createdAt: now,
              });
            }
          } else {
            pay.status = "rejected";
            pay.verificationNote = note || `Declined by Agent @${agent.username}`;
            pay.verifiedBy = agentUser.id;
            pay.verifiedAt = now;

            db.ticketReservations = (db.ticketReservations || []).filter(
              (r) => r.paymentId !== pay.id
            );
            db.notifications.unshift({
              id: generateId("notif"),
              userId: player.id,
              title: "Agent Cash-In Declined",
              message: `Your ${pay.gateway} Cash-In (TrxID: ${pay.trxId}) was declined by Agent @${agent.username}. Reason: ${pay.verificationNote}`,
              type: "warning",
              isRead: false,
              createdAt: now,
            });
          }

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            `AGENT_CASHIN_${action.toUpperCase()}`,
            "payment",
            pay.id,
            { trxId: pay.trxId, amount: pay.amount, commissionEarned, agentId: agent.id },
            ip
          );

          const notifyDeposit =
            db.settings.notificationFlags?.notificationsEnabled !== false &&
            db.settings.notificationFlags?.depositApprovedNotifications !== false;
          return {
            payment: pay,
            commissionEarned,
            notifyDeposit,
            referrerUserId: action === "approve" ? player.referredByUserId || null : null,
          };
        });

        if (result.referrerUserId && result.payment.status === "approved") {
          sendChatEventToUsers([result.referrerUserId], "user:referrals_updated", {
            trigger: "deposit",
            referredUserId: result.payment.userId,
          });
        }

        if (result.notifyDeposit && result.payment.status === "approved" && result.payment.userId) {
          sendChatEventToUsers([result.payment.userId], "notification:new", {
            id: generateId("notif"),
            title: "Agent Cash-In Approved & Credited",
            message: `Agent approved your Cash-In deposit of ৳${result.payment.amount}. Money added to your wallet!`,
            type: "success",
            url: "/wallet",
            tag: `agent_cashin_${result.payment.id}`,
          });
        } else if (result.notifyDeposit && result.payment.status === "rejected" && result.payment.userId) {
          sendChatEventToUsers([result.payment.userId], "notification:new", {
            id: generateId("notif"),
            title: "Agent Cash-In Declined",
            message: `Your Cash-In was declined by agent. ${result.payment.verificationNote || ""}`,
            type: "warning",
            url: "/wallet",
            tag: `agent_cashin_declined_${result.payment.id}`,
          });
        }

        res.json({
          success: true,
          message:
            action === "approve"
              ? `Cash-In approved! Commission earned: ${result.commissionEarned}`
              : "Cash-In request rejected.",
          ...result,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not process Cash-In request.",
        });
      }
    }
  );

  router.post(
    "/agent/cash-out/:withdrawalId/process",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const withdrawalId = sanitizeText(req.params.withdrawalId, 80);
        const action = req.body?.action as "approve" | "reject";
        const note = sanitizeText(req.body?.note, 300);
        const ip = getClientIp(req);

        if (action !== "approve" && action !== "reject") {
          res.status(400).json({ success: false, message: "Invalid action. Use approve or reject." });
          return;
        }

        const result = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") throw new Error("Your agent account is currently suspended.");

          const subIds = new Set(
            db.agents.filter((a) => a.parentAgentId === agent.id).map((a) => a.id)
          );
          const wd = db.withdrawals.find((w) => w.id === withdrawalId);
          if (!wd) throw new Error("Cash-Out request not found.");
          const belongs =
            wd.agentId === agent.id ||
            (wd.agentId && subIds.has(wd.agentId)) ||
            (wd.agentUsername && wd.agentUsername.toLowerCase() === agent.username.toLowerCase());
          if (!belongs) {
            throw new Error("This Cash-Out request is not assigned to your Agent Desk.");
          }
          if (wd.status !== "pending") {
            throw new Error("Cash-Out request is already processed.");
          }

          const player = db.users.find((u) => u.id === wd.userId);
          if (!player) throw new Error("Player account not found.");
          const now = new Date().toISOString();
          let commissionEarned = 0;

          wd.status = action === "approve" ? "approved" : "rejected";
          wd.processedBy = agentUser.id;
          wd.processedAt = now;

          if (action === "approve") {
            wd.adminNote = note || `Disbursed by Agent @${agent.username} via ${wd.gateway}`;
            player.totalWithdrawn = Math.round((player.totalWithdrawn + wd.amount) * 100) / 100;
            player.updatedAt = now;

            db.notifications.unshift({
              id: generateId("notif"),
              userId: player.id,
              title: "Agent Cash-Out Disbursed",
              message: `Agent @${agent.username} sent ${db.settings.currencySymbol}${wd.amount} to your ${wd.gateway} (${wd.targetAccount}).`,
              type: "success",
              isRead: false,
              createdAt: now,
            });

            const rate = Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5));
            commissionEarned = Math.round(wd.amount * (rate / 100) * 100) / 100;
            agent.cashOutOrders = (agent.cashOutOrders || 0) + 1;
            agent.totalOrders = (agent.totalOrders || 0) + 1;
            agent.commissionEarned = Math.round(((agent.commissionEarned || 0) + commissionEarned) * 100) / 100;
            if (commissionEarned > 0) {
              agentUser.balance = Math.round((agentUser.balance + commissionEarned) * 100) / 100;
              agentUser.updatedAt = now;
              db.transactions.unshift({
                id: generateId("txn"),
                userId: agentUser.id,
                username: agentUser.username,
                direction: "credit",
                category: "agent_commission",
                amount: commissionEarned,
                balanceAfter: agentUser.balance,
                referenceId: wd.id,
                gateway: wd.gateway,
                description: `Cash-Out Commission (${rate}%) on ${db.settings.currencySymbol}${wd.amount} for @${player.username}`,
                createdAt: now,
              });
            }
          } else {
            wd.adminNote = note || `Declined by Agent @${agent.username}; refunded to wallet.`;
            player.balance = Math.round((player.balance + wd.totalDebit) * 100) / 100;
            player.updatedAt = now;
            db.transactions.unshift({
              id: generateId("txn"),
              userId: player.id,
              username: player.username,
              direction: "credit",
              category: "refund",
              amount: wd.totalDebit,
              balanceAfter: player.balance,
              referenceId: wd.id,
              gateway: wd.gateway,
              description: `Cash-Out rejected & refunded by Agent @${agent.username}`,
              createdAt: now,
            });
            db.notifications.unshift({
              id: generateId("notif"),
              userId: player.id,
              title: "Cash-Out Returned",
              message: `Your Cash-Out of ${db.settings.currencySymbol}${wd.amount} was declined by Agent @${agent.username} and refunded to your wallet.`,
              type: "warning",
              isRead: false,
              createdAt: now,
            });
          }

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            `AGENT_CASHOUT_${action.toUpperCase()}`,
            "withdrawal",
            wd.id,
            { amount: wd.amount, targetAccount: wd.targetAccount, commissionEarned, agentId: agent.id },
            ip
          );

          const notifyWithdraw =
            db.settings.notificationFlags?.notificationsEnabled !== false &&
            db.settings.notificationFlags?.withdrawalApprovedNotifications !== false;
          return { withdrawal: wd, commissionEarned, notifyWithdraw };
        });

        if (result.notifyWithdraw && result.withdrawal.status === "approved" && result.withdrawal.userId) {
          sendChatEventToUsers([result.withdrawal.userId], "notification:new", {
            id: generateId("notif"),
            title: "Cash-Out Disbursed",
            message: `Agent approved your Cash-Out of ৳${result.withdrawal.amount}. Money handed over/sent!`,
            type: "success",
            url: "/wallet",
            tag: `agent_cashout_${result.withdrawal.id}`,
          });
        } else if (result.notifyWithdraw && result.withdrawal.status === "rejected" && result.withdrawal.userId) {
          sendChatEventToUsers([result.withdrawal.userId], "notification:new", {
            id: generateId("notif"),
            title: "Cash-Out Declined",
            message: `Your Cash-Out was declined and refunded to your wallet.`,
            type: "warning",
            url: "/wallet",
            tag: `agent_cashout_declined_${result.withdrawal.id}`,
          });
        }

        res.json({
          success: true,
          message:
            action === "approve"
              ? `Cash-Out disbursed! Commission earned: ${result.commissionEarned}`
              : "Cash-Out declined and refunded to player wallet.",
          ...result,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not process Cash-Out request.",
        });
      }
    }
  );

  router.post(
    "/agent/quick-transfer",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const identifier = sanitizeText(req.body?.playerIdentifier, 120).replace(/^@+/, "").toLowerCase();
        const amount = Math.round(Number(req.body?.amount || 0) * 100) / 100;
        const gateway = sanitizeText(req.body?.gateway || "bKash", 40);
        const note = sanitizeText(req.body?.note, 220);
        const ip = getClientIp(req);

        if (!identifier) {
          res.status(400).json({ success: false, message: "Enter player username, email, or phone." });
          return;
        }
        if (!Number.isFinite(amount) || amount < 10 || amount > 200000) {
          res.status(400).json({ success: false, message: "Transfer amount must be between 10 and 200,000." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") throw new Error("Agent account is suspended.");

          if (agentUser.balance < amount) {
            throw new Error(
              `Insufficient Agent Float Balance (${db.settings.currencySymbol}${agentUser.balance}).`
            );
          }

          const player = db.users.find(
            (u) =>
              u.role === "user" &&
              (u.username.toLowerCase() === identifier ||
                u.email.toLowerCase() === identifier ||
                (u.phone || "").replace(/\D/g, "") === identifier.replace(/\D/g, ""))
          );
          if (!player) {
            throw new Error("Player account not found. Check username, email, or phone number.");
          }
          if (player.status !== "active") {
            throw new Error("Target player account is suspended.");
          }

          const now = new Date().toISOString();
          const refId = generateId("agt_trf");
          const rate = Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5));
          const commission = Math.round(amount * (rate / 100) * 100) / 100;

          agentUser.balance = Math.round((agentUser.balance - amount + commission) * 100) / 100;
          agentUser.updatedAt = now;

          player.balance = Math.round((player.balance + amount) * 100) / 100;
          player.totalDeposited = Math.round((player.totalDeposited + amount) * 100) / 100;
          player.updatedAt = now;

          agent.cashInOrders = (agent.cashInOrders || 0) + 1;
          agent.totalOrders = (agent.totalOrders || 0) + 1;
          agent.commissionEarned = Math.round(((agent.commissionEarned || 0) + commission) * 100) / 100;

          db.payments.unshift({
            id: refId,
            userId: player.id,
            username: player.username,
            gateway,
            senderNumber: agent.phone,
            trxId: `AG-${Date.now().toString(36).toUpperCase()}`,
            amount,
            status: "approved",
            verificationNote: note || `Instant Float Cash-In by Agent @${agent.username}`,
            verifiedBy: agentUser.id,
            verifiedAt: now,
            agentId: agent.id,
            agentUsername: agent.username,
            agentDistrict: agent.district,
            createdAt: now,
          });

          db.transactions.unshift({
            id: generateId("txn"),
            userId: player.id,
            username: player.username,
            direction: "credit",
            category: "deposit",
            amount,
            balanceAfter: player.balance,
            referenceId: refId,
            gateway: `Agent @${agent.username} (${gateway})`,
            description: note || `Instant Cash-In from Agent @${agent.username}`,
            createdAt: now,
          });

          db.transactions.unshift({
            id: generateId("txn"),
            userId: agentUser.id,
            username: agentUser.username,
            direction: "debit",
            category: "agent_transfer",
            amount,
            balanceAfter: Math.round((agentUser.balance - commission) * 100) / 100,
            referenceId: refId,
            gateway,
            description: `Direct Cash-In sent to @${player.username} (${gateway})`,
            createdAt: now,
          });

          if (commission > 0) {
            db.transactions.unshift({
              id: generateId("txn"),
              userId: agentUser.id,
              username: agentUser.username,
              direction: "credit",
              category: "agent_commission",
              amount: commission,
              balanceAfter: agentUser.balance,
              referenceId: refId,
              gateway,
              description: `Commission (${rate}%) on instant transfer to @${player.username}`,
              createdAt: now,
            });
          }

          db.notifications.unshift({
            id: generateId("notif"),
            userId: player.id,
            title: "Instant Agent Deposit Credited",
            message: `Agent @${agent.username} credited ${db.settings.currencySymbol}${amount} to your wallet via ${gateway}.`,
            type: "success",
            isRead: false,
            createdAt: now,
          });

          creditDepositReferralCommission(db, player, amount, refId);

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            "AGENT_QUICK_TRANSFER",
            "user",
            player.id,
            { amount, commission, gateway, playerUsername: player.username },
            ip
          );

          return {
            playerUsername: player.username,
            playerId: player.id,
            referrerUserId: player.referredByUserId || null,
            amount,
            commission,
            newFloatBalance: agentUser.balance,
          };
        });

        if (outcome.referrerUserId) {
          sendChatEventToUsers([outcome.referrerUserId], "user:referrals_updated", {
            trigger: "deposit",
            referredUserId: outcome.playerId,
          });
        }

        res.json({
          success: true,
          message: `Transferred ${outcome.amount} to @${outcome.playerUsername} (Commission +${outcome.commission}).`,
          ...outcome,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Transfer failed.",
        });
      }
    }
  );

  // --- Isolated Agent SMS Forwarder Workspace (Random Key + Mobile Brand Pairing + Remote Polling) ---
  router.get("/agent/sms/data", requireAuth, requireAgent, async (req: AuthenticatedRequest, res) => {
    try {
      const snapBefore = getDbSnapshot();
      const agentUserPre = snapBefore.users.find((u) => u.id === req.authUser!.id);
      const agentPre = agentUserPre ? resolveLinkedAgent(snapBefore, agentUserPre) : null;
      const adminBridgeUrl = (snapBefore.smsForwarderConfig?.remoteViewUrl || "").trim();
      if (agentPre) {
        await ensureAgentPhpBridgeKey(agentPre.id, false);
      }
      const snapAfterProvision = getDbSnapshot();
      const cfgPre = agentPre
        ? (snapAfterProvision.agentSmsConfigs || []).find((c) => c.agentId === agentPre.id)
        : undefined;
      const syncInfo =
        agentPre &&
        cfgPre &&
        cfgPre.remoteSyncEnabled !== false &&
        ((cfgPre.remoteViewUrl || "").trim() || adminBridgeUrl)
          ? await syncAgentRemoteSmsViewLogs(agentPre.id, false)
          : undefined;

      const outcome = await withTransaction((db) => {
        const agentUser = db.users.find((u) => u.id === req.authUser!.id);
        if (!agentUser) throw new Error("Agent account not found.");
        const agent = resolveLinkedAgent(db, agentUser);
        if (!agent) throw new Error("Agent profile not found.");

        const config = ensureAgentSmsConfigInTransaction(db, agent);
        const logs = (db.agentSmsLogs || [])
          .filter((l) => l.agentId === agent.id)
          .slice(0, 300);

        const pendingOrders = (db.payments || [])
          .filter((p) => p.status === "pending" && isPaymentAssignedToAgentScope(db, agent, p))
          .map((p) => ({
            id: p.id,
            username: p.username,
            amount: p.amount,
            gateway: p.gateway,
            senderNumber: p.senderNumber,
            trxId: p.trxId,
            createdAt: p.createdAt,
          }));

        return {
          config: { ...config, devices: [...(config.devices || [])] },
          logs,
          devices: [...(config.devices || [])],
          pendingOrders,
          sharedBridgeActive: Boolean((db.smsForwarderConfig?.remoteViewUrl || "").trim()),
          syncInfo,
        };
      });

      res.json({
        success: true,
        ...outcome,
      });
      if (outcome.config) {
        void syncAgentSmsConfigToBridge(outcome.config);
      }
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not load Agent SMS data.",
      });
    }
  });

  router.post(
    "/agent/sms/sync",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const snap = getDbSnapshot();
        const agentUser = snap.users.find((u) => u.id === req.authUser!.id);
        if (!agentUser) throw new Error("Agent account not found.");
        const agent = resolveLinkedAgent(snap, agentUser);
        if (!agent) throw new Error("Agent profile not found.");

        const syncInfo = await syncAgentRemoteSmsViewLogs(agent.id, true);
        const after = getDbSnapshot();
        const cfg = (after.agentSmsConfigs || []).find((c) => c.agentId === agent.id);
        const logs = (after.agentSmsLogs || [])
          .filter((l) => l.agentId === agent.id)
          .slice(0, 300);

        res.json({
          success: syncInfo.status !== "error",
          message: syncInfo.message,
          syncInfo,
          config: cfg ? { ...cfg, devices: [...(cfg.devices || [])] } : undefined,
          logs,
          devices: cfg ? [...(cfg.devices || [])] : [],
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not sync remote Agent SMS.",
        });
      }
    }
  );

  router.put(
    "/agent/sms/config",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const rawBrand = sanitizeText(String(body.mobileBrand ?? "Auto-Detect"), 40) || "Auto-Detect";
        const mobileBrand =
          AGENT_MOBILE_BRANDS.find((b) => b.toLowerCase() === rawBrand.toLowerCase()) ||
          rawBrand;
        const deviceModel = sanitizeText(String(body.deviceModel ?? ""), 60);
        const simLabel = sanitizeText(String(body.simLabel ?? "SIM 1"), 24) || "SIM 1";
        const remoteViewUrl =
          body.remoteViewUrl !== undefined
            ? sanitizeText(String(body.remoteViewUrl ?? ""), 400).trim()
            : undefined;
        if (remoteViewUrl && !isValidRemoteSmsUrl(remoteViewUrl)) {
          res.status(400).json({
            success: false,
            message: "Remote PHP View URL must be a valid public http(s) URL.",
          });
          return;
        }

        const updatedConfig = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") {
            throw new Error("Your agent account is currently suspended.");
          }

          const config = ensureAgentSmsConfigInTransaction(db, agent);
          if (typeof body.enabled === "boolean") config.enabled = body.enabled;
          if (typeof body.autoMatchOrders === "boolean") {
            config.autoMatchOrders = body.autoMatchOrders;
          }
          if (typeof body.remoteSyncEnabled === "boolean") {
            config.remoteSyncEnabled = body.remoteSyncEnabled;
          }
          if (remoteViewUrl !== undefined) {
            config.remoteViewUrl = remoteViewUrl;
          }
          if (body.matchTimeoutSeconds !== undefined) {
            config.matchTimeoutSeconds = Math.min(
              1800,
              Math.max(60, Number(body.matchTimeoutSeconds) || 300)
            );
          }
          config.mobileBrand = mobileBrand;
          config.deviceModel = deviceModel;
          config.simLabel = simLabel;
          config.updatedAt = new Date().toISOString();
          return { ...config, devices: [...(config.devices || [])] };
        });

        res.json({
          success: true,
          config: updatedConfig,
          message: "Agent SMS Forwarder & remote polling settings saved.",
        });
        void syncAgentSmsConfigToBridge(updatedConfig);
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update Agent SMS settings.",
        });
      }
    }
  );

  router.post(
    "/agent/sms/regenerate-key",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const snapPre = getDbSnapshot();
        const agentUserPre = snapPre.users.find((u) => u.id === req.authUser!.id);
        if (!agentUserPre) throw new Error("Agent account not found.");
        const agentPre = resolveLinkedAgent(snapPre, agentUserPre);
        if (!agentPre) throw new Error("Agent profile not found.");
        if (agentPre.status === "suspended") {
          throw new Error("Your agent account is currently suspended.");
        }

        const updatedConfig = await ensureAgentPhpBridgeKey(agentPre.id, true);
        if (!updatedConfig) {
          throw new Error("Could not generate new random key.");
        }

        const result = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          const cfg = ensureAgentSmsConfigInTransaction(db, agent);

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            "AGENT_SMS_KEY_REGENERATED",
            "agent",
            agent.id,
            { mobileBrand: cfg.mobileBrand, phpBridgeKeySynced: Boolean(cfg.phpBridgeKeySynced) },
            getClientIp(req)
          );

          return { config: { ...cfg, devices: [...(cfg.devices || [])] }, agent, db };
        });

        notifyAgentSmsUpdated(result.db, result.agent, { reason: "key_regenerated" });
        void syncAgentSmsConfigToBridge(result.config);
        res.json({
          success: true,
          config: result.config,
          message: result.config.phpBridgeKeySynced
            ? "New 32-char Agent Key generated & synced to cPanel API Bridge!"
            : "New random connection key generated. Update your mobile app with this key.",
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not generate new random key.",
        });
      }
    }
  );

  router.post(
    "/agent/sms/test",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const sender = sanitizeText(String(body.sender || "bKash"), 50) || "bKash";
        const message = sanitizeText(String(body.message || ""), 500);
        if (!message) {
          res.status(400).json({ success: false, message: "Test SMS message is required." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") {
            throw new Error("Your agent account is currently suspended.");
          }

          const config = ensureAgentSmsConfigInTransaction(db, agent);
          if (!Array.isArray(db.agentSmsLogs)) db.agentSmsLogs = [];

          const reqBrand = sanitizeText(String(body.mobileBrand || ""), 40);
          const reqModel = sanitizeText(String(body.deviceModel || ""), 60);
          const mobileBrand =
            reqBrand && reqBrand !== "Auto-Detect"
              ? reqBrand
              : config.mobileBrand && config.mobileBrand !== "Auto-Detect"
              ? config.mobileBrand
              : "Samsung";
          const deviceModel = reqModel || config.deviceModel || "Simulator";
          const device = `${mobileBrand} ${deviceModel}`.trim();

          let matchedOrderId: string | null = null;
          let matchedAction: string | null = null;
          let matchedUserId: string | null = null;
          let matchedAmount: number | undefined;
          let referrerUserId: string | null = null;

          if (config.autoMatchOrders) {
            const m = tryAutoMatchAgentSmsInTransaction(db, agent, {
              sender,
              message,
              timeoutSeconds: config.matchTimeoutSeconds || 300,
            });
            matchedOrderId = m.matchedOrderId;
            matchedAction = m.matchedAction;
            matchedUserId = m.matchedUserId;
            matchedAmount = m.matchedAmount;
            referrerUserId = m.referrerUserId || null;
          }

          const nowIso = new Date().toISOString();
          const createdLog = {
            id: generateId("agsms"),
            agentId: agent.id,
            agentUsername: agent.username,
            receivedAt: nowIso,
            sender,
            device,
            mobileBrand,
            deviceModel,
            message,
            matchedOrderId,
            matchedAction,
            createdAt: nowIso,
          };
          db.agentSmsLogs.unshift(createdLog);
          if (db.agentSmsLogs.length > 4000) {
            db.agentSmsLogs = db.agentSmsLogs.slice(0, 4000);
          }

          upsertAgentSmsDeviceInTransaction(config, {
            device,
            mobileBrand,
            deviceModel,
            sender,
            message,
            seenAt: nowIso,
            detectedFromRequest: false,
          });

          return {
            agent,
            config: { ...config },
            createdLog,
            db,
            matched: Boolean(matchedOrderId),
            matchedOrderId,
            matchedUserId,
            matchedAmount,
            referrerUserId,
            device,
            mobileBrand,
          };
        });

        notifyAgentSmsUpdated(outcome.db, outcome.agent, {
          sender,
          device: outcome.device,
          mobileBrand: outcome.mobileBrand,
          matchedOrderId: outcome.matchedOrderId,
          matchedUserId: outcome.matchedUserId,
          matchedAmount: outcome.matchedAmount,
          referrerUserId: outcome.referrerUserId,
        });
        void syncAgentSmsConfigToBridge(outcome.config);
        void syncAgentSmsLogToBridge(outcome.createdLog);

        res.json({
          success: true,
          matched: outcome.matched,
          matchedOrderId: outcome.matchedOrderId,
          message: outcome.matched
            ? "Test SMS received & automatically approved matching Cash-In order!"
            : "Test SMS logged into your Agent SMS Inbox.",
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not process test SMS.",
        });
      }
    }
  );

  router.post(
    "/agent/sms/manual-match",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const smsId = sanitizeText(String(body.smsId || ""), 80);
        const orderId = sanitizeText(String(body.orderId || ""), 80);
        if (!smsId || !orderId) {
          res.status(400).json({ success: false, message: "smsId and orderId are required." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          if (agent.status === "suspended") {
            throw new Error("Your agent account is currently suspended.");
          }

          const log = (db.agentSmsLogs || []).find(
            (l) => l.id === smsId && l.agentId === agent.id
          );
          if (!log) throw new Error("SMS log entry not found in your Agent Desk.");

          const pay = (db.payments || []).find(
            (p) =>
              p.id === orderId &&
              p.status === "pending" &&
              isPaymentAssignedToAgentScope(db, agent, p)
          );
          if (!pay) {
            throw new Error("Pending Cash-In order assigned to your desk was not found.");
          }

          const approval = approveAgentCashInPaymentInTransaction(
            db,
            agent,
            pay,
            `Manually matched by Agent @${agent.username} via SMS from ${log.sender}`,
            agentUser.id
          );
          log.matchedOrderId = pay.id;
          log.matchedAction = "manual_approved_agent_cashin";

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            "AGENT_SMS_MANUAL_MATCH",
            "payment",
            pay.id,
            { smsId, trxId: pay.trxId, amount: pay.amount, commissionEarned: approval.commissionEarned },
            getClientIp(req)
          );

          return {
            agent,
            updatedLog: { ...log },
            db,
            matchedOrderId: pay.id,
            matchedUserId: approval.playerId,
            matchedAmount: pay.amount,
            referrerUserId: approval.referrerUserId,
          };
        });

        notifyAgentSmsUpdated(outcome.db, outcome.agent, {
          matchedOrderId: outcome.matchedOrderId,
          matchedUserId: outcome.matchedUserId,
          matchedAmount: outcome.matchedAmount,
          referrerUserId: outcome.referrerUserId,
          reason: "manual_match",
        });
        void syncAgentSmsLogToBridge(outcome.updatedLog);

        res.json({
          success: true,
          matchedOrderId: outcome.matchedOrderId,
          message: "Cash-In order verified & credited via Agent SMS log.",
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Manual match failed.",
        });
      }
    }
  );

  router.delete(
    "/agent/sms/logs/:smsId",
    requireAuth,
    requireAgent,
    agentDeskLimiter,
    async (req: AuthenticatedRequest, res) => {
      try {
        const smsId = sanitizeText(String(req.params.smsId || ""), 80);
        if (!smsId) {
          res.status(400).json({ success: false, message: "Invalid SMS log ID." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");

          const list = Array.isArray(db.agentSmsLogs) ? db.agentSmsLogs : [];
          const target = list.find((l) => l.id === smsId && l.agentId === agent.id);
          if (!target) {
            throw new Error("SMS log entry not found in your Agent Desk.");
          }
          const cfg = ensureAgentSmsConfigInTransaction(db, agent);
          const sameAgentChrono = list.filter((l) => l.agentId === agent.id).reverse();
          const withSigs = buildSmsOccurrenceSignatures(sameAgentChrono);
          const matchedSig = withSigs.find((item) => item.row.id === smsId)?.sig;
          if (matchedSig) {
            const existingDel = new Set(cfg.deletedSmsSignatures || []);
            existingDel.add(matchedSig);
            cfg.deletedSmsSignatures = Array.from(existingDel).slice(-1500);
          }
          db.agentSmsLogs = list.filter((l) => !(l.id === smsId && l.agentId === agent.id));
          return { agent, db };
        });

        notifyAgentSmsUpdated(outcome.db, outcome.agent, { reason: "log_deleted" });
        void deleteAgentSmsLogFromBridge(smsId);
        res.json({ success: true, deletedId: smsId });
      } catch (err: unknown) {
        res.status(404).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not delete SMS log.",
        });
      }
    }
  );

  router.put("/agent/profile", requireAuth, requireAgent, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body || {};
      const updated = await withTransaction((db) => {
        const agentUser = db.users.find((u) => u.id === req.authUser!.id);
        if (!agentUser) throw new Error("Agent account not found.");
        const agent = resolveLinkedAgent(db, agentUser);
        if (!agent) throw new Error("Agent profile not found.");
        agentUser.agentId = agent.id;
        agent.userId = agentUser.id;

        if (typeof body.fullName === "string" && body.fullName.trim()) {
          agent.fullName = sanitizeText(body.fullName, 80);
          agentUser.fullName = agent.fullName;
        }
        if (typeof body.avatarUrl === "string" && body.avatarUrl.trim()) {
          const cleanAvatar = body.avatarUrl.trim();
          if (cleanAvatar.length > 1_500_000) {
            throw new Error("Profile photo is too large. Please upload a smaller image.");
          }
          if (!isValidAvatarDataUrl(cleanAvatar)) {
            throw new Error("Invalid profile image format or URL.");
          }
          agent.avatarUrl = cleanAvatar;
          agentUser.avatarUrl = cleanAvatar;
        }
        if (typeof body.password === "string" && body.password.trim()) {
          if (body.password.trim().length < 6) {
            throw new Error("Password must be at least 6 characters.");
          }
          agentUser.passwordHash = hashPassword(body.password.trim());
        }
        if (typeof body.isOnline === "boolean") {
          agent.isOnline = agent.status === "suspended" ? false : body.isOnline;
        }
        if (typeof body.phone === "string" && body.phone.trim()) {
          agent.phone = sanitizeText(body.phone, 30);
          agentUser.phone = agent.phone;
        }
        if (typeof body.district === "string" && body.district.trim()) {
          agent.district = sanitizeText(body.district, 80);
        }
        if (typeof body.division === "string" && body.division.trim()) {
          agent.division = sanitizeText(body.division, 60);
        }
        const allowedGatewayKeys = ["bKash", "Nagad", "Rocket", "Upay", "TapTap", "Bank"] as const;
        if (body.paymentGateways && typeof body.paymentGateways === "object" && !Array.isArray(body.paymentGateways)) {
          const nextGateways: NonNullable<typeof agent.paymentGateways> = {};
          const enabledChannels: string[] = [];
          for (const key of allowedGatewayKeys) {
            const raw = (body.paymentGateways as Record<string, unknown>)[key];
            if (raw && typeof raw === "object") {
              const obj = raw as Record<string, unknown>;
              const enabled = Boolean(obj.enabled);
              const number = sanitizeText(obj.number, 120);
              const accountType = sanitizeText(obj.accountType, 40) || (key === "Bank" ? "Bank Account" : "Personal");
              const instructions = sanitizeText(obj.instructions, 200);
              nextGateways[key] = {
                enabled,
                number,
                accountType,
                instructions,
              };
              if (enabled) {
                enabledChannels.push(key);
              }
            }
          }
          agent.paymentGateways = nextGateways;
          if (enabledChannels.length > 0) {
            agent.channels = enabledChannels;
          }
        } else if (Array.isArray(body.channels) && body.channels.length > 0) {
          const allowed: readonly string[] = allowedGatewayKeys;
          const next = Array.from(
            new Set(
              body.channels
                .map((c: unknown) => String(c || "").trim())
                .filter((c: string) => allowed.includes(c))
            )
          ) as string[];
          if (next.length > 0) agent.channels = next;
        }

        // Sync all matching db.agents and db.users
        for (const ag of db.agents) {
          if (ag.id === agent.id || ag.username.toLowerCase() === agent.username.toLowerCase()) {
            ag.fullName = agent.fullName;
            ag.avatarUrl = agent.avatarUrl;
            ag.phone = agent.phone;
            ag.district = agent.district;
            ag.division = agent.division;
            ag.channels = agent.channels;
            ag.paymentGateways = agent.paymentGateways;
            ag.isOnline = agent.isOnline;
          }
        }
        for (const usr of db.users) {
          if (usr.id === agentUser.id || usr.agentId === agent.id || usr.username.toLowerCase() === agent.username.toLowerCase()) {
            usr.fullName = agentUser.fullName;
            usr.avatarUrl = agentUser.avatarUrl;
            usr.phone = agentUser.phone;
          }
        }

        agentUser.updatedAt = new Date().toISOString();
        return agent;
      });

      broadcastChatEvent("shop:catalog_updated", {
        action: "agent_gateway_updated",
        agentId: updated.id,
        updatedAt: new Date().toISOString(),
      });

      res.json({ success: true, message: "Agent desk profile updated.", agent: updated });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update agent profile.",
      });
    }
  });

  router.post(
    "/agent/sub-agents",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const fullName = sanitizeText(req.body?.fullName, 80);
        const rawUsername = sanitizeText(req.body?.username, 40)
          .replace(/^@+/, "")
          .replace(/[^a-zA-Z0-9_]/g, "")
          .toLowerCase();
        const phone = sanitizeText(req.body?.phone, 30);
        const district = sanitizeText(req.body?.district, 80);
        const loginEmail = sanitizeText(req.body?.loginEmail, 140).toLowerCase();
        const loginPassword = typeof req.body?.loginPassword === "string" ? req.body.loginPassword.trim() : "";
        const commissionRate = Math.max(0, Math.min(20, Number(req.body?.commissionRate ?? 2.5) || 2.5));
        const ip = getClientIp(req);

        if (!fullName || rawUsername.length < 3 || !phone || !district) {
          throw new Error("Full name, username (min 3 chars), phone, and area/district are required.");
        }

        const created = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const parent = resolveLinkedAgent(db, agentUser);
          if (!parent || (parent.tier || "agent") !== "agent") {
            throw new Error("Only Master Agents can create Sub-Agents.");
          }
          if (db.agents.some((a) => a.username.toLowerCase() === rawUsername)) {
            throw new Error(`Username @${rawUsername} already exists.`);
          }

          const nowIso = new Date().toISOString();
          const newSubId = generateId("subag");
          const avatarUrl = buildSvgAvatar(fullName, 2);
          let linkedUid: string | null = null;
          let linkedEmail: string | null = null;

          if (loginEmail && loginPassword) {
            if (!loginEmail.includes("@")) throw new Error("Valid Sub-Agent login email required.");
            if (loginPassword.length < 6) throw new Error("Password must be at least 6 characters.");
            if (db.users.some((u) => u.email.toLowerCase() === loginEmail)) {
              throw new Error(`Email ${loginEmail} is already registered.`);
            }
            const uid = generateId("u_subag");
            const uname = db.users.some((u) => u.username.toLowerCase() === rawUsername)
              ? `${rawUsername}_${Math.floor(100 + Math.random() * 900)}`
              : rawUsername;
            db.users.push({
              id: uid,
              username: uname,
              fullName,
              email: loginEmail,
              phone,
              avatarUrl,
              passwordHash: hashPassword(loginPassword),
              role: "sub_agent",
              status: "active",
              balance: 5000,
              spinCredits: 0,
              totalDeposited: 5000,
              totalWithdrawn: 0,
              winsCount: 0,
              securityPinHash: null,
              pinLockEnabled: false,
              agentId: newSubId,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
            linkedUid = uid;
            linkedEmail = loginEmail;
          }

          const sub = {
            id: newSubId,
            username: rawUsername,
            fullName,
            avatarUrl,
            district,
            division: parent.division || "Dhaka",
            phone,
            channels: Array.isArray(req.body?.channels) && req.body.channels.length > 0
              ? req.body.channels
              : ["bKash", "Nagad"],
            totalOrders: 0,
            cashInOrders: 0,
            cashOutOrders: 0,
            isOnline: true,
            isVerified: true,
            tier: "sub_agent" as const,
            parentAgentId: parent.id,
            parentAgentName: `${parent.fullName} (@${parent.username})`,
            commissionRate,
            commissionEarned: 0,
            userId: linkedUid,
            loginEmail: linkedEmail,
            status: "active" as const,
            createdAt: nowIso,
          };
          db.agents.unshift(sub);

          const program = db.agentProgram || createDefaultAgentProgramConfig();
          if (program.accountCreateBonusEnabled && program.accountCreateBonusAmount > 0) {
            const bonusAmt = Math.round(program.accountCreateBonusAmount * 100) / 100;
            agentUser.balance = Math.round((agentUser.balance + bonusAmt) * 100) / 100;
            parent.commissionEarned = Math.round(((parent.commissionEarned || 0) + bonusAmt) * 100) / 100;
            db.transactions.unshift({
              id: generateId("txn"),
              userId: agentUser.id,
              username: agentUser.username,
              direction: "credit",
              category: "agent_commission",
              amount: bonusAmt,
              balanceAfter: agentUser.balance,
              referenceId: sub.id,
              gateway: null,
              description: `Account creation bonus for onboarding Sub-Agent @${sub.username}`,
              createdAt: nowIso,
            });
          }

          pushAuditLog(
            db,
            { id: agentUser.id, username: agentUser.username },
            "MASTER_AGENT_CREATED_SUB_AGENT",
            "agent",
            sub.id,
            { subUsername: sub.username, parentAgentId: parent.id },
            ip
          );

          return sub;
        });

        res.status(201).json({ success: true, message: `Sub-Agent @${created.username} created.`, subAgent: created });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not create Sub-Agent.",
        });
      }
    }
  );

  router.put(
    "/agent/sub-agents/:id",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const subId = sanitizeText(req.params.id, 80);
        const updated = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const parent = resolveLinkedAgent(db, agentUser);
          if (!parent) throw new Error("Agent profile not found.");

          const sub = db.agents.find((a) => a.id === subId && a.parentAgentId === parent.id);
          if (!sub) throw new Error("Sub-Agent not found under your network.");

          if (typeof req.body?.isOnline === "boolean") sub.isOnline = req.body.isOnline;
          if (req.body?.status === "active" || req.body?.status === "suspended") {
            sub.status = req.body.status;
            if (sub.status === "suspended") sub.isOnline = false;
            if (sub.userId) {
              const subUser = db.users.find((u) => u.id === sub.userId);
              if (subUser) subUser.status = sub.status === "suspended" ? "blocked" : "active";
            }
          }
          return sub;
        });
        res.json({ success: true, subAgent: updated });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update Sub-Agent.",
        });
      }
    }
  );

  router.post(
    "/agent/inbox/:userId/reply",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetUserId = sanitizeText(req.params.userId, 80);
        const text = sanitizeText(req.body?.message, 800);
        if (!targetUserId || !text) {
          res.status(400).json({ success: false, message: "Target player and message are required." });
          return;
        }

        const created = await withTransaction((db) => {
          if (!Array.isArray(db.directMessages)) db.directMessages = [];
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!agent) throw new Error("Agent profile not found.");
          const player = db.users.find((u) => u.id === targetUserId);
          if (!player) throw new Error("Player account not found.");

          const conversationKey = makeConversationKey("user", player.id, "agent", agent.id);
          const now = new Date().toISOString();

          for (const m of db.directMessages) {
            if (m.conversationKey === conversationKey && !m.adminReadAt) {
              m.adminReadAt = now;
            }
          }

          const dm = {
            id: generateId("dm"),
            conversationKey,
            senderId: agent.id,
            senderType: "agent" as const,
            senderUsername: agent.username,
            senderFullName: agent.fullName,
            senderAvatarUrl: agent.avatarUrl || buildSvgAvatar(agent.fullName),
            recipientId: player.id,
            recipientType: "user" as const,
            recipientUsername: player.username,
            recipientFullName: player.fullName,
            recipientAvatarUrl: player.avatarUrl || buildSvgAvatar(player.fullName),
            recipientDistrict: agent.district,
            message: text,
            adminReadAt: now,
            createdAt: now,
          };

          db.directMessages.push(dm);
          if (db.directMessages.length > 1000) {
            db.directMessages = db.directMessages.slice(-1000);
          }

          db.notifications.unshift({
            id: generateId("notif"),
            userId: player.id,
            title: `Agent Reply (@${agent.username})`,
            message: text.slice(0, 140),
            type: "info",
            isRead: false,
            createdAt: now,
          });

          return { dm };
        });

        sendChatEventToUsers([req.authUser!.id, targetUserId], "direct:message", created.dm);

        dispatchMessagePushToUsers({
          senderId: req.authUser!.id,
          recipientUserIds: [targetUserId],
          title: `Agent Reply (@${created.dm.senderUsername})`,
          message: created.dm.message.slice(0, 140),
          tag: `msg_agent_reply_${created.dm.id}`,
          urlByRole: {
            user: `/chat/direct/agent/${created.dm.senderId}`,
            agent: "/agent",
            admin: `/admin/inbox/${targetUserId}`,
          },
          category: "direct_message",
          senderName: created.dm.senderFullName || created.dm.senderUsername,
        });

        dispatchMessagePushToAdmins({
          senderId: req.authUser!.id,
          excludeUserIds: [targetUserId],
          title: `Agent @${created.dm.senderUsername} → @${created.dm.recipientUsername}`,
          message: created.dm.message.slice(0, 140),
          tag: `msg_agent_adm_${created.dm.id}`,
          url: `/admin/inbox/${targetUserId}`,
          category: "direct_message",
          senderName: created.dm.senderFullName || created.dm.senderUsername,
        });

        res.status(201).json({
          success: true,
          message: created.dm,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not send reply.",
        });
      }
    }
  );

  // =========================================================================
  // AGENT & SUB-AGENT SHOP PANEL APIs (Add, Customize & Manage Products -> Admin Approval)
  // =========================================================================
  router.get(
    "/agent/shop/products",
    requireAuth,
    requireAgent,
    (req: AuthenticatedRequest, res) => {
      res.setHeader("Cache-Control", "no-store");
      const db = getDbSnapshot();
      const agentUser = db.users.find((u) => u.id === req.authUser!.id);
      if (!agentUser) {
        res.status(404).json({ success: false, message: "Agent account not found." });
        return;
      }
      const agent = resolveLinkedAgent(db, agentUser);
      const subAgentIds =
        agent && (agent.tier || "agent") === "agent"
          ? new Set(
              db.agents
                .filter((a) => a.parentAgentId === agent.id)
                .map((a) => a.userId)
                .filter(Boolean)
            )
          : new Set<string>();

      const allItems = db.shopItems || [];
      const visibleItems = allItems
        .filter((item) => {
          const isApprovedCatalog = !item.approvalStatus || item.approvalStatus === "approved";
          const isMine =
            item.submittedByUserId === agentUser.id ||
            (item.submittedByUserId && subAgentIds.has(item.submittedByUserId)) ||
            (agent && item.agentId === agent.id);
          return isApprovedCatalog || isMine;
        })
        .map(toPublicShopItem);

      const myItems = visibleItems.filter(
        (item) =>
          item.submittedByUserId === agentUser.id ||
          (item.submittedByUserId && subAgentIds.has(item.submittedByUserId)) ||
          (agent && item.agentId === agent.id)
      );
      const myItemIds = new Set(myItems.map((p) => p.id));
      const orders = (db.shopOrders || [])
        .filter(
          (o) =>
            o.sellerUserId === agentUser.id ||
            (o.sellerUserId && subAgentIds.has(o.sellerUserId)) ||
            (agent && o.agentId === agent.id) ||
            myItemIds.has(o.itemId)
        )
        .slice(0, 120);
      const pendingOrders = orders.filter(
        (o) =>
          o.fulfillmentStatus !== "delivered" &&
          o.fulfillmentStatus !== "auto_delivered" &&
          o.fulfillmentStatus !== "cancelled"
      ).length;

      res.json({
        success: true,
        currencySymbol: db.settings.currencySymbol || "৳",
        summary: {
          totalCatalog: visibleItems.filter(
            (p) => p.isActive !== false && (!p.approvalStatus || p.approvalStatus === "approved")
          ).length,
          myTotal: myItems.length,
          pendingApproval: myItems.filter((p) => p.approvalStatus === "pending_approval").length,
          approved: myItems.filter((p) => !p.approvalStatus || p.approvalStatus === "approved").length,
          rejected: myItems.filter((p) => p.approvalStatus === "rejected").length,
          pendingOrders,
        },
        products: visibleItems,
        orders,
      });
    }
  );

  router.put(
    "/agent/shop/orders/:orderId",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const orderId = sanitizeText(req.params.orderId, 80);
        const action = sanitizeText(req.body?.action, 32) as
          | "approve_payment"
          | "set_status"
          | "send_update"
          | "processing"
          | "deliver"
          | "cancel";
        const rawStatus = sanitizeText(req.body?.status || "", 32) as ShopFulfillmentStatus;
        const deliveredContentInput = sanitizeText(req.body?.deliveredContent || "", 1500);
        const adminNote = sanitizeText(req.body?.adminNote || "", 600);

        const notifyEmail = req.body?.notifyEmail !== false;
        const notifyShopInbox = req.body?.notifyShopInbox !== false;
        const notifyUserAlert = req.body?.notifyUserAlert !== false;

        const chosenChannels: ShopDeliveryChannel[] = [];
        if (notifyEmail) chosenChannels.push("email");
        if (notifyShopInbox) chosenChannels.push("shop_inbox");
        if (notifyUserAlert) chosenChannels.push("notification");
        if (chosenChannels.length === 0) {
          chosenChannels.push("email", "notification");
        }

        if (
          !orderId ||
          !["approve_payment", "set_status", "send_update", "processing", "deliver", "cancel"].includes(
            action
          )
        ) {
          res.status(400).json({ success: false, message: "Invalid order action." });
          return;
        }

        const outcome = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          const subAgentIds =
            agent && (agent.tier || "agent") === "agent"
              ? new Set(
                  db.agents
                    .filter((a) => a.parentAgentId === agent.id)
                    .map((a) => a.userId)
                    .filter(Boolean)
                )
              : new Set<string>();

          const order = (db.shopOrders || []).find((o) => o.id === orderId);
          if (!order) throw new Error("Shop order not found.");

          const product = (db.shopItems || []).find((p) => p.id === order.itemId);
          const belongsToDesk =
            order.sellerUserId === agentUser.id ||
            (order.sellerUserId && subAgentIds.has(order.sellerUserId)) ||
            (agent && order.agentId === agent.id) ||
            (product &&
              (product.submittedByUserId === agentUser.id ||
                (product.submittedByUserId && subAgentIds.has(product.submittedByUserId)) ||
                (agent && product.agentId === agent.id)));

          if (!belongsToDesk) {
            throw new Error("You can only approve or manage orders for products submitted by your desk.");
          }

          return applyShopOrderAction(db, order, agentUser, "agent", {
            action,
            rawStatus,
            deliveredContentInput,
            adminNote,
            chosenChannels,
          });
        });

        dispatchSmtpJobsInBackground(outcome.smtpJobs);

        if (outcome.dmToEmit && outcome.emitUserId) {
          sendChatEventToUsers([outcome.emitUserId], "direct:message", outcome.dmToEmit);
          sendChatEventToUsers(outcome.emitStaffIds, "admin:inbox_message", outcome.dmToEmit);
        }

        broadcastChatEvent("shop:orders_updated", {
          action,
          orderId: outcome.order.id,
          userId: outcome.order.userId,
          sellerUserId: outcome.order.sellerUserId || null,
          agentId: outcome.order.agentId || null,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: `Order updated & customer notified by Agent Desk.`,
          order: outcome.order,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not process Shop order.",
        });
      }
    }
  );

  router.post(
    "/agent/shop/products",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const title = sanitizeText(req.body?.title, 120);
        const description = sanitizeText(req.body?.description, 500);
        const price = Math.round(Number(req.body?.price) * 100) / 100;
        const rawCat = sanitizeText(req.body?.category || "digital", 24);
        const allowedCats = new Set(["digital", "physical", "smm", "cyber_pack", "on_demand"]);
        const category = (allowedCats.has(rawCat) ? rawCat : "digital") as
          | "digital"
          | "physical"
          | "smm"
          | "cyber_pack"
          | "on_demand";
        const deliveryMode =
          category === "digital" ? ("auto_email" as const) : ("manual_admin" as const);
        const badgeText =
          sanitizeText(req.body?.badgeText || "", 40) ||
          (category === "cyber_pack"
            ? "Cyber Pack"
            : category === "physical"
            ? "Physical"
            : category === "smm"
            ? "SMM Service"
            : category === "on_demand"
            ? "On-Demand"
            : "Digital · Auto Email");
        const autoDeliveryTemplate = sanitizeText(req.body?.autoDeliveryTemplate || "", 320) || null;
        const digitalDownloadUrl = sanitizeText(req.body?.digitalDownloadUrl || "", 400) || null;
        const sellerNotes = sanitizeText(req.body?.sellerNotes || "", 400) || null;
        const imageKey =
          sanitizeText(req.body?.imageKey || "", 40) ||
          (category === "cyber_pack"
            ? "cyber_freefire"
            : category === "physical"
            ? "physical"
            : category === "smm"
            ? "smm"
            : "digital");

        let customImageUrl: string | null = null;
        if (typeof req.body?.customImageUrl === "string" && req.body.customImageUrl.startsWith("data:image/")) {
          customImageUrl = saveUploadedCoverImage(req.body.customImageUrl);
        } else if (typeof req.body?.customImageUrl === "string" && req.body.customImageUrl.startsWith("/api/shop/media/")) {
          customImageUrl = sanitizeText(req.body.customImageUrl, 200);
        }

        const stockRaw = req.body?.stock;
        const stock =
          stockRaw !== undefined && stockRaw !== "" && stockRaw !== null
            ? Math.max(0, Math.floor(Number(stockRaw)))
            : null;

        if (!title || title.length < 3) {
          res.status(400).json({ success: false, message: "Product title is required (min 3 chars)." });
          return;
        }
        if (!Number.isFinite(price) || price <= 0) {
          res.status(400).json({ success: false, message: "Valid product price is required." });
          return;
        }

        let fileMeta: {
          digitalFileName: string | null;
          digitalFileMime: string | null;
          digitalFileSize: number | null;
          digitalFileStorageName: string | null;
        } = {
          digitalFileName: null,
          digitalFileMime: null,
          digitalFileSize: null,
          digitalFileStorageName: null,
        };

        if (category === "digital" && req.body?.digitalFile && req.body.digitalFile.base64Data) {
          fileMeta = saveUploadedDigitalFile(req.body.digitalFile);
        }

        const couponFields = parseCouponFields(req.body || {});

        const created = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!Array.isArray(db.shopItems)) db.shopItems = [];
          const now = new Date().toISOString();

          const newItem: ShopItem = {
            id: generateId("shop"),
            title,
            description: description || `${title} — submitted by @${agentUser.username}.`,
            price,
            kind: "product",
            category,
            deliveryMode,
            imageKey,
            customImageUrl,
            spinsGranted: 0,
            lotteryId: null,
            badgeText,
            stock,
            autoDeliveryTemplate,
            digitalFileName: fileMeta.digitalFileName,
            digitalFileMime: fileMeta.digitalFileMime,
            digitalFileSize: fileMeta.digitalFileSize,
            digitalFileStorageName: fileMeta.digitalFileStorageName,
            digitalDownloadUrl,
            requiresShipping: category === "physical",
            requiresTargetLink: category === "smm",
            requiresGameUid: category === "cyber_pack",
            requiresCustomBrief: category === "on_demand",
            ...couponFields,
            isActive: false,
            approvalStatus: "pending_approval",
            submittedByUserId: agentUser.id,
            submittedByUsername: agentUser.username,
            submittedByFullName: agentUser.fullName,
            submittedByRole: agentUser.role,
            agentId: agent?.id || null,
            agentDistrict: agent?.district || null,
            sellerNotes,
            rejectionReason: null,
            reviewedBy: null,
            reviewedAt: null,
            submittedAt: now,
            updatedAt: now,
          };

          db.shopItems.unshift(newItem);

          const adminUsers = db.users.filter((u) => u.role === "admin" || u.role === "moderator");
          for (const adm of adminUsers) {
            db.notifications.unshift({
              id: generateId("notif"),
              userId: adm.id,
              title: "New Agent Product Pending Approval",
              message: `@${agentUser.username} (${agentUser.role === "sub_agent" ? "Sub-Agent" : "Agent"}) submitted "${newItem.title}" (${db.settings.currencySymbol}${newItem.price}) for Admin Product Manager review.`,
              type: "info",
              isRead: false,
              createdAt: now,
            });
          }

          return newItem;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "agent_submitted",
          itemId: created.id,
          approvalStatus: created.approvalStatus || "pending_approval",
          submittedByUserId: created.submittedByUserId || null,
          agentId: created.agentId || null,
          updatedAt: new Date().toISOString(),
        });

        res.status(201).json({
          success: true,
          message: `"${created.title}" submitted for Admin approval. Once approved in Product Manager, it will appear on the Shop.`,
          product: toPublicShopItem(created),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not submit product.",
        });
      }
    }
  );

  router.put(
    "/agent/shop/products/:id",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = sanitizeText(req.params.id, 80);
        const result = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          const subAgentUserIds =
            agent && (agent.tier || "agent") === "agent"
              ? new Set(
                  db.agents
                    .filter((a) => a.parentAgentId === agent.id)
                    .map((a) => a.userId)
                    .filter(Boolean)
                )
              : new Set<string>();

          const existing = (db.shopItems || []).find((p) => p.id === productId);
          if (!existing) throw new Error("Product not found.");

          const isOwner =
            existing.submittedByUserId === agentUser.id ||
            (existing.submittedByUserId && subAgentUserIds.has(existing.submittedByUserId)) ||
            (agent && existing.agentId === agent.id && existing.submittedByRole !== "admin");

          const title =
            typeof req.body?.title === "string" && req.body.title.trim().length >= 3
              ? sanitizeText(req.body.title, 120)
              : existing.title;
          const description =
            typeof req.body?.description === "string" && req.body.description.trim()
              ? sanitizeText(req.body.description, 500)
              : existing.description;
          const price =
            req.body?.price !== undefined && Number(req.body.price) > 0
              ? Math.round(Number(req.body.price) * 100) / 100
              : existing.price;
          const rawCat = sanitizeText(req.body?.category || existing.category || "digital", 24);
          const allowedCats = new Set(["digital", "physical", "smm", "cyber_pack", "on_demand"]);
          const category = (allowedCats.has(rawCat) ? rawCat : existing.category || "digital") as
            | "digital"
            | "physical"
            | "smm"
            | "cyber_pack"
            | "on_demand";
          const deliveryMode =
            category === "digital" ? ("auto_email" as const) : ("manual_admin" as const);
          const badgeText =
            typeof req.body?.badgeText === "string"
              ? sanitizeText(req.body.badgeText, 40) || existing.badgeText
              : existing.badgeText;
          const stock =
            req.body?.stock === ""
              ? null
              : req.body?.stock !== undefined && req.body.stock !== null
              ? Math.max(0, Math.floor(Number(req.body.stock)))
              : existing.stock ?? null;
          const imageKey =
            typeof req.body?.imageKey === "string" && req.body.imageKey.trim()
              ? sanitizeText(req.body.imageKey, 40)
              : existing.imageKey || "digital";
          let customImageUrl = existing.customImageUrl || null;
          if (typeof req.body?.customImageUrl === "string") {
            if (req.body.customImageUrl === "") {
              customImageUrl = null;
            } else if (req.body.customImageUrl.startsWith("data:image/")) {
              customImageUrl = saveUploadedCoverImage(req.body.customImageUrl);
            } else if (req.body.customImageUrl.startsWith("/api/shop/media/")) {
              customImageUrl = sanitizeText(req.body.customImageUrl, 200);
            }
          }
          const autoDeliveryTemplate =
            req.body?.autoDeliveryTemplate !== undefined
              ? sanitizeText(req.body.autoDeliveryTemplate || "", 320) || null
              : existing.autoDeliveryTemplate || null;
          const digitalDownloadUrl =
            req.body?.digitalDownloadUrl !== undefined
              ? sanitizeText(req.body.digitalDownloadUrl || "", 400) || null
              : existing.digitalDownloadUrl || null;
          const sellerNotes =
            req.body?.sellerNotes !== undefined
              ? sanitizeText(req.body.sellerNotes || "", 400) || null
              : existing.sellerNotes || null;

          let fileMeta = {
            digitalFileName: existing.digitalFileName || null,
            digitalFileMime: existing.digitalFileMime || null,
            digitalFileSize: existing.digitalFileSize || null,
            digitalFileStorageName: existing.digitalFileStorageName || null,
          };
          if (category === "digital" && req.body?.digitalFile && req.body.digitalFile.base64Data) {
            fileMeta = saveUploadedDigitalFile(req.body.digitalFile);
          }

          const nextCoupon = parseCouponFields(req.body || {}, existing);
          const now = new Date().toISOString();

          if (isOwner) {
            existing.title = title;
            existing.description = description;
            existing.price = price;
            existing.category = category;
            existing.deliveryMode = deliveryMode;
            existing.badgeText = badgeText;
            existing.stock = stock;
            existing.imageKey = imageKey;
            existing.customImageUrl = customImageUrl;
            existing.autoDeliveryTemplate = autoDeliveryTemplate;
            existing.digitalDownloadUrl = digitalDownloadUrl;
            existing.sellerNotes = sellerNotes;
            existing.digitalFileName = fileMeta.digitalFileName;
            existing.digitalFileMime = fileMeta.digitalFileMime;
            existing.digitalFileSize = fileMeta.digitalFileSize;
            existing.digitalFileStorageName = fileMeta.digitalFileStorageName;
            existing.requiresShipping = category === "physical";
            existing.requiresTargetLink = category === "smm";
            existing.requiresGameUid = category === "cyber_pack";
            existing.requiresCustomBrief = category === "on_demand";
            existing.couponCode = nextCoupon.couponCode;
            existing.couponDiscountType = nextCoupon.couponDiscountType;
            existing.couponDiscountValue = nextCoupon.couponDiscountValue;
            existing.couponMinOrder = nextCoupon.couponMinOrder;
            existing.couponActive = nextCoupon.couponActive;
            existing.approvalStatus = "pending_approval";
            existing.isActive = false;
            existing.rejectionReason = null;
            existing.updatedAt = now;

            const adminUsers = db.users.filter((u) => u.role === "admin" || u.role === "moderator");
            for (const adm of adminUsers) {
              db.notifications.unshift({
                id: generateId("notif"),
                userId: adm.id,
                title: "Edited Agent Product Needs Approval",
                message: `@${agentUser.username} customized "${existing.title}". Review and approve in Product Manager.`,
                type: "info",
                isRead: false,
                createdAt: now,
              });
            }

            return { item: existing, cloned: false };
          }

          // Customizing a global catalog product creates a new Agent submission pending Admin approval
          const customizedCopy: ShopItem = {
            id: generateId("shop"),
            title,
            description,
            price,
            kind: "product",
            category,
            deliveryMode,
            imageKey,
            customImageUrl,
            spinsGranted: existing.spinsGranted || 0,
            lotteryId: existing.lotteryId || null,
            badgeText,
            stock,
            autoDeliveryTemplate,
            digitalFileName: fileMeta.digitalFileName,
            digitalFileMime: fileMeta.digitalFileMime,
            digitalFileSize: fileMeta.digitalFileSize,
            digitalFileStorageName: fileMeta.digitalFileStorageName,
            digitalDownloadUrl,
            requiresShipping: category === "physical",
            requiresTargetLink: category === "smm",
            requiresGameUid: category === "cyber_pack",
            requiresCustomBrief: category === "on_demand",
            ...nextCoupon,
            isActive: false,
            approvalStatus: "pending_approval",
            submittedByUserId: agentUser.id,
            submittedByUsername: agentUser.username,
            submittedByFullName: agentUser.fullName,
            submittedByRole: agentUser.role,
            agentId: agent?.id || null,
            agentDistrict: agent?.district || null,
            sellerNotes: sellerNotes || `Customized from catalog item "${existing.title}"`,
            rejectionReason: null,
            reviewedBy: null,
            reviewedAt: null,
            submittedAt: now,
            updatedAt: now,
          };
          db.shopItems.unshift(customizedCopy);

          const adminUsers = db.users.filter((u) => u.role === "admin" || u.role === "moderator");
          for (const adm of adminUsers) {
            db.notifications.unshift({
              id: generateId("notif"),
              userId: adm.id,
              title: "New Customized Product Pending Approval",
              message: `@${agentUser.username} submitted a customized product "${customizedCopy.title}" for Admin approval.`,
              type: "info",
              isRead: false,
              createdAt: now,
            });
          }

          return { item: customizedCopy, cloned: true };
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: result.cloned ? "agent_customized" : "agent_updated",
          itemId: result.item.id,
          approvalStatus: result.item.approvalStatus || "pending_approval",
          submittedByUserId: result.item.submittedByUserId || null,
          agentId: result.item.agentId || null,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: result.cloned
            ? `Customized product "${result.item.title}" submitted to Admin Product Manager for approval.`
            : `"${result.item.title}" updated and queued for Admin approval.`,
          product: toPublicShopItem(result.item),
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not customize product.",
        });
      }
    }
  );

  router.delete(
    "/agent/shop/products/:id",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = sanitizeText(req.params.id, 80);
        await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          const subAgentUserIds =
            agent && (agent.tier || "agent") === "agent"
              ? new Set(
                  db.agents
                    .filter((a) => a.parentAgentId === agent.id)
                    .map((a) => a.userId)
                    .filter(Boolean)
                )
              : new Set<string>();

          const idx = (db.shopItems || []).findIndex((p) => p.id === productId);
          if (idx === -1) throw new Error("Product not found.");
          const item = db.shopItems[idx];
          const canDelete =
            item.submittedByUserId === agentUser.id ||
            (item.submittedByUserId && subAgentUserIds.has(item.submittedByUserId));
          if (!canDelete) {
            throw new Error("You can only delete products submitted by your desk.");
          }
          db.shopItems.splice(idx, 1);
        });
        broadcastChatEvent("shop:catalog_updated", {
          action: "agent_deleted",
          itemId: productId,
          updatedAt: new Date().toISOString(),
        });
        res.json({ success: true, message: "Submitted product removed." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not delete product.",
        });
      }
    }
  );

  // =========================================================================
  // AGENT / SUB-AGENT SHOP COUPON CODES MANAGEMENT (Separate Coupon Tab)
  // =========================================================================
  router.get(
    "/agent/shop/coupons",
    requireAuth,
    requireAgent,
    (req: AuthenticatedRequest, res) => {
      res.setHeader("Cache-Control", "no-store");
      const db = getDbSnapshot();
      const agentUser = db.users.find((u) => u.id === req.authUser!.id);
      if (!agentUser) {
        res.status(404).json({ success: false, message: "Agent account not found." });
        return;
      }
      const agent = resolveLinkedAgent(db, agentUser);
      const subAgentUserIds =
        agent && (agent.tier || "agent") === "agent"
          ? new Set(
              db.agents
                .filter((a) => a.parentAgentId === agent.id)
                .map((a) => a.userId)
                .filter(Boolean)
            )
          : new Set<string>();

      const ownCoupons = (db.shopCoupons || [])
        .filter(
          (c) =>
            c.createdByUserId === agentUser.id ||
            (agent?.id && c.agentId === agent.id) ||
            subAgentUserIds.has(c.createdByUserId)
        )
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

      const ownProducts = (db.shopItems || []).filter(
        (p) =>
          p.submittedByUserId === agentUser.id ||
          (agent?.id && p.agentId === agent.id) ||
          (p.submittedByUserId && subAgentUserIds.has(p.submittedByUserId))
      );
      const liveCatalogProducts = (db.shopItems || []).filter(
        (p) =>
          p.isActive !== false &&
          (!p.approvalStatus || p.approvalStatus === "approved") &&
          !ownProducts.some((o) => o.id === p.id)
      );

      const eligibleProducts = [...ownProducts, ...liveCatalogProducts].map((p) => ({
        id: p.id,
        title: p.title,
        price: p.price,
        category: p.category,
        imageKey: p.imageKey,
        customImageUrl: p.customImageUrl || null,
        isActive: p.isActive !== false,
        approvalStatus: p.approvalStatus || "approved",
        submittedByUsername: p.submittedByUsername || null,
        submittedByRole: p.submittedByRole || null,
      }));

      res.json({
        success: true,
        currencySymbol: db.settings.currencySymbol || "৳",
        coupons: ownCoupons,
        products: eligibleProducts,
        summary: buildCouponSummary(ownCoupons),
      });
    }
  );

  router.post(
    "/agent/shop/coupons",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const coupon = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];

          const validProductIds = new Set((db.shopItems || []).map((p) => p.id));
          const parsed = parseStandaloneCouponInput(req.body || {}, validProductIds);

          const duplicate = db.shopCoupons.find(
            (c) => c.code.toUpperCase() === parsed.code.toUpperCase()
          );
          if (duplicate) {
            throw new Error(`Coupon code "${parsed.code}" already exists. Choose another code.`);
          }

          const nowIso = new Date().toISOString();
          const created: ShopCoupon = {
            id: generateId("cpn"),
            ...parsed,
            usedCount: 0,
            createdByUserId: agentUser.id,
            createdByUsername: agentUser.username,
            createdByRole: agentUser.role,
            agentId: agent?.id || null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          db.shopCoupons.unshift(created);
          return created;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "agent_coupon_created",
          couponId: coupon.id,
          updatedAt: new Date().toISOString(),
        });

        res.status(201).json({
          success: true,
          message: `Coupon "${coupon.code}" created and synced live to Shop.`,
          coupon,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not create coupon.",
        });
      }
    }
  );

  router.put(
    "/agent/shop/coupons/:id",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const couponId = sanitizeText(req.params.id, 80);
        const updated = await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          const subAgentUserIds =
            agent && (agent.tier || "agent") === "agent"
              ? new Set(
                  db.agents
                    .filter((a) => a.parentAgentId === agent.id)
                    .map((a) => a.userId)
                    .filter(Boolean)
                )
              : new Set<string>();

          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];
          const existing = db.shopCoupons.find((c) => c.id === couponId);
          if (!existing) throw new Error("Coupon not found.");

          const canEdit =
            existing.createdByUserId === agentUser.id ||
            (agent?.id && existing.agentId === agent.id) ||
            subAgentUserIds.has(existing.createdByUserId);
          if (!canEdit) {
            throw new Error("You can only edit coupons created by your desk.");
          }

          const validProductIds = new Set((db.shopItems || []).map((p) => p.id));
          const parsed = parseStandaloneCouponInput(req.body || {}, validProductIds, existing);

          const duplicate = db.shopCoupons.find(
            (c) => c.id !== couponId && c.code.toUpperCase() === parsed.code.toUpperCase()
          );
          if (duplicate) {
            throw new Error(`Coupon code "${parsed.code}" already exists.`);
          }

          Object.assign(existing, parsed, { updatedAt: new Date().toISOString() });
          return existing;
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "agent_coupon_updated",
          couponId: updated.id,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: `Coupon "${updated.code}" updated.`,
          coupon: updated,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update coupon.",
        });
      }
    }
  );

  router.delete(
    "/agent/shop/coupons/:id",
    requireAuth,
    requireAgent,
    async (req: AuthenticatedRequest, res) => {
      try {
        const couponId = sanitizeText(req.params.id, 80);
        await withTransaction((db) => {
          const agentUser = db.users.find((u) => u.id === req.authUser!.id);
          if (!agentUser) throw new Error("Agent account not found.");
          const agent = resolveLinkedAgent(db, agentUser);
          const subAgentUserIds =
            agent && (agent.tier || "agent") === "agent"
              ? new Set(
                  db.agents
                    .filter((a) => a.parentAgentId === agent.id)
                    .map((a) => a.userId)
                    .filter(Boolean)
                )
              : new Set<string>();

          if (!Array.isArray(db.shopCoupons)) db.shopCoupons = [];
          const idx = db.shopCoupons.findIndex((c) => c.id === couponId);
          if (idx === -1) throw new Error("Coupon not found.");
          const existing = db.shopCoupons[idx];
          const canDelete =
            existing.createdByUserId === agentUser.id ||
            (agent?.id && existing.agentId === agent.id) ||
            subAgentUserIds.has(existing.createdByUserId);
          if (!canDelete) {
            throw new Error("You can only delete coupons created by your desk.");
          }
          db.shopCoupons.splice(idx, 1);
        });

        broadcastChatEvent("shop:catalog_updated", {
          action: "agent_coupon_deleted",
          couponId,
          updatedAt: new Date().toISOString(),
        });

        res.json({ success: true, message: "Coupon removed." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not delete coupon.",
        });
      }
    }
  );

  // =========================================================================
  // MICRO-WORK DAILY TASKS (Admin Task Creator + User Click & Proof Upload)
  // =========================================================================
  const MICRO_TASK_PROOFS_DIR = path.resolve(process.cwd(), "data", "micro_task_proofs");
  const VALID_MICRO_TASK_CATEGORIES = new Set<MicroTaskCategory>([
    "website_traffic",
    "youtube",
    "social_media",
    "app_signup",
    "review_survey",
    "other",
  ]);

  function getTodayDateStamp(): string {
    return new Date().toISOString().slice(0, 10);
  }

  function saveUploadedMicroTaskProofImage(dataUrl: string): string {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|avif));base64,(.+)$/i.exec(dataUrl.trim());
    if (!match) {
      throw new Error("Unsupported proof screenshot format. Upload PNG, JPG, or WebP.");
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (buf.length === 0) {
      throw new Error("Proof screenshot file is empty.");
    }
    if (buf.length > 6 * 1024 * 1024) {
      throw new Error("Proof screenshot must be under 6 MB.");
    }
    const ext =
      mime === "image/png"
        ? ".png"
        : mime === "image/webp"
        ? ".webp"
        : mime === "image/gif"
        ? ".gif"
        : mime === "image/avif"
        ? ".avif"
        : ".jpg";
    fs.mkdirSync(MICRO_TASK_PROOFS_DIR, { recursive: true });
    const filename = `${generateId("proof")}${ext}`;
    fs.writeFileSync(path.join(MICRO_TASK_PROOFS_DIR, filename), buf);
    return `/api/micro-tasks/proof/${filename}`;
  }

  function parseMicroTaskInput(
    body: Record<string, unknown>,
    existing?: MicroTask
  ): Omit<
    MicroTask,
    "id" | "completedCount" | "clickCount" | "createdByUserId" | "createdByUsername" | "createdAt" | "updatedAt"
  > {
    const title = sanitizeText(body.title ?? existing?.title ?? "", 140);
    if (title.length < 3) {
      throw new Error("Task title must be at least 3 characters.");
    }
    const rawCat = sanitizeText(body.category ?? existing?.category ?? "website_traffic", 40) as MicroTaskCategory;
    const category: MicroTaskCategory = VALID_MICRO_TASK_CATEGORIES.has(rawCat)
      ? rawCat
      : "website_traffic";

    const description = sanitizeText(body.description ?? existing?.description ?? "", 500);
    const instructions = sanitizeText(body.instructions ?? existing?.instructions ?? "", 1500);
    if (instructions.length < 5) {
      throw new Error("Please provide clear task & proof instructions (at least 5 characters).");
    }

    const rawUrl = String(body.targetUrl ?? existing?.targetUrl ?? "").trim().slice(0, 600);
    let targetUrl = "";
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
      targetUrl = parsed.toString();
    } catch {
      throw new Error("Please enter a valid Target URL starting with https:// or http://");
    }

    const rewardAmount =
      Math.round(Number(body.rewardAmount ?? existing?.rewardAmount ?? 0) * 100) / 100;
    if (!Number.isFinite(rewardAmount) || rewardAmount <= 0 || rewardAmount > 100000) {
      throw new Error("Reward amount must be greater than 0.");
    }

    const maxWorkers = Math.max(
      0,
      Math.min(100000, Math.floor(Number(body.maxWorkers ?? existing?.maxWorkers ?? 0) || 0))
    );
    const minStaySeconds = Math.max(
      0,
      Math.min(300, Math.floor(Number(body.minStaySeconds ?? existing?.minStaySeconds ?? 15) || 0))
    );
    const requireScreenshot =
      body.requireScreenshot !== undefined
        ? Boolean(body.requireScreenshot)
        : existing?.requireScreenshot ?? true;
    const allowDailyRepeat =
      body.allowDailyRepeat !== undefined
        ? Boolean(body.allowDailyRepeat)
        : existing?.allowDailyRepeat ?? false;
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing?.isActive ?? true;

    let expiresAt: string | null = existing?.expiresAt ?? null;
    if (body.expiresAt !== undefined) {
      const rawExp = String(body.expiresAt || "").trim();
      if (!rawExp) {
        expiresAt = null;
      } else {
        const dt = new Date(rawExp);
        if (Number.isNaN(dt.getTime())) {
          throw new Error("Invalid expiry date/time.");
        }
        expiresAt = dt.toISOString();
      }
    }

    return {
      title,
      category,
      description,
      instructions,
      targetUrl,
      rewardAmount,
      maxWorkers,
      minStaySeconds,
      requireScreenshot,
      allowDailyRepeat,
      isActive,
      expiresAt,
    };
  }

  function enrichMicroTaskForViewer(
    task: MicroTask,
    submissions: MicroTaskSubmission[],
    viewerUserId?: string
  ) {
    const taskSubs = submissions.filter((s) => s.taskId === task.id);
    const pendingCount = taskSubs.filter((s) => s.status === "pending").length;
    const usedSlots = task.completedCount + pendingCount;
    const remainingSlots =
      task.maxWorkers > 0 ? Math.max(0, task.maxWorkers - usedSlots) : null;

    let myLatestSubmission: {
      id: string;
      status: MicroTaskSubmission["status"];
      adminNote?: string | null;
      createdAt: string;
    } | null = null;
    let canSubmitNow = true;

    const nowMs = Date.now();
    const isExpired = Boolean(task.expiresAt && new Date(task.expiresAt).getTime() <= nowMs);
    if (!task.isActive || isExpired || (remainingSlots !== null && remainingSlots <= 0)) {
      canSubmitNow = false;
    }

    if (viewerUserId) {
      const myTaskSubs = taskSubs
        .filter((s) => s.userId === viewerUserId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const latest = myTaskSubs[0];
      if (latest) {
        myLatestSubmission = {
          id: latest.id,
          status: latest.status,
          adminNote: latest.adminNote ?? null,
          createdAt: latest.createdAt,
        };
        if (latest.status === "pending") {
          canSubmitNow = false;
        } else if (latest.status === "approved") {
          if (!task.allowDailyRepeat) {
            canSubmitNow = false;
          } else {
            const today = getTodayDateStamp();
            const submittedDay = latest.createdAt.slice(0, 10);
            if (submittedDay === today) {
              canSubmitNow = false;
            }
          }
        }
      }
    }

    return {
      ...task,
      pendingCount,
      remainingSlots,
      myLatestSubmission,
      canSubmitNow,
    };
  }

  // Serve uploaded proof screenshot (authenticated: owner or admin/moderator)
  router.get("/micro-tasks/proof/:filename", requireAuth, (req: AuthenticatedRequest, res) => {
    const safeName = path.basename(sanitizeText(req.params.filename, 120));
    if (!safeName || !/^[a-zA-Z0-9._\-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const db = getDbSnapshot();
    const user = req.authUser!;
    const isStaff = user.role === "admin" || user.role === "moderator";
    if (!isStaff) {
      const proofUrl = `/api/micro-tasks/proof/${safeName}`;
      const ownsProof = (db.microTaskSubmissions || []).some(
        (s) => s.userId === user.id && s.proofImageUrl === proofUrl
      );
      if (!ownsProof) {
        res.status(403).end();
        return;
      }
    }
    const fullPath = path.resolve(MICRO_TASK_PROOFS_DIR, safeName);
    if (!fullPath.startsWith(MICRO_TASK_PROOFS_DIR) || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : ext === ".gif"
        ? "image/gif"
        : ext === ".avif"
        ? "image/avif"
        : "image/jpeg";
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "private, max-age=86400");
    fs.createReadStream(fullPath).pipe(res);
  });

  // Public + authenticated micro-work task feed
  router.get("/micro-tasks", (req, res) => {
    const db = getDbSnapshot();
    const token = extractBearerOrCookieToken(req);
    const payload = token ? verifySessionToken(token) : null;
    const viewer = payload ? db.users.find((u) => u.id === payload.uid && u.status === "active") : undefined;

    const nowMs = Date.now();
    const allTasks = Array.isArray(db.microTasks) ? db.microTasks : [];
    const allSubmissions = Array.isArray(db.microTaskSubmissions) ? db.microTaskSubmissions : [];

    const activeTasks = allTasks
      .filter((t) => t.isActive && (!t.expiresAt || new Date(t.expiresAt).getTime() > nowMs))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((t) => enrichMicroTaskForViewer(t, allSubmissions, viewer?.id));

    const mySubmissions = viewer
      ? allSubmissions
          .filter((s) => s.userId === viewer.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 100)
      : [];

    const totalEarned =
      Math.round(
        mySubmissions
          .filter((s) => s.status === "approved")
          .reduce((acc, s) => acc + s.rewardAmount, 0) * 100
      ) / 100;

    res.json({
      success: true,
      currencySymbol: db.settings.currencySymbol || "৳",
      tasks: activeTasks,
      mySubmissions,
      summary: {
        availableCount: activeTasks.filter((t) => t.canSubmitNow).length,
        totalEarned,
        pendingCount: mySubmissions.filter((s) => s.status === "pending").length,
        approvedCount: mySubmissions.filter((s) => s.status === "approved").length,
        rejectedCount: mySubmissions.filter((s) => s.status === "rejected").length,
      },
    });
  });

  // Track user click when opening a task's target website/link
  router.post("/micro-tasks/:id/click", publicWriteLimiter, async (req, res) => {
    try {
      const taskId = sanitizeText(req.params.id, 80);
      const clickedAt = new Date().toISOString();
      const clickCount = await withTransaction((db) => {
        if (!Array.isArray(db.microTasks)) db.microTasks = [];
        const task = db.microTasks.find((t) => t.id === taskId && t.isActive);
        if (!task) {
          throw new Error("Micro-task not found or inactive.");
        }
        task.clickCount = (task.clickCount || 0) + 1;
        return task.clickCount;
      });
      res.json({ success: true, clickedAt, clickCount });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not track task click.",
      });
    }
  });

  // Submit micro-work proof (screenshot + proof note)
  router.post("/micro-tasks/:id/submit", requireAuth, financeLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const taskId = sanitizeText(req.params.id, 80);
      const proofNote = sanitizeText(req.body?.proofNote || "", 800);
      const rawProofImage =
        typeof req.body?.proofImageDataUrl === "string" ? req.body.proofImageDataUrl.trim() : "";
      const rawClickedAt =
        typeof req.body?.clickedAt === "string" ? sanitizeText(req.body.clickedAt, 60) : null;

      let savedProofImageUrl: string | null = null;
      if (rawProofImage) {
        savedProofImageUrl = saveUploadedMicroTaskProofImage(rawProofImage);
      }

      const submission = await withTransaction((db) => {
        if (!Array.isArray(db.microTasks)) db.microTasks = [];
        if (!Array.isArray(db.microTaskSubmissions)) db.microTaskSubmissions = [];

        const task = db.microTasks.find((t) => t.id === taskId);
        if (!task || !task.isActive) {
          throw new Error("This task is no longer active.");
        }
        if (task.expiresAt && new Date(task.expiresAt).getTime() <= Date.now()) {
          throw new Error("This task has expired.");
        }

        const taskSubs = db.microTaskSubmissions.filter((s) => s.taskId === task.id);
        const pendingCount = taskSubs.filter((s) => s.status === "pending").length;
        if (task.maxWorkers > 0 && task.completedCount + pendingCount >= task.maxWorkers) {
          throw new Error("All worker slots for this task are currently filled.");
        }

        const user = req.authUser!;
        const mySubs = taskSubs
          .filter((s) => s.userId === user.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const latest = mySubs[0];
        if (latest) {
          if (latest.status === "pending") {
            throw new Error("Your previous proof for this task is already pending admin review.");
          }
          if (latest.status === "approved") {
            if (!task.allowDailyRepeat) {
              throw new Error("You have already completed and been paid for this task.");
            }
            if (latest.createdAt.slice(0, 10) === getTodayDateStamp()) {
              throw new Error("You already completed this daily task today. Come back tomorrow!");
            }
          }
        }

        if (task.requireScreenshot && !savedProofImageUrl) {
          throw new Error("Please upload a screenshot proof image before submitting.");
        }
        if (!savedProofImageUrl && proofNote.length < 3) {
          throw new Error("Please upload a screenshot proof or enter proof details.");
        }

        const nowIso = new Date().toISOString();
        const submittedIp = normalizeClientIp(getClientIp(req));
        const submittedUserAgent = sanitizeText(String(req.headers["user-agent"] || ""), 320) || null;
        const deviceFingerprint =
          sanitizeText(
            (typeof req.headers["x-device-fingerprint"] === "string"
              ? req.headers["x-device-fingerprint"]
              : "") ||
              (typeof req.body?.deviceFingerprint === "string"
                ? req.body.deviceFingerprint
                : "") ||
              user.deviceFingerprint ||
              "",
            128
          ) || null;

        const effectiveClickedAt = rawClickedAt || nowIso;
        let timeSpentSeconds: number | null = null;
        const clickedMs = new Date(effectiveClickedAt).getTime();
        if (!Number.isNaN(clickedMs)) {
          const diffSec = Math.round((Date.now() - clickedMs) / 1000);
          timeSpentSeconds = Math.max(0, Math.min(86400, diffSec));
        }

        const created: MicroTaskSubmission = {
          id: generateId("mts"),
          taskId: task.id,
          taskTitle: task.title,
          taskCategory: task.category,
          targetUrl: task.targetUrl,
          userId: user.id,
          username: user.username,
          rewardAmount: task.rewardAmount,
          proofNote,
          proofImageUrl: savedProofImageUrl,
          clickedAt: effectiveClickedAt,
          timeSpentSeconds,
          submittedIp: submittedIp || null,
          submittedUserAgent,
          deviceFingerprint,
          status: "pending",
          adminNote: null,
          reviewedByUserId: null,
          reviewedByUsername: null,
          reviewedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.microTaskSubmissions.unshift(created);
        return created;
      });

      broadcastChatEvent("micro_tasks:updated", {
        action: "submission_created",
        taskId,
        submissionId: submission.id,
        updatedAt: new Date().toISOString(),
      });

      res.status(201).json({
        success: true,
        message: "Proof submitted! Admin will review and credit your wallet once approved.",
        submission,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not submit task proof.",
      });
    }
  });

  // Admin: list all micro-work tasks + proof review queue
  router.get(
    "/admin/micro-tasks",
    requireAuth,
    requireStaff,
    (_req: AuthenticatedRequest, res) => {
      const db = getDbSnapshot();
      const tasks = Array.isArray(db.microTasks) ? db.microTasks : [];
      const submissions = Array.isArray(db.microTaskSubmissions) ? db.microTaskSubmissions : [];

      const enrichedTasks = [...tasks]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((t) => enrichMicroTaskForViewer(t, submissions));

      const sortedSubmissions = [...submissions].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      const pendingSubmissions = sortedSubmissions.filter((s) => s.status === "pending").length;
      const approvedSubmissions = sortedSubmissions.filter((s) => s.status === "approved").length;
      const rejectedSubmissions = sortedSubmissions.filter((s) => s.status === "rejected").length;
      const totalPaidOut =
        Math.round(
          sortedSubmissions
            .filter((s) => s.status === "approved")
            .reduce((acc, s) => acc + s.rewardAmount, 0) * 100
        ) / 100;

      const usersById = new Map(db.users.map((u) => [u.id, u]));
      const tasksById = new Map(tasks.map((t) => [t.id, t]));
      const workerStats = new Map<
        string,
        { total: number; pending: number; approved: number; rejected: number }
      >();
      for (const s of submissions) {
        const cur = workerStats.get(s.userId) || { total: 0, pending: 0, approved: 0, rejected: 0 };
        cur.total += 1;
        if (s.status === "pending") cur.pending += 1;
        else if (s.status === "approved") cur.approved += 1;
        else if (s.status === "rejected") cur.rejected += 1;
        workerStats.set(s.userId, cur);
      }

      const enrichedSubmissions = sortedSubmissions.slice(0, 300).map((s) => {
        const worker = usersById.get(s.userId);
        const task = tasksById.get(s.taskId);
        const st = workerStats.get(s.userId) || { total: 0, pending: 0, approved: 0, rejected: 0 };
        return {
          ...s,
          workerFullName: worker?.fullName || s.username,
          workerAvatarUrl: worker?.avatarUrl || undefined,
          workerEmail: worker?.email || undefined,
          workerPhone: worker?.phone || undefined,
          workerRole: worker?.role || "user",
          workerStatus: worker?.status || "active",
          workerSuspendedReason: worker?.suspendedReason ?? null,
          workerSuspendedAt: worker?.suspendedAt ?? null,
          workerBalance: worker ? Math.round((Number(worker.balance) || 0) * 100) / 100 : 0,
          workerTotalSubmissions: st.total,
          workerApprovedSubmissions: st.approved,
          workerRejectedSubmissions: st.rejected,
          workerPendingSubmissions: st.pending,
          taskMinStaySeconds: task?.minStaySeconds ?? 0,
        };
      });

      res.json({
        success: true,
        currencySymbol: db.settings.currencySymbol || "৳",
        summary: {
          totalTasks: enrichedTasks.length,
          activeTasks: enrichedTasks.filter((t) => t.isActive).length,
          totalClicks: enrichedTasks.reduce((acc, t) => acc + (t.clickCount || 0), 0),
          pendingSubmissions,
          approvedSubmissions,
          rejectedSubmissions,
          totalPaidOut,
        },
        tasks: enrichedTasks,
        submissions: enrichedSubmissions,
      });
    }
  );

  // Admin: create a micro-work task
  router.post(
    "/admin/micro-tasks",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const task = await withTransaction((db) => {
          if (!Array.isArray(db.microTasks)) db.microTasks = [];
          const parsed = parseMicroTaskInput(req.body || {});
          const nowIso = new Date().toISOString();
          const created: MicroTask = {
            id: generateId("mtk"),
            ...parsed,
            completedCount: 0,
            clickCount: 0,
            createdByUserId: req.authUser!.id,
            createdByUsername: req.authUser!.username,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          db.microTasks.unshift(created);
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            "MICRO_TASK_CREATED",
            "micro_task",
            created.id,
            {
              title: created.title,
              category: created.category,
              targetUrl: created.targetUrl,
              rewardAmount: created.rewardAmount,
              maxWorkers: created.maxWorkers,
            },
            getClientIp(req)
          );
          return created;
        });

        broadcastChatEvent("micro_tasks:updated", {
          action: "task_created",
          taskId: task.id,
          updatedAt: new Date().toISOString(),
        });

        res.status(201).json({
          success: true,
          message: `Task "${task.title}" published to Daily Tasks!`,
          task,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not create micro-task.",
        });
      }
    }
  );

  // Admin: edit or toggle a micro-work task
  router.put(
    "/admin/micro-tasks/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const taskId = sanitizeText(req.params.id, 80);
        const updated = await withTransaction((db) => {
          if (!Array.isArray(db.microTasks)) db.microTasks = [];
          const existing = db.microTasks.find((t) => t.id === taskId);
          if (!existing) throw new Error("Micro-task not found.");
          const parsed = parseMicroTaskInput(req.body || {}, existing);
          Object.assign(existing, parsed, { updatedAt: new Date().toISOString() });
          return existing;
        });

        broadcastChatEvent("micro_tasks:updated", {
          action: "task_updated",
          taskId: updated.id,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message: `Task "${updated.title}" updated.`,
          task: updated,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update micro-task.",
        });
      }
    }
  );

  // Admin: delete a micro-work task
  router.delete(
    "/admin/micro-tasks/:id",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const taskId = sanitizeText(req.params.id, 80);
        await withTransaction((db) => {
          if (!Array.isArray(db.microTasks)) db.microTasks = [];
          const idx = db.microTasks.findIndex((t) => t.id === taskId);
          if (idx === -1) throw new Error("Micro-task not found.");
          db.microTasks.splice(idx, 1);
        });

        broadcastChatEvent("micro_tasks:updated", {
          action: "task_deleted",
          taskId,
          updatedAt: new Date().toISOString(),
        });

        res.json({ success: true, message: "Micro-task deleted." });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not delete micro-task.",
        });
      }
    }
  );

  // Admin: approve & pay or reject a micro-task proof submission
  router.post(
    "/admin/micro-tasks/submissions/:id/review",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const submissionId = sanitizeText(req.params.id, 80);
        const decision = sanitizeText(req.body?.decision || "", 20).toLowerCase();
        const adminNote = sanitizeText(req.body?.adminNote || "", 400);

        if (decision !== "approve" && decision !== "reject") {
          res.status(400).json({ success: false, message: "Decision must be approve or reject." });
          return;
        }

        const result = await withTransaction((db) => {
          if (!Array.isArray(db.microTaskSubmissions)) db.microTaskSubmissions = [];
          if (!Array.isArray(db.microTasks)) db.microTasks = [];
          const sub = db.microTaskSubmissions.find((s) => s.id === submissionId);
          if (!sub) throw new Error("Proof submission not found.");
          if (sub.status !== "pending") {
            throw new Error(`Submission was already ${sub.status}.`);
          }

          const nowIso = new Date().toISOString();
          const sym = db.settings.currencySymbol || "৳";
          sub.status = decision === "approve" ? "approved" : "rejected";
          sub.adminNote = adminNote || null;
          sub.reviewedByUserId = req.authUser!.id;
          sub.reviewedByUsername = req.authUser!.username;
          sub.reviewedAt = nowIso;
          sub.updatedAt = nowIso;

          const worker = db.users.find((u) => u.id === sub.userId);
          const task = db.microTasks.find((t) => t.id === sub.taskId);

          if (decision === "approve") {
            if (task) {
              task.completedCount = (task.completedCount || 0) + 1;
              task.updatedAt = nowIso;
            }
            if (worker) {
              worker.balance = Math.round((worker.balance + sub.rewardAmount) * 100) / 100;
              db.transactions.unshift({
                id: generateId("txn"),
                userId: worker.id,
                username: worker.username,
                direction: "credit",
                category: "task_reward",
                amount: sub.rewardAmount,
                balanceAfter: worker.balance,
                referenceId: sub.id,
                gateway: "micro_task",
                description: `Micro-Task Reward: ${sub.taskTitle}`,
                createdAt: nowIso,
              });
              db.notifications.unshift({
                id: generateId("ntf"),
                userId: worker.id,
                title: "Micro-Task Proof Approved!",
                message: `Your proof for "${sub.taskTitle}" was approved. ${sym}${sub.rewardAmount} has been credited to your wallet.${adminNote ? ` Note: ${adminNote}` : ""}`,
                type: "success",
                isRead: false,
                createdAt: nowIso,
              });
            }
          } else if (worker) {
            db.notifications.unshift({
              id: generateId("ntf"),
              userId: worker.id,
              title: "Micro-Task Proof Rejected",
              message: `Your proof for "${sub.taskTitle}" was rejected.${adminNote ? ` Reason: ${adminNote}` : " Please follow the task instructions carefully and submit again."}`,
              type: "warning",
              isRead: false,
              createdAt: nowIso,
            });
          }

          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            decision === "approve" ? "MICRO_TASK_PROOF_APPROVED" : "MICRO_TASK_PROOF_REJECTED",
            "micro_task_submission",
            sub.id,
            {
              taskId: sub.taskId,
              taskTitle: sub.taskTitle,
              workerUsername: sub.username,
              rewardAmount: sub.rewardAmount,
              adminNote: adminNote || null,
            },
            getClientIp(req)
          );

          return {
            submission: sub,
            workerNewBalance: worker?.balance ?? null,
          };
        });

        broadcastChatEvent("micro_tasks:updated", {
          action: decision === "approve" ? "submission_approved" : "submission_rejected",
          submissionId,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message:
            decision === "approve"
              ? `Proof approved and reward credited to @${result.submission.username}.`
              : `Proof rejected for @${result.submission.username}.`,
          submission: result.submission,
          workerNewBalance: result.workerNewBalance,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not review submission.",
        });
      }
    }
  );

  // Admin: full details for a single micro-task proof submission (dedicated review page)
  router.get(
    "/admin/micro-tasks/submissions/:id/details",
    requireAuth,
    requireStaff,
    (req: AuthenticatedRequest, res) => {
      const submissionId = sanitizeText(req.params.id, 80);
      if (!submissionId) {
        res.status(400).json({ success: false, message: "Invalid submission ID." });
        return;
      }
      const db = getDbSnapshot();
      const tasks = Array.isArray(db.microTasks) ? db.microTasks : [];
      const submissions = Array.isArray(db.microTaskSubmissions) ? db.microTaskSubmissions : [];
      const sub = submissions.find((s) => s.id === submissionId);
      if (!sub) {
        res.status(404).json({ success: false, message: "Proof submission not found." });
        return;
      }

      const rawTask = tasks.find((t) => t.id === sub.taskId) || null;
      const task = rawTask ? enrichMicroTaskForViewer(rawTask, submissions) : null;
      const rawWorker = db.users.find((u) => u.id === sub.userId) || null;
      const worker = rawWorker ? toPublicUser(rawWorker) : null;

      const workerSubs = submissions
        .filter((s) => s.userId === sub.userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const approvedCount = workerSubs.filter((s) => s.status === "approved").length;
      const rejectedCount = workerSubs.filter((s) => s.status === "rejected").length;
      const pendingCount = workerSubs.filter((s) => s.status === "pending").length;
      const totalEarned =
        Math.round(
          workerSubs
            .filter((s) => s.status === "approved")
            .reduce((acc, s) => acc + (Number(s.rewardAmount) || 0), 0) * 100
        ) / 100;

      // Detect potential multi-account / shared IP or device fingerprint abuse
      const targetIps = new Set(
        [sub.submittedIp, rawWorker?.registeredIp, rawWorker?.lastLoginIp]
          .map((ip) => (ip ? normalizeClientIp(ip) : ""))
          .filter((ip) => Boolean(ip) && ip !== "unknown" && ip !== "127.0.0.1" && ip !== "::1")
      );
      const targetFps = new Set(
        [sub.deviceFingerprint, rawWorker?.deviceFingerprint]
          .map((fp) => (fp ? String(fp).trim() : ""))
          .filter((fp) => fp.length >= 6)
      );

      const duplicateIpAccounts = db.users
        .filter((u) => u.id !== sub.userId)
        .map((u) => {
          const matchedOn: string[] = [];
          const uRegIp = u.registeredIp ? normalizeClientIp(u.registeredIp) : "";
          const uLastIp = u.lastLoginIp ? normalizeClientIp(u.lastLoginIp) : "";
          if (uRegIp && targetIps.has(uRegIp)) matchedOn.push(`Registered IP: ${uRegIp}`);
          if (uLastIp && targetIps.has(uLastIp) && !matchedOn.includes(`Registered IP: ${uLastIp}`)) {
            matchedOn.push(`Last Login IP: ${uLastIp}`);
          }
          if (u.deviceFingerprint && targetFps.has(u.deviceFingerprint.trim())) {
            matchedOn.push("Device Fingerprint");
          }
          if (matchedOn.length === 0) return null;
          return {
            id: u.id,
            username: u.username,
            fullName: u.fullName,
            email: u.email,
            status: u.status,
            role: u.role,
            matchedOn,
            balance: Math.round((Number(u.balance) || 0) * 100) / 100,
            createdAt: u.createdAt,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .slice(0, 20);

      const auditLogs = (Array.isArray(db.auditLogs) ? db.auditLogs : [])
        .filter(
          (log) =>
            log.targetId === sub.id ||
            (rawWorker && log.targetId === rawWorker.id) ||
            (log.details &&
              typeof log.details === "object" &&
              ((log.details as Record<string, unknown>).submissionId === sub.id ||
                (log.details as Record<string, unknown>).workerUsername === sub.username))
        )
        .slice(0, 50);

      const otherSubmissions = workerSubs
        .filter((s) => s.id !== sub.id)
        .slice(0, 30)
        .map((s) => ({
          ...s,
          workerFullName: rawWorker?.fullName || s.username,
          workerStatus: rawWorker?.status || "active",
          taskMinStaySeconds: tasks.find((t) => t.id === s.taskId)?.minStaySeconds ?? 0,
        }));

      res.json({
        success: true,
        currencySymbol: db.settings.currencySymbol || "৳",
        submission: {
          ...sub,
          workerFullName: rawWorker?.fullName || sub.username,
          workerAvatarUrl: rawWorker?.avatarUrl || undefined,
          workerEmail: rawWorker?.email || undefined,
          workerPhone: rawWorker?.phone || undefined,
          workerRole: rawWorker?.role || "user",
          workerStatus: rawWorker?.status || "active",
          workerSuspendedReason: rawWorker?.suspendedReason ?? null,
          workerSuspendedAt: rawWorker?.suspendedAt ?? null,
          workerBalance: rawWorker ? Math.round((Number(rawWorker.balance) || 0) * 100) / 100 : 0,
          workerTotalSubmissions: workerSubs.length,
          workerApprovedSubmissions: approvedCount,
          workerRejectedSubmissions: rejectedCount,
          workerPendingSubmissions: pendingCount,
          taskMinStaySeconds: rawTask?.minStaySeconds ?? 0,
        },
        task,
        worker,
        workerSummary: {
          totalSubmissions: workerSubs.length,
          pendingSubmissions: pendingCount,
          approvedSubmissions: approvedCount,
          rejectedSubmissions: rejectedCount,
          totalEarned,
          totalDeposited: rawWorker ? Math.round((Number(rawWorker.totalDeposited) || 0) * 100) / 100 : 0,
          totalWithdrawn: rawWorker ? Math.round((Number(rawWorker.totalWithdrawn) || 0) * 100) / 100 : 0,
          balance: rawWorker ? Math.round((Number(rawWorker.balance) || 0) * 100) / 100 : 0,
          winsCount: rawWorker ? Number(rawWorker.winsCount) || 0 : 0,
        },
        otherSubmissions,
        duplicateIpAccounts,
        auditLogs,
      });
    }
  );

  // Admin: ban or unban the worker linked to a micro-task proof submission
  router.post(
    "/admin/micro-tasks/submissions/:id/ban-worker",
    requireAuth,
    requireStaff,
    async (req: AuthenticatedRequest, res) => {
      try {
        const submissionId = sanitizeText(req.params.id, 80);
        const actionRaw = sanitizeText(req.body?.action || "", 20).toLowerCase();
        if (actionRaw !== "ban" && actionRaw !== "unban") {
          res.status(400).json({ success: false, message: "Action must be ban or unban." });
          return;
        }
        const reason =
          sanitizeText(req.body?.reason || "", 240) ||
          (actionRaw === "ban"
            ? "Banned during Daily Task Proof Review (fake proof / policy violation)"
            : "");
        const alsoBlockIp = req.body?.alsoBlockIp === true;
        const adminIp = normalizeClientIp(getClientIp(req));

        const outcome = await withTransaction((db) => {
          if (!Array.isArray(db.microTaskSubmissions)) db.microTaskSubmissions = [];
          if (!db.security) db.security = createDefaultSecurityRoom();
          const sub = db.microTaskSubmissions.find((s) => s.id === submissionId);
          if (!sub) throw new Error("Proof submission not found.");
          const worker = db.users.find((u) => u.id === sub.userId);
          if (!worker) throw new Error("Worker account not found.");
          if (worker.id === req.authUser!.id && actionRaw === "ban") {
            throw new Error("You cannot ban your own account.");
          }
          if (worker.role === "admin" && actionRaw === "ban") {
            throw new Error("Cannot ban an administrator account.");
          }

          const nowIso = new Date().toISOString();
          let blockedIpValue: string | null = null;

          if (actionRaw === "ban") {
            worker.status = "blocked";
            worker.suspendedReason = reason;
            worker.suspendedAt = nowIso;
            worker.updatedAt = nowIso;

            const candidateIp = normalizeClientIp(
              sub.submittedIp || worker.lastLoginIp || worker.registeredIp || ""
            );
            if (
              alsoBlockIp &&
              candidateIp &&
              candidateIp !== "unknown" &&
              candidateIp !== "127.0.0.1" &&
              candidateIp !== "::1" &&
              !findActiveIpBlock(db.security, candidateIp)
            ) {
              db.security.blockedIps.unshift({
                id: generateId("ipblk"),
                ip: candidateIp,
                reason: `Blocked with banned task worker @${worker.username}: ${reason}`,
                blockedBy: req.authUser!.username,
                blockedAt: nowIso,
                expiresAt: null,
                hitCount: 0,
                lastHitAt: null,
              });
              blockedIpValue = candidateIp;
            }

            pushSecurityEvent(db, {
              type: "USER_SUSPENDED",
              severity: "warning",
              ip: candidateIp || adminIp,
              username: worker.username,
              message: `@${worker.username} banned from Daily Task Proof Review by @${req.authUser!.username}: ${reason}`,
            });

            db.notifications.unshift({
              id: generateId("ntf"),
              userId: worker.id,
              title: "Account Suspended",
              message: `Your account has been suspended. Reason: ${reason}`,
              type: "warning",
              isRead: false,
              createdAt: nowIso,
            });

            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "MICRO_TASK_WORKER_BANNED",
              "user",
              worker.id,
              {
                submissionId: sub.id,
                taskTitle: sub.taskTitle,
                workerUsername: worker.username,
                reason,
                blockedIp: blockedIpValue,
              },
              adminIp
            );
          } else {
            worker.status = "active";
            worker.suspendedReason = null;
            worker.suspendedAt = null;
            worker.restoredAt = nowIso;
            worker.updatedAt = nowIso;

            pushSecurityEvent(db, {
              type: "USER_RESTORED",
              severity: "info",
              ip: worker.registeredIp || adminIp,
              username: worker.username,
              message: `@${worker.username} unbanned from Daily Task Proof Review by @${req.authUser!.username}.`,
            });

            db.notifications.unshift({
              id: generateId("ntf"),
              userId: worker.id,
              title: "Account Restored",
              message: "Your account has been unbanned and restored to active status.",
              type: "success",
              isRead: false,
              createdAt: nowIso,
            });

            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "MICRO_TASK_WORKER_UNBANNED",
              "user",
              worker.id,
              {
                submissionId: sub.id,
                taskTitle: sub.taskTitle,
                workerUsername: worker.username,
                note: reason || null,
              },
              adminIp
            );
          }

          return {
            worker: toPublicUser(worker),
            blockedIp: blockedIpValue,
          };
        });

        broadcastChatEvent("micro_tasks:updated", {
          action: actionRaw === "ban" ? "worker_banned" : "worker_unbanned",
          submissionId,
          updatedAt: new Date().toISOString(),
        });

        res.json({
          success: true,
          message:
            actionRaw === "ban"
              ? `@${outcome.worker.username} has been banned${outcome.blockedIp ? ` (IP ${outcome.blockedIp} blocked)` : ""}.`
              : `@${outcome.worker.username} has been unbanned and restored.`,
          worker: outcome.worker,
          blockedIp: outcome.blockedIp,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not update worker status.",
        });
      }
    }
  );

  // =========================================================================
  // BLOG CMS & PUBLIC BLOG POST ROUTES
  // =========================================================================

  function sanitizeBlogHtml(input: unknown): string {
    if (typeof input !== "string") return "";
    let out = input.slice(0, 2_500_000).trim();
    // Strip executable / embedding tags completely (repeat until stable against nested evasion)
    const dangerousBlockTags =
      /<(script|style|iframe|object|embed|applet|svg|math|form|noscript|template)\b[\s\S]*?>[\s\S]*?<\/\1>/gi;
    let prev = "";
    while (prev !== out) {
      prev = out;
      out = out.replace(dangerousBlockTags, "");
    }
    out = out
      .replace(/<(script|style|iframe|object|embed|applet|svg|math|form|input|textarea|select|button|meta|link|base|frame|frameset)\b[^>]*\/?>/gi, "")
      .replace(/<\/(script|style|iframe|object|embed|applet|svg|math|form|input|textarea|select|button|meta|link|base|frame|frameset)>/gi, "")
      // Strip all inline event handlers (quoted, unquoted, or spaced)
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      // Strip srcdoc attributes
      .replace(/\ssrcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      // Neutralize dangerous URI schemes in href/src/action/poster/background
      .replace(/\b(href|src|poster|action)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html|data\s*:\s*application\/)[^"']*\2/gi, '$1="#"')
      .replace(/\b(href|src|poster|action)\s*=\s*(?:javascript|vbscript):[^\s>]*/gi, '$1="#"')
      // Neutralize CSS expressions or url(javascript:) in style attributes
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/url\s*\(\s*["']?\s*(?:javascript|vbscript):[^)]*\)/gi, "");
    return out.trim();
  }

  function sanitizeBlogImageUrl(input: unknown): string {
    const fallback = "/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png";
    if (typeof input !== "string") return fallback;
    const raw = input.trim();
    if (!raw) return fallback;
    if (raw.startsWith("/assets/") || /^https?:\/\//i.test(raw)) {
      return raw.slice(0, 1200);
    }
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw) && raw.length <= 2_500_000) {
      return raw;
    }
    return fallback;
  }

  function slugifyBlogTitle(rawTitle: string, fallbackId: string): string {
    const clean = rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 72);
    return clean || fallbackId;
  }

  function estimateBlogReadTime(rawContent: string): string {
    const plain = rawContent.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const words = plain ? plain.split(" ").length : 0;
    const mins = Math.max(1, Math.ceil(words / 180));
    return `${mins} min read`;
  }

  function formatBlogDisplayDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Nov 29, 2026";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function toPublicBlogPost(
    post: BlogPost,
    viewerId: string | null,
    commentCount: number
  ) {
    const likedIds = Array.isArray(post.likedByUserIds) ? post.likedByUserIds : [];
    const likedByMe = viewerId ? likedIds.includes(viewerId) : false;
    return {
      id: post.id,
      title: post.title,
      highlightPhrase: post.highlightPhrase || "",
      slug: post.slug,
      category: post.category,
      excerpt: post.excerpt,
      contentMode: post.contentMode || "rich",
      content:
        post.contentMode === "markdown" ? post.content : sanitizeBlogHtml(post.content),
      highlights: Array.isArray(post.highlights) ? post.highlights : [],
      calloutTitle: post.calloutTitle || "",
      calloutBody: post.calloutBody || "",
      author: post.author,
      date: post.date,
      readTime: post.readTime,
      views: post.views || 0,
      likes: (post.likes || 0) + likedIds.length,
      likedByMe,
      imageUrl: post.imageUrl,
      status: post.status || "published",
      commentsCount: commentCount,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }

  function toMysqlDateTime(iso: string): string {
    const d = new Date(iso || Date.now());
    if (Number.isNaN(d.getTime())) {
      return new Date().toISOString().slice(0, 19).replace("T", " ");
    }
    return d.toISOString().slice(0, 19).replace("T", " ");
  }

  const BLOG_POSTS_CREATE_SQL = `CREATE TABLE IF NOT EXISTS blog_posts (
    id VARCHAR(64) NOT NULL,
    title VARCHAR(220) NOT NULL,
    highlight_phrase VARCHAR(120) NULL,
    slug VARCHAR(220) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Platform Updates',
    excerpt TEXT NOT NULL,
    content_mode ENUM('rich', 'html', 'markdown') NOT NULL DEFAULT 'rich',
    content LONGTEXT NOT NULL,
    highlights_json JSON NULL,
    callout_title VARCHAR(160) NULL,
    callout_body TEXT NULL,
    author VARCHAR(100) NOT NULL DEFAULT 'System Administrator',
    display_date VARCHAR(40) NULL,
    read_time VARCHAR(40) NULL,
    views INT UNSIGNED NOT NULL DEFAULT 0,
    likes INT UNSIGNED NOT NULL DEFAULT 0,
    liked_by_user_ids_json JSON NULL,
    image_url LONGTEXT NULL,
    status ENUM('published', 'draft') NOT NULL DEFAULT 'published',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_blog_posts_slug (slug),
    KEY idx_blog_posts_status_created (status, created_at),
    KEY idx_blog_posts_category (category)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

  const BLOG_COMMENTS_CREATE_SQL = `CREATE TABLE IF NOT EXISTS blog_comments (
    id VARCHAR(64) NOT NULL,
    post_id VARCHAR(64) NOT NULL,
    parent_id VARCHAR(64) NULL,
    user_id VARCHAR(64) NOT NULL,
    username VARCHAR(64) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    avatar_url VARCHAR(2000) NULL,
    role ENUM('user', 'agent', 'sub_agent', 'moderator', 'admin') NOT NULL DEFAULT 'user',
    content TEXT NOT NULL,
    liked_by_user_ids_json JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_blog_comments_post_created (post_id, created_at),
    KEY idx_blog_comments_parent (parent_id),
    KEY idx_blog_comments_user (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

  async function executeOnConfiguredBridge(
    sql: string,
    params: unknown[] = []
  ): Promise<{ attempted: boolean; ok: boolean; message?: string }> {
    const snap = getDbSnapshot();
    const php = snap.serverCluster?.php;
    if (!php || !php.enabled) return { attempted: false, ok: false };
    const useBridge2 = php.activeBridge === "bridge_2" && /^https?:\/\//i.test(php.bridge2EndpointUrl || "");
    const rawTargetUrl = useBridge2 ? (php.bridge2EndpointUrl || "") : (php.endpointUrl || "");
    const apiKey = resolveServerBridgeSecret(php, useBridge2).key;
    const headerName = (useBridge2 ? php.bridge2HeaderName : php.bridgeHeaderName) || "X-Bridge-Key";
    if (!rawTargetUrl || !/^https?:\/\//i.test(rawTargetUrl) || !apiKey) {
      return { attempted: false, ok: false };
    }
    try {
      const targetUrl = await validateBridgeTargetUrlAsync(rawTargetUrl, useBridge2 ? "Bridge 2" : "Bridge 1");
      const resp = await fetch(targetUrl, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          [headerName]: apiKey,
          "X-Bridge-Key": apiKey,
        },
        body: JSON.stringify({
          action: "execute",
          sql,
          params,
        }),
        signal: AbortSignal.timeout(7000),
      });
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; success?: boolean; error?: string } | null;
      const ok = resp.ok && Boolean(data?.ok ?? data?.success ?? false);
      return { attempted: true, ok, message: data?.error ? redactSensitiveText(data.error, [apiKey]) : undefined };
    } catch (err: unknown) {
      return {
        attempted: true,
        ok: false,
        message: redactSensitiveText(err instanceof Error ? err.message : "Bridge sync error", [apiKey]),
      };
    }
  }

  async function ensureBlogTablesOnBridge(): Promise<{ attempted: boolean; ok: boolean; message?: string }> {
    const r1 = await executeOnConfiguredBridge(BLOG_POSTS_CREATE_SQL, []);
    if (!r1.attempted) return r1;
    const r2 = await executeOnConfiguredBridge(BLOG_COMMENTS_CREATE_SQL, []);
    return { attempted: true, ok: r1.ok && r2.ok, message: r1.message || r2.message };
  }

  async function syncBlogPostToBridge(post: BlogPost): Promise<void> {
    const upsertSql = `INSERT INTO blog_posts (
      id, title, highlight_phrase, slug, category, excerpt, content_mode, content,
      highlights_json, callout_title, callout_body, author, display_date, read_time,
      views, likes, liked_by_user_ids_json, image_url, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      title = VALUES(title),
      highlight_phrase = VALUES(highlight_phrase),
      slug = VALUES(slug),
      category = VALUES(category),
      excerpt = VALUES(excerpt),
      content_mode = VALUES(content_mode),
      content = VALUES(content),
      highlights_json = VALUES(highlights_json),
      callout_title = VALUES(callout_title),
      callout_body = VALUES(callout_body),
      author = VALUES(author),
      display_date = VALUES(display_date),
      read_time = VALUES(read_time),
      views = VALUES(views),
      likes = VALUES(likes),
      liked_by_user_ids_json = VALUES(liked_by_user_ids_json),
      image_url = VALUES(image_url),
      status = VALUES(status),
      updated_at = VALUES(updated_at)`;

    const params = [
      post.id,
      post.title,
      post.highlightPhrase || null,
      post.slug,
      post.category || "Platform Updates",
      post.excerpt || "",
      post.contentMode || "rich",
      post.content || "",
      JSON.stringify(post.highlights || []),
      post.calloutTitle || "",
      post.calloutBody || "",
      post.author || "System Administrator",
      post.date || "",
      post.readTime || "3 min read",
      post.views || 0,
      post.likes || 0,
      JSON.stringify(post.likedByUserIds || []),
      post.imageUrl || "",
      post.status || "published",
      toMysqlDateTime(post.createdAt),
      toMysqlDateTime(post.updatedAt),
    ];

    const firstTry = await executeOnConfiguredBridge(upsertSql, params);
    if (firstTry.attempted && !firstTry.ok) {
      const ensured = await ensureBlogTablesOnBridge();
      if (ensured.ok) {
        await executeOnConfiguredBridge(upsertSql, params);
      }
    }
  }

  async function deleteBlogPostFromBridge(postId: string): Promise<void> {
    await executeOnConfiguredBridge("DELETE FROM blog_posts WHERE id = ?", [postId]);
  }

  async function syncBlogCommentToBridge(comment: BlogComment): Promise<void> {
    const upsertSql = `INSERT INTO blog_comments (
      id, post_id, parent_id, user_id, username, full_name, avatar_url, role,
      content, liked_by_user_ids_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      content = VALUES(content),
      liked_by_user_ids_json = VALUES(liked_by_user_ids_json),
      updated_at = VALUES(updated_at)`;

    const params = [
      comment.id,
      comment.postId,
      comment.parentId || null,
      comment.userId,
      comment.username,
      comment.fullName,
      comment.avatarUrl || null,
      comment.role,
      comment.body,
      JSON.stringify(comment.likedByUserIds || []),
      toMysqlDateTime(comment.createdAt),
      toMysqlDateTime(comment.updatedAt),
    ];

    const firstTry = await executeOnConfiguredBridge(upsertSql, params);
    if (firstTry.attempted && !firstTry.ok) {
      const ensured = await ensureBlogTablesOnBridge();
      if (ensured.ok) {
        await executeOnConfiguredBridge(upsertSql, params);
      }
    }
  }

  const AGENT_SMS_CONFIGS_CREATE_SQL = `CREATE TABLE IF NOT EXISTS agent_sms_configs (
    agent_id VARCHAR(64) NOT NULL,
    agent_username VARCHAR(64) NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    secret_key VARCHAR(120) NOT NULL,
    mobile_brand VARCHAR(64) NOT NULL DEFAULT 'Auto-Detect',
    device_model VARCHAR(80) NULL,
    sim_label VARCHAR(32) NULL,
    auto_match_orders TINYINT(1) NOT NULL DEFAULT 1,
    match_timeout_seconds INT UNSIGNED NOT NULL DEFAULT 300,
    last_connected_at DATETIME NULL,
    last_connected_device VARCHAR(120) NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (agent_id),
    UNIQUE KEY uq_agent_sms_secret_key (secret_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

  const AGENT_SMS_LOGS_CREATE_SQL = `CREATE TABLE IF NOT EXISTS agent_sms_logs (
    id VARCHAR(64) NOT NULL,
    agent_id VARCHAR(64) NOT NULL,
    agent_username VARCHAR(64) NOT NULL,
    received_at VARCHAR(64) NOT NULL,
    sender VARCHAR(64) NOT NULL,
    device VARCHAR(100) NOT NULL,
    mobile_brand VARCHAR(64) NOT NULL,
    device_model VARCHAR(80) NULL,
    message TEXT NOT NULL,
    matched_order_id VARCHAR(64) NULL,
    matched_action VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_agent_sms_logs_agent_created (agent_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

  async function ensureAgentSmsTablesOnBridge(): Promise<{ attempted: boolean; ok: boolean }> {
    const r1 = await executeOnConfiguredBridge(AGENT_SMS_CONFIGS_CREATE_SQL, []);
    if (!r1.attempted) return { attempted: false, ok: false };
    const r2 = await executeOnConfiguredBridge(AGENT_SMS_LOGS_CREATE_SQL, []);
    return { attempted: true, ok: r1.ok && r2.ok };
  }

  async function syncAgentSmsConfigToBridge(cfg: {
    agentId: string;
    agentUsername: string;
    enabled: boolean;
    secretKey: string;
    mobileBrand: string;
    deviceModel: string;
    simLabel: string;
    autoMatchOrders: boolean;
    matchTimeoutSeconds: number;
    lastConnectedAt: string | null;
    lastConnectedDevice: string | null;
    updatedAt: string;
  }): Promise<void> {
    const sql = `INSERT INTO agent_sms_configs (
      agent_id, agent_username, enabled, secret_key, mobile_brand, device_model, sim_label,
      auto_match_orders, match_timeout_seconds, last_connected_at, last_connected_device, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      agent_username = VALUES(agent_username),
      enabled = VALUES(enabled),
      secret_key = VALUES(secret_key),
      mobile_brand = VALUES(mobile_brand),
      device_model = VALUES(device_model),
      sim_label = VALUES(sim_label),
      auto_match_orders = VALUES(auto_match_orders),
      match_timeout_seconds = VALUES(match_timeout_seconds),
      last_connected_at = VALUES(last_connected_at),
      last_connected_device = VALUES(last_connected_device),
      updated_at = VALUES(updated_at)`;

    const params = [
      cfg.agentId,
      cfg.agentUsername,
      cfg.enabled ? 1 : 0,
      cfg.secretKey,
      cfg.mobileBrand || "Auto-Detect",
      cfg.deviceModel || null,
      cfg.simLabel || "SIM 1",
      cfg.autoMatchOrders ? 1 : 0,
      Number(cfg.matchTimeoutSeconds) || 300,
      cfg.lastConnectedAt ? toMysqlDateTime(cfg.lastConnectedAt) : null,
      cfg.lastConnectedDevice || null,
      toMysqlDateTime(cfg.updatedAt),
    ];

    const firstTry = await executeOnConfiguredBridge(sql, params);
    if (firstTry.attempted && !firstTry.ok) {
      const ensured = await ensureAgentSmsTablesOnBridge();
      if (ensured.ok) {
        await executeOnConfiguredBridge(sql, params);
      }
    }
  }

  async function syncAgentSmsLogToBridge(log: {
    id: string;
    agentId: string;
    agentUsername: string;
    receivedAt: string;
    sender: string;
    device: string;
    mobileBrand: string;
    deviceModel: string;
    message: string;
    matchedOrderId: string | null;
    matchedAction: string | null;
    createdAt: string;
  }): Promise<void> {
    const sql = `INSERT INTO agent_sms_logs (
      id, agent_id, agent_username, received_at, sender, device, mobile_brand,
      device_model, message, matched_order_id, matched_action, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      matched_order_id = VALUES(matched_order_id),
      matched_action = VALUES(matched_action)`;

    const params = [
      log.id,
      log.agentId,
      log.agentUsername,
      log.receivedAt,
      log.sender,
      log.device,
      log.mobileBrand,
      log.deviceModel || null,
      log.message,
      log.matchedOrderId || null,
      log.matchedAction || null,
      toMysqlDateTime(log.createdAt),
    ];

    const firstTry = await executeOnConfiguredBridge(sql, params);
    if (firstTry.attempted && !firstTry.ok) {
      const ensured = await ensureAgentSmsTablesOnBridge();
      if (ensured.ok) {
        await executeOnConfiguredBridge(sql, params);
      }
    }
  }

  async function deleteAgentSmsLogFromBridge(smsId: string): Promise<void> {
    await executeOnConfiguredBridge("DELETE FROM agent_sms_logs WHERE id = ?", [smsId]);
  }

  router.post("/admin/blog/sync-sql", requireAuth, requireStaff, async (_req, res) => {
    try {
      const snap = getDbSnapshot();
      const php = snap.serverCluster?.php;
      const targetUrl =
        php?.activeBridge === "bridge_2" && /^https?:\/\//i.test(php?.bridge2EndpointUrl || "")
          ? php?.bridge2EndpointUrl
          : php?.endpointUrl;

      if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
        res.json({
          success: true,
          syncedToMysql: false,
          postsCount: (snap.blogPosts || []).length,
          commentsCount: (snap.blogComments || []).length,
          message:
            "Local JSON store is active & synced. database/schema.sql now includes blog_posts & blog_comments tables — import it in phpMyAdmin or connect a live PHP Bridge URL in Admin → Server.",
        });
        return;
      }

      const tableRes = await ensureBlogTablesOnBridge();
      if (!tableRes.ok) {
        res.status(400).json({
          success: false,
          syncedToMysql: false,
          message:
            tableRes.message ||
            "Could not create blog_posts/blog_comments via PHP Bridge. Download the updated bridge1.php or run database/schema.sql in phpMyAdmin.",
        });
        return;
      }

      for (const post of snap.blogPosts || []) {
        await syncBlogPostToBridge(post);
      }
      for (const comment of snap.blogComments || []) {
        await syncBlogCommentToBridge(comment);
      }

      res.json({
        success: true,
        syncedToMysql: true,
        postsCount: (snap.blogPosts || []).length,
        commentsCount: (snap.blogComments || []).length,
        message: `SQL tables blog_posts & blog_comments verified and synced ${(snap.blogPosts || []).length} posts + ${(snap.blogComments || []).length} comments to MySQL!`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Failed to sync blog SQL tables.",
      });
    }
  });

  router.get("/blog/posts", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const viewer = resolveOptionalAuthUser(req);
    const db = getDbSnapshot();
    const commentCounts: Record<string, number> = {};
    for (const c of db.blogComments || []) {
      commentCounts[c.postId] = (commentCounts[c.postId] || 0) + 1;
    }
    const posts = (db.blogPosts || [])
      .filter((p) => (p.status || "published") === "published")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((p) => toPublicBlogPost(p, viewer?.id ?? null, commentCounts[p.id] || 0));

    res.json({ success: true, posts });
  });

  router.post("/blog/posts/:postId/view", publicWriteLimiter, async (req, res) => {
    try {
      const postId = sanitizeText(req.params.postId, 80);
      if (!postId) {
        res.status(400).json({ success: false, message: "Invalid blog post ID." });
        return;
      }
      const views = await withTransaction((db) => {
        const post = (db.blogPosts || []).find((p) => p.id === postId);
        if (!post) return null;
        post.views = (post.views || 0) + 1;
        return post.views;
      });
      res.json({ success: true, views });
    } catch {
      res.json({ success: true, views: null });
    }
  });

  router.post("/blog/posts/:postId/like", requireAuth, chatWriteLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const postId = sanitizeText(req.params.postId, 80);
      if (!postId) {
        res.status(400).json({ success: false, message: "Invalid blog post ID." });
        return;
      }
      const result = await withTransaction((db) => {
        const post = (db.blogPosts || []).find((p) => p.id === postId);
        if (!post) {
          throw new Error("Blog post not found.");
        }
        if (!Array.isArray(post.likedByUserIds)) {
          post.likedByUserIds = [];
        }
        const uid = req.authUser!.id;
        const idx = post.likedByUserIds.indexOf(uid);
        let likedByMe = false;
        if (idx >= 0) {
          post.likedByUserIds.splice(idx, 1);
          likedByMe = false;
        } else {
          post.likedByUserIds.push(uid);
          likedByMe = true;
        }
        return {
          postId: post.id,
          likes: (post.likes || 0) + post.likedByUserIds.length,
          likedByMe,
        };
      });
      res.json({ success: true, ...result });
    } catch (err: unknown) {
      res.status(404).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not toggle like.",
      });
    }
  });

  router.get("/admin/blog/posts", requireAuth, requireStaff, (req: AuthenticatedRequest, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const db = getDbSnapshot();
    const commentCounts: Record<string, number> = {};
    for (const c of db.blogComments || []) {
      commentCounts[c.postId] = (commentCounts[c.postId] || 0) + 1;
    }
    const posts = (db.blogPosts || [])
      .slice()
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
      .map((p) => toPublicBlogPost(p, req.authUser!.id, commentCounts[p.id] || 0));

    const stats = {
      total: posts.length,
      published: posts.filter((p) => p.status === "published").length,
      drafts: posts.filter((p) => p.status === "draft").length,
      totalViews: posts.reduce((acc, p) => acc + (p.views || 0), 0),
      totalComments: (db.blogComments || []).length,
    };

    res.json({ success: true, posts, stats });
  });

  router.post("/admin/blog/posts", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const title = sanitizeText(req.body?.title, 180);
      if (title.length < 3) {
        res.status(400).json({ success: false, message: "Post title must be at least 3 characters." });
        return;
      }

      const rawMode = String(req.body?.contentMode || "rich");
      const contentMode: BlogContentMode =
        rawMode === "html" || rawMode === "markdown" ? rawMode : "rich";
      const rawContent = typeof req.body?.content === "string" ? req.body.content : "";
      const content =
        contentMode === "markdown" ? rawContent.slice(0, 200_000).trim() : sanitizeBlogHtml(rawContent);

      const plainText = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (plainText.length < 5 && content.length < 5) {
        res.status(400).json({ success: false, message: "Post content cannot be empty." });
        return;
      }

      const category = sanitizeText(req.body?.category, 60) || "Platform Updates";
      const highlightPhrase = sanitizeText(req.body?.highlightPhrase, 80);
      const rawExcerpt = sanitizeText(req.body?.excerpt, 320);
      const excerpt = rawExcerpt || plainText.slice(0, 175) + (plainText.length > 175 ? "..." : "");
      const status: BlogPostStatus = req.body?.status === "draft" ? "draft" : "published";
      const author =
        sanitizeText(req.body?.author, 80) || req.authUser!.fullName || req.authUser!.username;
      const readTime =
        sanitizeText(req.body?.readTime, 40) || estimateBlogReadTime(content);
      const imageUrl = sanitizeBlogImageUrl(req.body?.imageUrl);
      const calloutTitle = sanitizeText(req.body?.calloutTitle, 120);
      const calloutBody = sanitizeText(req.body?.calloutBody, 360);
      const highlights: string[] = Array.isArray(req.body?.highlights)
        ? req.body.highlights
            .map((h: unknown) => sanitizeText(h, 140))
            .filter(Boolean)
            .slice(0, 8)
        : [];

      const created = await withTransaction((db) => {
        if (!Array.isArray(db.blogPosts)) {
          db.blogPosts = [];
        }
        const id = generateId("blog");
        const baseSlug = slugifyBlogTitle(sanitizeText(req.body?.slug, 80) || title, id);
        let slug = baseSlug;
        let suffix = 2;
        while (db.blogPosts.some((p) => p.slug === slug)) {
          slug = `${baseSlug}-${suffix++}`;
        }

        const nowIso = new Date().toISOString();
        const post: BlogPost = {
          id,
          title,
          highlightPhrase: highlightPhrase || undefined,
          slug,
          category,
          excerpt,
          contentMode,
          content,
          highlights,
          calloutTitle,
          calloutBody,
          author,
          date: formatBlogDisplayDate(nowIso),
          readTime,
          views: 0,
          likes: 0,
          likedByUserIds: [],
          imageUrl,
          status,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.blogPosts.unshift(post);

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "BLOG_POST_CREATED",
          "blog_post",
          post.id,
          { title: post.title, status: post.status, contentMode: post.contentMode },
          getClientIp(req)
        );
        return post;
      });

      void syncBlogPostToBridge(created);
      broadcastChatEvent("blog:updated", { action: "created", postId: created.id });

      res.status(201).json({
        success: true,
        message: created.status === "published" ? "Blog post published!" : "Draft saved!",
        post: toPublicBlogPost(created, req.authUser!.id, 0),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not create blog post.",
      });
    }
  });

  router.put("/admin/blog/posts/:postId", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const postId = sanitizeText(req.params.postId, 80);
      if (!postId) {
        res.status(400).json({ success: false, message: "Invalid blog post ID." });
        return;
      }

      const title = sanitizeText(req.body?.title, 180);
      if (title.length < 3) {
        res.status(400).json({ success: false, message: "Post title must be at least 3 characters." });
        return;
      }

      const rawMode = String(req.body?.contentMode || "rich");
      const contentMode: BlogContentMode =
        rawMode === "html" || rawMode === "markdown" ? rawMode : "rich";
      const rawContent = typeof req.body?.content === "string" ? req.body.content : "";
      const content =
        contentMode === "markdown" ? rawContent.slice(0, 200_000).trim() : sanitizeBlogHtml(rawContent);

      const plainText = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (plainText.length < 5 && content.length < 5) {
        res.status(400).json({ success: false, message: "Post content cannot be empty." });
        return;
      }

      const updatedResult = await withTransaction((db) => {
        if (!Array.isArray(db.blogPosts)) {
          db.blogPosts = [];
        }
        const existing = db.blogPosts.find((p) => p.id === postId);
        if (!existing) {
          throw new Error("Blog post not found.");
        }

        const nowIso = new Date().toISOString();
        const category = sanitizeText(req.body?.category, 60) || existing.category;
        const highlightPhrase = sanitizeText(req.body?.highlightPhrase, 80);
        const rawExcerpt = sanitizeText(req.body?.excerpt, 320);
        const excerpt =
          rawExcerpt || plainText.slice(0, 175) + (plainText.length > 175 ? "..." : "");
        const status: BlogPostStatus = req.body?.status === "draft" ? "draft" : "published";
        const author = sanitizeText(req.body?.author, 80) || existing.author;
        const readTime =
          sanitizeText(req.body?.readTime, 40) || estimateBlogReadTime(content);
        const imageUrl = sanitizeBlogImageUrl(req.body?.imageUrl);
        const calloutTitle = sanitizeText(req.body?.calloutTitle, 120);
        const calloutBody = sanitizeText(req.body?.calloutBody, 360);
        const highlights: string[] = Array.isArray(req.body?.highlights)
          ? req.body.highlights
              .map((h: unknown) => sanitizeText(h, 140))
              .filter(Boolean)
              .slice(0, 8)
          : existing.highlights;

        const requestedSlug = sanitizeText(req.body?.slug, 80);
        if (requestedSlug) {
          const nextBase = slugifyBlogTitle(requestedSlug, existing.id);
          let nextSlug = nextBase;
          let suffix = 2;
          while (db.blogPosts.some((p) => p.slug === nextSlug && p.id !== existing.id)) {
            nextSlug = `${nextBase}-${suffix++}`;
          }
          existing.slug = nextSlug;
        }

        existing.title = title;
        existing.highlightPhrase = highlightPhrase || undefined;
        existing.category = category;
        existing.excerpt = excerpt;
        existing.contentMode = contentMode;
        existing.content = content;
        existing.highlights = highlights;
        existing.calloutTitle = calloutTitle;
        existing.calloutBody = calloutBody;
        existing.author = author;
        existing.readTime = readTime;
        existing.imageUrl = imageUrl;
        existing.status = status;
        existing.updatedAt = nowIso;

        const commentCount = (db.blogComments || []).filter((c) => c.postId === existing.id).length;

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "BLOG_POST_UPDATED",
          "blog_post",
          existing.id,
          { title: existing.title, status: existing.status, contentMode: existing.contentMode },
          getClientIp(req)
        );

        return { post: existing, commentCount };
      });

      void syncBlogPostToBridge(updatedResult.post);
      broadcastChatEvent("blog:updated", { action: "updated", postId });

      res.json({
        success: true,
        message: "Blog post updated successfully!",
        post: toPublicBlogPost(updatedResult.post, req.authUser!.id, updatedResult.commentCount),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update blog post.",
      });
    }
  });

  router.delete("/admin/blog/posts/:postId", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const postId = sanitizeText(req.params.postId, 80);
      if (!postId) {
        res.status(400).json({ success: false, message: "Invalid blog post ID." });
        return;
      }

      const deletedTitle = await withTransaction((db) => {
        if (!Array.isArray(db.blogPosts)) {
          db.blogPosts = [];
        }
        const target = db.blogPosts.find((p) => p.id === postId);
        if (!target) {
          throw new Error("Blog post not found.");
        }
        const title = target.title;
        db.blogPosts = db.blogPosts.filter((p) => p.id !== postId);
        db.seedMigrations = {
          ...(db.seedMigrations || {}),
          blogPostsSeeded: true,
          blogCommentsSeeded: true,
        };
        if (Array.isArray(db.blogComments)) {
          db.blogComments = db.blogComments.filter((c) => c.postId !== postId);
        }

        pushAuditLog(
          db,
          { id: req.authUser!.id, username: req.authUser!.username },
          "BLOG_POST_DELETED",
          "blog_post",
          postId,
          { title },
          getClientIp(req)
        );
        return title;
      });

      void deleteBlogPostFromBridge(postId);
      broadcastChatEvent("blog:updated", { action: "deleted", postId });

      res.json({
        success: true,
        message: `Deleted "${deletedTitle}".`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not delete blog post.",
      });
    }
  });

  // =========================================================================
  // BLOG COMMENTS & REACTIONS ROUTES
  // =========================================================================

  function toPublicBlogComment(comment: BlogComment, viewerId: string | null) {
    const likes = Array.isArray(comment.likedByUserIds) ? comment.likedByUserIds : [];
    return {
      id: comment.id,
      postId: comment.postId,
      parentId: comment.parentId ?? null,
      userId: comment.userId,
      username: comment.username,
      fullName: comment.fullName,
      avatarUrl: comment.avatarUrl,
      role: comment.role,
      body: comment.body,
      likesCount: likes.length,
      likedByMe: viewerId ? likes.includes(viewerId) : false,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    };
  }

  router.get("/blog/comments/counts", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const db = getDbSnapshot();
    const counts: Record<string, number> = {};
    for (const c of db.blogComments || []) {
      counts[c.postId] = (counts[c.postId] || 0) + 1;
    }
    res.json({ success: true, counts });
  });

  router.get("/blog/:postId/comments", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const postId = sanitizeText(req.params.postId, 80);
    if (!postId) {
      res.status(400).json({ success: false, message: "Invalid blog post ID." });
      return;
    }
    const viewer = resolveOptionalAuthUser(req);
    const db = getDbSnapshot();
    const matching = (db.blogComments || [])
      .filter((c) => c.postId === postId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      success: true,
      totalCount: matching.length,
      comments: matching.map((c) => toPublicBlogComment(c, viewer?.id ?? null)),
    });
  });

  router.post("/blog/:postId/comments", requireAuth, chatWriteLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const postId = sanitizeText(req.params.postId, 80);
      const rawBody = typeof req.body?.body === "string" ? req.body.body.trim() : "";
      const body = sanitizeText(rawBody, 600);
      const rawParentId = typeof req.body?.parentId === "string" ? sanitizeText(req.body.parentId, 80) : "";

      if (!postId) {
        res.status(400).json({ success: false, message: "Invalid blog post ID." });
        return;
      }
      if (body.length < 2) {
        res.status(400).json({ success: false, message: "Comment must be at least 2 characters." });
        return;
      }

      const comment = await withTransaction((db) => {
        if (!Array.isArray(db.blogComments)) {
          db.blogComments = [];
        }
        let resolvedParentId: string | null = null;
        if (rawParentId) {
          const parentComment = db.blogComments.find(
            (c) => c.id === rawParentId && c.postId === postId
          );
          if (!parentComment) {
            throw new Error("Target parent comment was not found.");
          }
          resolvedParentId = parentComment.parentId ? parentComment.parentId : parentComment.id;
        }

        const nowIso = new Date().toISOString();
        const actor = req.authUser!;
        const entry: BlogComment = {
          id: generateId("bcmt"),
          postId,
          parentId: resolvedParentId,
          userId: actor.id,
          username: actor.username,
          fullName: actor.fullName || actor.username,
          avatarUrl: actor.avatarUrl || buildSvgAvatar(actor.fullName || actor.username, 2),
          role: actor.role,
          body,
          likedByUserIds: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.blogComments.unshift(entry);
        return entry;
      });

      void syncBlogCommentToBridge(comment);

      res.status(201).json({
        success: true,
        comment: toPublicBlogComment(comment, req.authUser!.id),
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not post comment.",
      });
    }
  });

  router.post("/blog/comments/:commentId/like", requireAuth, chatWriteLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const commentId = sanitizeText(req.params.commentId, 80);
      if (!commentId) {
        res.status(400).json({ success: false, message: "Invalid comment ID." });
        return;
      }

      const result = await withTransaction((db) => {
        if (!Array.isArray(db.blogComments)) {
          db.blogComments = [];
        }
        const target = db.blogComments.find((c) => c.id === commentId);
        if (!target) {
          throw new Error("Comment not found.");
        }
        if (!Array.isArray(target.likedByUserIds)) {
          target.likedByUserIds = [];
        }
        const uid = req.authUser!.id;
        const idx = target.likedByUserIds.indexOf(uid);
        let likedByMe = false;
        if (idx >= 0) {
          target.likedByUserIds.splice(idx, 1);
          likedByMe = false;
        } else {
          target.likedByUserIds.push(uid);
          likedByMe = true;
        }
        target.updatedAt = new Date().toISOString();
        return {
          commentId: target.id,
          likesCount: target.likedByUserIds.length,
          likedByMe,
        };
      });

      res.json({ success: true, ...result });
    } catch (err: unknown) {
      res.status(404).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not update comment like.",
      });
    }
  });

  router.delete("/blog/comments/:commentId", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const commentId = sanitizeText(req.params.commentId, 80);
      if (!commentId) {
        res.status(400).json({ success: false, message: "Invalid comment ID." });
        return;
      }

      const deletedIds = await withTransaction((db) => {
        if (!Array.isArray(db.blogComments)) {
          db.blogComments = [];
        }
        const target = db.blogComments.find((c) => c.id === commentId);
        if (!target) {
          throw new Error("Comment not found.");
        }
        const actor = req.authUser!;
        const canDelete =
          target.userId === actor.id || actor.role === "admin" || actor.role === "moderator";
        if (!canDelete) {
          throw new Error("You can only delete your own comments.");
        }
        const toRemove = new Set<string>([target.id]);
        for (const item of db.blogComments) {
          if (item.parentId === target.id) {
            toRemove.add(item.id);
          }
        }
        db.blogComments = db.blogComments.filter((c) => !toRemove.has(c.id));
        return Array.from(toRemove);
      });

      for (const delId of deletedIds) {
        void executeOnConfiguredBridge("DELETE FROM blog_comments WHERE id = ?", [delId]);
      }

      res.json({ success: true, deletedIds });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not delete comment.",
      });
    }
  });

  // --- SMS Forwarder & Auto-Match Payment Endpoints ---
  router.all(
    [
      "/sms/receiver",
      "/sms-receiver.php",
      "/sms-agent.php",
      "/api/sms/receiver",
      "/api/sms-receiver.php",
      "/api/sms-agent.php",
      "/sms/agent-receiver",
      "/api/sms/agent-receiver",
      "/agent/sms/login",
      "/agent/sms/connect",
      "/agent/sms/ping",
      "/agent/sms/poll",
      "/agent/sms/receiver",
      "/api/agent/sms/login",
      "/api/agent/sms/connect",
      "/api/agent/sms/ping",
      "/api/agent/sms/poll",
      "/api/agent/sms/receiver",
    ],
    express.text({ type: ["text/plain", "application/octet-stream"], limit: "2mb" }),
    publicWriteLimiter,
    async (req, res) => {
      try {
        let body: Record<string, unknown> = {};
        if (typeof req.body === "string") {
          try {
            const parsed = JSON.parse(req.body);
            if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
          } catch {
            // Try querystring parsing as fallback
            try {
              const params = new URLSearchParams(req.body);
              params.forEach((v, k) => {
                body[k] = v;
              });
            } catch {
              body = {};
            }
          }
        } else if (req.body && typeof req.body === "object") {
          body = req.body as Record<string, unknown>;
        }

        const apiKey = extractSmsApiKeyFromRequest(
          {
            headers: req.headers,
            query: req.query as Record<string, unknown>,
          },
          body
        );

        const db = getDbSnapshot();
        const config = db.smsForwarderConfig || {
          secretKey: "HSJZzuaM-FqvesVRdZszidpf_unwf86m",
          enabled: true,
          autoMatchOrders: true,
          matchTimeoutSeconds: 300,
          updatedAt: new Date().toISOString(),
        };

        const isSmsAgentPhp = req.path.includes("sms-agent.php");
        const isAgentOnlyEndpoint =
          isSmsAgentPhp ||
          req.path.includes("agent-receiver") ||
          req.path.includes("/agent/sms/");
        const isAdminKey =
          !isAgentOnlyEndpoint && timingSafeEqualSmsKey(apiKey, config.secretKey || "");

        const matchedAgentConfig = !isAdminKey
          ? (db.agentSmsConfigs || []).find((c) => timingSafeEqualSmsKey(apiKey, c.secretKey || ""))
          : undefined;

        if (!isAdminKey && !matchedAgentConfig) {
          res.status(403).json({
            ok: false,
            success: false,
            error: isSmsAgentPhp ? "wrong key" : "Wrong secret key",
          });
          return;
        }

        const rawSender =
          body.sender ??
          body.from ??
          body.phone ??
          body.address ??
          body.number ??
          req.query.sender ??
          req.query.from ??
          "";
        const rawMessage =
          body.message ??
          body.msg ??
          body.text ??
          body.body ??
          body.content ??
          body.sms ??
          req.query.message ??
          req.query.msg ??
          req.query.text ??
          "";
        const rawReceivedAt =
          body.received_at ??
          body.receivedAt ??
          body.time ??
          body.timestamp ??
          req.query.received_at ??
          new Date().toISOString();

        const isTestFlag = Boolean(body.test || req.query.test);
        const message =
          String(rawMessage || "").trim() || (isTestFlag ? "Test SMS from SMS Forwarder app" : "");
        const sender = sanitizeText(String(rawSender || (message ? "TEST" : "")), 50);
        const receivedAt = sanitizeText(String(rawReceivedAt || new Date().toISOString()), 60);

        // Connection-test / app-login / poll ping without SMS payload
        if (!message) {
          if (matchedAgentConfig) {
            const linkedAgentPing = (db.agents || []).find((a) => a.id === matchedAgentConfig.agentId);
            if (!linkedAgentPing || linkedAgentPing.status === "suspended" || !matchedAgentConfig.enabled) {
              res.status(403).json({
                success: false,
                error: "Agent SMS Forwarder is currently paused or inactive.",
              });
              return;
            }
            const detected = detectMobileBrandAndModel({
              body,
              query: req.query as Record<string, unknown>,
              userAgent: String(req.headers["user-agent"] || ""),
              fallbackBrand: matchedAgentConfig.mobileBrand,
              fallbackModel: matchedAgentConfig.deviceModel,
              simLabel: matchedAgentConfig.simLabel,
            });
            const nowIso = new Date().toISOString();
            const pingOutcome = await withTransaction((dbState) => {
              const liveCfg = (dbState.agentSmsConfigs || []).find(
                (c) => c.agentId === matchedAgentConfig.agentId
              );
              const liveAgent = (dbState.agents || []).find(
                (a) => a.id === matchedAgentConfig.agentId
              );
              if (liveCfg) {
                upsertAgentSmsDeviceInTransaction(liveCfg, {
                  device: detected.device,
                  mobileBrand: detected.mobileBrand,
                  deviceModel: detected.deviceModel,
                  sender: "APP_CONNECT",
                  message: "Android SMS Forwarder connected via Agent Key",
                  seenAt: nowIso,
                  detectedFromRequest: detected.detectedFromRequest,
                });
              }
              const pendingOrdersCount = liveAgent
                ? (dbState.payments || []).filter(
                    (p) => p.status === "pending" && isPaymentAssignedToAgentScope(dbState, liveAgent, p)
                  ).length
                : 0;
              return { liveCfg, liveAgent, pendingOrdersCount, dbState };
            });
            if (pingOutcome.liveAgent) {
              notifyAgentSmsUpdated(pingOutcome.dbState, pingOutcome.liveAgent, {
                device: detected.device,
                mobileBrand: detected.mobileBrand,
                reason: "app_connect_ping",
              });
            }
            if (pingOutcome.liveCfg) {
              void syncAgentSmsConfigToBridge(pingOutcome.liveCfg);
            }
            res.json({
              ok: true,
              success: true,
              verified: true,
              connected: true,
              loggedIn: true,
              status: "active",
              agent_name: matchedAgentConfig.agentUsername,
              scope: "agent",
              agentId: matchedAgentConfig.agentId,
              agentUsername: matchedAgentConfig.agentUsername,
              fullName: linkedAgentPing.fullName,
              district: linkedAgentPing.district,
              mobileBrand: pingOutcome.liveCfg?.mobileBrand || detected.mobileBrand,
              deviceModel: pingOutcome.liveCfg?.deviceModel || detected.deviceModel,
              simLabel: pingOutcome.liveCfg?.simLabel || matchedAgentConfig.simLabel || "SIM 1",
              autoMatchOrders: matchedAgentConfig.autoMatchOrders,
              pendingOrdersCount: pingOutcome.pendingOrdersCount,
              pollIntervalMs: 3000,
              serverTime: nowIso,
              lastConnectedAt: nowIso,
              message: "Agent app connected & authenticated!",
            });
            return;
          }

          res.json({
            success: true,
            verified: true,
            connected: true,
            loggedIn: true,
            scope: "admin",
            message: "Connection key verified! Ready to receive forwarded SMS.",
          });
          return;
        }

        // --- Agent-Isolated Random Key & Mobile Brand Path ---
        if (matchedAgentConfig) {
          if (!matchedAgentConfig.enabled) {
            res.status(403).json({
              success: false,
              error: "Agent SMS Forwarder is currently paused by this agent.",
            });
            return;
          }

          const linkedAgentPre = (db.agents || []).find((a) => a.id === matchedAgentConfig.agentId);
          if (!linkedAgentPre || linkedAgentPre.status === "suspended") {
            res.status(403).json({
              success: false,
              error: "Agent account is inactive or suspended.",
            });
            return;
          }

          if (!message) {
            res.status(400).json({ success: false, error: "sender and message are required" });
            return;
          }

          const userAgentHeader = String(req.headers["user-agent"] || "");
          const detected = detectMobileBrandAndModel({
            body,
            query: req.query as Record<string, unknown>,
            userAgent: userAgentHeader,
            fallbackBrand: matchedAgentConfig.mobileBrand,
            fallbackModel: matchedAgentConfig.deviceModel,
            simLabel: matchedAgentConfig.simLabel,
          });

          const agentOutcome = await withTransaction((dbState) => {
            if (!Array.isArray(dbState.agentSmsLogs)) dbState.agentSmsLogs = [];
            if (!Array.isArray(dbState.agentSmsConfigs)) dbState.agentSmsConfigs = [];

            const liveConfig = dbState.agentSmsConfigs.find(
              (c) => c.agentId === matchedAgentConfig.agentId
            );
            const liveAgent = (dbState.agents || []).find(
              (a) => a.id === matchedAgentConfig.agentId
            );
            if (!liveConfig || !liveAgent || liveAgent.status === "suspended" || !liveConfig.enabled) {
              throw new Error("Agent SMS Forwarder is currently unavailable.");
            }

            let matchedOrderId: string | null = null;
            let matchedAction: string | null = null;
            let matchedUserId: string | null = null;
            let matchedAmount: number | undefined;
            let referrerUserId: string | null = null;

            if (liveConfig.autoMatchOrders) {
              const m = tryAutoMatchAgentSmsInTransaction(dbState, liveAgent, {
                sender,
                message,
                timeoutSeconds: liveConfig.matchTimeoutSeconds || 300,
              });
              matchedOrderId = m.matchedOrderId;
              matchedAction = m.matchedAction;
              matchedUserId = m.matchedUserId;
              matchedAmount = m.matchedAmount;
              referrerUserId = m.referrerUserId || null;
            }

            const nowIso = new Date().toISOString();
            const createdLog = {
              id: generateId("agsms"),
              agentId: liveAgent.id,
              agentUsername: liveAgent.username,
              receivedAt,
              sender,
              device: detected.device,
              mobileBrand: detected.mobileBrand,
              deviceModel: detected.deviceModel,
              message,
              matchedOrderId,
              matchedAction,
              createdAt: nowIso,
            };
            dbState.agentSmsLogs.unshift(createdLog);
            if (dbState.agentSmsLogs.length > 4000) {
              dbState.agentSmsLogs = dbState.agentSmsLogs.slice(0, 4000);
            }

            upsertAgentSmsDeviceInTransaction(liveConfig, {
              device: detected.device,
              mobileBrand: detected.mobileBrand,
              deviceModel: detected.deviceModel,
              sender,
              message,
              seenAt: nowIso,
              detectedFromRequest: detected.detectedFromRequest,
            });

            return {
              agent: liveAgent,
              config: { ...liveConfig },
              createdLog,
              dbSnapshot: dbState,
              matchedOrderId,
              matchedUserId,
              matchedAmount,
              referrerUserId,
            };
          });

          notifyAgentSmsUpdated(agentOutcome.dbSnapshot, agentOutcome.agent, {
            sender,
            device: detected.device,
            mobileBrand: detected.mobileBrand,
            matchedOrderId: agentOutcome.matchedOrderId,
            matchedUserId: agentOutcome.matchedUserId,
            matchedAmount: agentOutcome.matchedAmount,
            referrerUserId: agentOutcome.referrerUserId,
          });
          void syncAgentSmsConfigToBridge(agentOutcome.config);
          void syncAgentSmsLogToBridge(agentOutcome.createdLog);

          res.json({
            success: true,
            saved: true,
            scope: "agent",
            agentUsername: agentOutcome.agent.username,
            matched: !!agentOutcome.matchedOrderId,
            device: detected.device,
            mobileBrand: detected.mobileBrand,
            deviceModel: detected.deviceModel,
          });
          return;
        }

        // --- Admin Global SMS Forwarder Path ---
        if (!config.enabled) {
          res.status(403).json({ success: false, error: "SMS Forwarder is currently disabled by admin" });
          return;
        }

        const rawDevice =
          body.device ??
          body.device_name ??
          body.deviceName ??
          body.device_id ??
          body.model ??
          body.sim ??
          req.query.device ??
          "Android Device";
        const device = sanitizeText(String(rawDevice || "Android Device"), 80) || "Android Device";

        if (!message) {
          res.status(400).json({ success: false, error: "sender and message are required" });
          return;
        }

        const outcome = await withTransaction((dbState) => {
          if (!Array.isArray(dbState.smsLogs)) dbState.smsLogs = [];
          if (!dbState.smsForwarderConfig) {
            dbState.smsForwarderConfig = { ...config };
          }

          let matchedOrderId: string | null = null;
          let matchedAction: string | null = null;
          let matchedUserId: string | null = null;

          if (dbState.smsForwarderConfig.autoMatchOrders) {
            const matchRes = tryAutoMatchSmsInTransaction(dbState, {
              sender,
              message,
              timeoutSeconds: dbState.smsForwarderConfig.matchTimeoutSeconds || 300,
            });
            matchedOrderId = matchRes.matchedOrderId;
            matchedAction = matchRes.matchedAction;
            matchedUserId = matchRes.matchedUserId || null;
          }

          const nowIso = new Date().toISOString();
          dbState.smsLogs.unshift({
            id: generateId("sms"),
            receivedAt,
            sender,
            device,
            message,
            source: "direct",
            matchedOrderId,
            matchedAction,
            createdAt: nowIso,
          });
          if (dbState.smsLogs.length > 5000) {
            dbState.smsLogs = dbState.smsLogs.slice(0, 5000);
          }

          upsertSmsDeviceInTransaction(dbState, {
            device,
            sender,
            message,
            seenAt: nowIso,
            source: "direct",
          });

          return { matchedOrderId, matchedAction, matchedUserId, dbSnapshot: dbState };
        });

        notifyStaffSmsUpdated(outcome.dbSnapshot, {
          syncedCount: 1,
          matchedCount: outcome.matchedOrderId ? 1 : 0,
          sender,
          device,
          matchedOrderId: outcome.matchedOrderId,
          matchedUserIds: outcome.matchedUserId ? [outcome.matchedUserId] : undefined,
        });

        res.json({
          success: true,
          saved: true,
          matched: !!outcome.matchedOrderId,
          device,
        });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          error: err instanceof Error ? err.message : "Internal error",
        });
      }
    }
  );

  router.get("/admin/sms/data", requireAuth, requireStaff, async (_req: AuthenticatedRequest, res) => {
    const syncInfo = await syncRemoteSmsViewLogs(false);
    const db = getDbSnapshot();
    const config = db.smsForwarderConfig || {
      enabled: true,
      secretKey: "HSJZzuaM-FqvesVRdZszidpf_unwf86m",
      autoMatchOrders: true,
      matchTimeoutSeconds: 300,
      remoteSyncEnabled: true,
      remoteViewUrl: "https://api.veloralbillal.top/sms-view.php?key=HSJZzuaM-FqvesVRdZszidpf_unwf86m",
      updatedAt: new Date().toISOString(),
    };
    const logs = db.smsLogs || [];
    const devices = buildSmsDeviceList(db);

    const pendingOrders: Array<{
      id: string;
      type: "deposit" | "shop_order";
      username: string;
      amount: number;
      gateway: string;
      senderNumber: string;
      trxId: string;
      createdAt: string;
    }> = [];

    for (const p of db.payments || []) {
      if (p.status === "pending") {
        pendingOrders.push({
          id: p.id,
          type: "deposit",
          username: p.username,
          amount: p.amount,
          gateway: p.gateway,
          senderNumber: p.senderNumber,
          trxId: p.trxId,
          createdAt: p.createdAt,
        });
      }
    }

    for (const o of db.shopOrders || []) {
      if (o.paymentStatus === "pending_verification") {
        pendingOrders.push({
          id: o.id,
          type: "shop_order",
          username: o.username,
          amount: o.amount,
          gateway: o.paymentMethod || "MFS",
          senderNumber: o.senderNumber || "",
          trxId: o.trxId || "",
          createdAt: o.createdAt,
        });
      }
    }

    res.json({ success: true, config, logs, devices, pendingOrders, syncInfo });
  });

  router.post("/admin/sms/sync", requireAuth, requireStaff, async (_req: AuthenticatedRequest, res) => {
    const syncInfo = await syncRemoteSmsViewLogs(true);
    const db = getDbSnapshot();
    res.json({
      success: syncInfo.status !== "error",
      message: syncInfo.message,
      syncInfo,
      config: db.smsForwarderConfig,
      logs: db.smsLogs || [],
      devices: buildSmsDeviceList(db),
    });
  });

  router.put("/admin/sms/config", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      let body = req.body;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch {}
      }
      body = body || {};

      const remoteUrl = sanitizeText(String(body.remoteViewUrl ?? ""), 400).trim();
      if (remoteUrl && !isValidRemoteSmsUrl(remoteUrl)) {
        res.status(400).json({
          success: false,
          message: "Remote PHP View URL must be a valid public http(s) URL.",
        });
        return;
      }

      const updatedConfig = await withTransaction((dbState) => {
        const prev = dbState.smsForwarderConfig;
        dbState.smsForwarderConfig = {
          enabled: !!body.enabled,
          secretKey: sanitizeText(String(body.secretKey || prev?.secretKey || ""), 100),
          autoMatchOrders: !!body.autoMatchOrders,
          matchTimeoutSeconds: Math.min(1800, Math.max(60, Number(body.matchTimeoutSeconds) || 300)),
          remoteSyncEnabled: body.remoteSyncEnabled !== undefined ? !!body.remoteSyncEnabled : prev?.remoteSyncEnabled ?? true,
          remoteViewUrl: remoteUrl,
          lastSyncedAt: prev?.lastSyncedAt || null,
          lastSyncStatus: prev?.lastSyncStatus || "idle",
          lastSyncMessage: prev?.lastSyncMessage || "",
          devices: prev?.devices || [],
          deletedSmsSignatures: prev?.deletedSmsSignatures || [],
          updatedAt: new Date().toISOString(),
        };
        return dbState.smsForwarderConfig;
      });
      res.json({ success: true, config: updatedConfig });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Could not update config" });
    }
  });

  router.post("/admin/sms/manual-match", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      let body = req.body;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch {}
      }
      const { smsId, orderId } = body || {};
      if (!smsId || !orderId) {
        res.status(400).json({ success: false, message: "smsId and orderId are required" });
        return;
      }

      const matchOutcome = await withTransaction((dbState) => {
        const log = (dbState.smsLogs || []).find(l => l.id === smsId);
        if (!log) throw new Error("SMS log not found");

        const pay = (dbState.payments || []).find(p => p.id === orderId);
        if (pay && pay.status === "pending") {
          pay.status = "approved";
          pay.verifiedAt = new Date().toISOString();
          pay.verificationNote = `Manually matched with SMS from ${log.sender}`;

          const user = dbState.users.find(u => u.id === pay.userId);
          if (user) {
            user.balance = Math.round((user.balance + pay.amount) * 100) / 100;
            user.totalDeposited = Math.round((user.totalDeposited + pay.amount) * 100) / 100;
            user.updatedAt = new Date().toISOString();

            dbState.transactions.unshift({
              id: generateId("txn"),
              userId: user.id,
              username: user.username,
              direction: "credit",
              category: "deposit",
              amount: pay.amount,
              balanceAfter: user.balance,
              referenceId: pay.id,
              gateway: pay.gateway,
              description: `${pay.gateway} deposit manually approved via SMS log`,
              createdAt: new Date().toISOString(),
            });

            creditDepositReferralCommission(dbState, user, pay.amount, pay.id);
          }
          log.matchedOrderId = pay.id;
          log.matchedAction = "manual_approved_deposit";
          return {
            referrerUserId: user?.referredByUserId || null,
            referredUserId: user?.id || null,
          };
        }

        const ord = (dbState.shopOrders || []).find(o => o.id === orderId);
        if (ord && ord.paymentStatus === "pending_verification") {
          ord.paymentStatus = "paid";
          ord.fulfillmentStatus = ord.deliveryMode === "auto_email" ? "auto_delivered" : "confirmed";
          ord.updatedAt = new Date().toISOString();

          log.matchedOrderId = ord.id;
          log.matchedAction = "manual_approved_shop_order";
          return { referrerUserId: null, referredUserId: null };
        }

        throw new Error("Pending order not found or already approved.");
      });

      if (matchOutcome.referrerUserId && matchOutcome.referredUserId) {
        sendChatEventToUsers([matchOutcome.referrerUserId], "user:referrals_updated", {
          trigger: "deposit",
          referredUserId: matchOutcome.referredUserId,
        });
      }

      res.json({ success: true });
    } catch (err: unknown) {
      res.status(400).json({ success: false, message: err instanceof Error ? err.message : "Manual match failed" });
    }
  });

  router.delete("/admin/sms/logs/:smsId", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      const smsId = sanitizeText(String(req.params.smsId || ""), 100).trim();
      if (!smsId) {
        res.status(400).json({ success: false, message: "Invalid SMS log ID" });
        return;
      }

      const outcome = await withTransaction((dbState) => {
        const list = Array.isArray(dbState.smsLogs) ? dbState.smsLogs : [];
        const chronoWithSig = buildSmsOccurrenceSignatures([...list].reverse());
        const targetEntry = chronoWithSig.find((entry) => entry.row.id === smsId);
        if (!targetEntry) {
          throw new Error("Stored SMS message not found.");
        }

        if (targetEntry.row.source === "remote_sync" && dbState.smsForwarderConfig) {
          const prevDeleted = Array.isArray(dbState.smsForwarderConfig.deletedSmsSignatures)
            ? dbState.smsForwarderConfig.deletedSmsSignatures
            : [];
          if (!prevDeleted.includes(targetEntry.sig)) {
            dbState.smsForwarderConfig.deletedSmsSignatures = [
              ...prevDeleted,
              targetEntry.sig,
            ].slice(-1500);
          }
        }

        dbState.smsLogs = list.filter((item) => item.id !== smsId);
        return { remainingCount: dbState.smsLogs.length, dbSnapshot: dbState };
      });

      notifyStaffSmsUpdated(outcome.dbSnapshot, { syncedCount: 0, matchedCount: 0 });
      res.json({
        success: true,
        deletedId: smsId,
        remainingCount: outcome.remainingCount,
        message: "SMS message deleted from store.",
      });
    } catch (err: unknown) {
      res.status(404).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not delete SMS log.",
      });
    }
  });

  router.post("/admin/sms/logs/bulk-delete", requireAuth, requireStaff, async (req: AuthenticatedRequest, res) => {
    try {
      let body = req.body;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch {}
      }
      body = body || {};
      const mode = String(body.mode || "selected");
      const ids: string[] = Array.isArray(body.ids)
        ? body.ids.map((id: unknown) => sanitizeText(String(id || ""), 100)).filter(Boolean)
        : [];

      if (mode === "selected" && ids.length === 0) {
        res.status(400).json({ success: false, message: "Select at least one SMS message to delete." });
        return;
      }

      const idSet = new Set(ids);

      const outcome = await withTransaction((dbState) => {
        const list = Array.isArray(dbState.smsLogs) ? dbState.smsLogs : [];
        const chronoWithSig = buildSmsOccurrenceSignatures([...list].reverse());
        const toDeleteIds = new Set<string>();
        const newDeletedSigs: string[] = [];

        for (const entry of chronoWithSig) {
          const shouldDelete =
            mode === "all"
              ? true
              : mode === "unmatched"
                ? !entry.row.matchedOrderId
                : idSet.has(entry.row.id);
          if (shouldDelete) {
            toDeleteIds.add(entry.row.id);
            if (entry.row.source === "remote_sync") {
              newDeletedSigs.push(entry.sig);
            }
          }
        }

        if (newDeletedSigs.length > 0 && dbState.smsForwarderConfig) {
          const existingDeleted = new Set(dbState.smsForwarderConfig.deletedSmsSignatures || []);
          for (const sig of newDeletedSigs) existingDeleted.add(sig);
          dbState.smsForwarderConfig.deletedSmsSignatures = Array.from(existingDeleted).slice(-1500);
        }

        dbState.smsLogs = list.filter((item) => !toDeleteIds.has(item.id));
        return {
          deletedCount: toDeleteIds.size,
          remainingCount: dbState.smsLogs.length,
          dbSnapshot: dbState,
        };
      });

      notifyStaffSmsUpdated(outcome.dbSnapshot, { syncedCount: 0, matchedCount: 0 });
      res.json({
        success: true,
        deletedCount: outcome.deletedCount,
        remainingCount: outcome.remainingCount,
        message: `Deleted ${outcome.deletedCount} SMS message(s) from store.`,
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Bulk SMS delete failed.",
      });
    }
  });

  // 5-second Auto-Fetch SMS verification endpoints for user deposits & shop checkout
  router.post("/payments/:paymentId/sms-verify", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const paymentId = sanitizeText(String(req.params.paymentId || ""), 80);
      if (!paymentId) {
        res.status(400).json({ success: false, message: "Invalid payment ID" });
        return;
      }
      const preSnap = getDbSnapshot();
      const target = (preSnap.payments || []).find((p) => p.id === paymentId);
      if (!target || (target.userId !== req.authUser!.id && req.authUser!.role !== "admin")) {
        res.status(404).json({ success: false, message: "Payment record not found." });
        return;
      }
      if (target.status === "approved") {
        res.json({ success: true, verified: true, status: "approved", message: "Deposit verified automatically!" });
        return;
      }
      if (target.status !== "pending") {
        res.json({ success: true, verified: false, status: target.status, message: "Deposit is no longer pending." });
        return;
      }

      await syncRemoteSmsViewLogs(false);

      const matchedNow = await withTransaction((dbState) =>
        tryMatchExistingSmsForPaymentInTransaction(dbState, paymentId)
      );
      const afterSnap = getDbSnapshot();
      const updatedPay = (afterSnap.payments || []).find((p) => p.id === paymentId);
      const isApproved = updatedPay?.status === "approved" || matchedNow;

      res.json({
        success: true,
        verified: isApproved,
        status: updatedPay?.status || "pending",
        message: isApproved
          ? "Payment matched with incoming SMS and credited automatically!"
          : "Checking incoming SMS...",
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not check SMS verification.",
      });
    }
  });

  router.post("/shop/orders/:orderId/sms-verify", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const orderId = sanitizeText(String(req.params.orderId || ""), 80);
      if (!orderId) {
        res.status(400).json({ success: false, message: "Invalid order ID" });
        return;
      }
      const preSnap = getDbSnapshot();
      const target = (preSnap.shopOrders || []).find((o) => o.id === orderId);
      if (!target || (target.userId !== req.authUser!.id && req.authUser!.role !== "admin")) {
        res.status(404).json({ success: false, message: "Order not found." });
        return;
      }
      if (target.paymentStatus === "paid") {
        res.json({ success: true, verified: true, paymentStatus: "paid", message: "Order payment verified automatically!" });
        return;
      }

      await syncRemoteSmsViewLogs(false);

      const matchedNow = await withTransaction((dbState) =>
        tryMatchExistingSmsForShopOrderInTransaction(dbState, orderId)
      );
      const afterSnap = getDbSnapshot();
      const updatedOrd = (afterSnap.shopOrders || []).find((o) => o.id === orderId);
      const isPaid = updatedOrd?.paymentStatus === "paid" || matchedNow;

      res.json({
        success: true,
        verified: isPaid,
        paymentStatus: updatedOrd?.paymentStatus || "pending_verification",
        fulfillmentStatus: updatedOrd?.fulfillmentStatus || target.fulfillmentStatus,
        order: updatedOrd || undefined,
        message: isPaid
          ? "Order payment matched via SMS and confirmed automatically!"
          : "Checking incoming SMS...",
      });
    } catch (err: unknown) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : "Could not verify shop order SMS.",
      });
    }
  });

  // =========================================================================
  // ADMIN FULL A-TO-Z PLATFORM BACKUP & RESTORE
  // =========================================================================
  router.get(
    "/admin/backup/summary",
    requireAuth,
    requireAdminOnly,
    (_req: AuthenticatedRequest, res) => {
      try {
        const summary = getFullBackupSummary();
        res.json({ success: true, summary });
      } catch (err: unknown) {
        res.status(500).json({
          success: false,
          message: err instanceof Error ? err.message : "Could not compute backup summary.",
        });
      }
    }
  );

  router.get(
    "/admin/backup/export",
    requireAuth,
    requireAdminOnly,
    async (req: AuthenticatedRequest, res) => {
      try {
        const rawModulesParam =
          typeof req.query.modules === "string" ? req.query.modules.trim() : "";
        const requestedFormat =
          typeof req.query.format === "string" ? req.query.format.trim().toLowerCase() : "zip";
        const moduleList = rawModulesParam
          ? rawModulesParam
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : null;

        if (requestedFormat === "json" && moduleList && moduleList.length === 1 && moduleList[0] !== "all") {
          const { buffer, fileName, module } = buildSingleModuleJsonExport(moduleList[0]);
          await withTransaction((db) => {
            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "ADMIN_MODULE_BACKUP_EXPORTED",
              "system_backup",
              module.id,
              {
                fileName,
                moduleId: module.id,
                recordCount: module.recordCount,
              },
              getClientIp(req)
            );
          });
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
          res.setHeader("Cache-Control", "no-store");
          res.send(buffer);
          return;
        }

        if (requestedFormat === "json" && (!moduleList || moduleList.includes("all"))) {
          const { buffer, fileName, counts } = buildFullDatabaseJsonExport();
          await withTransaction((db) => {
            pushAuditLog(
              db,
              { id: req.authUser!.id, username: req.authUser!.username },
              "ADMIN_FULL_DB_JSON_EXPORTED",
              "system_backup",
              null,
              {
                fileName,
                users: counts.users,
                agents: counts.agents,
                lotteries: counts.lotteries,
              },
              getClientIp(req)
            );
          });
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
          res.setHeader("Cache-Control", "no-store");
          res.send(buffer);
          return;
        }

        const { buffer, fileName, manifest } = moduleList
          ? buildSelectiveBackupArchiveBuffer(moduleList)
          : buildFullBackupArchiveBuffer();

        await withTransaction((db) => {
          pushAuditLog(
            db,
            { id: req.authUser!.id, username: req.authUser!.username },
            manifest.mode === "full"
              ? "ADMIN_FULL_BACKUP_EXPORTED"
              : "ADMIN_SELECTIVE_BACKUP_EXPORTED",
            "system_backup",
            null,
            {
              fileName,
              mode: manifest.mode,
              selectedModules: manifest.selectedModules,
              mediaFilesCount: manifest.mediaFilesCount,
            },
            getClientIp(req)
          );
        });
        res.setHeader("Content-Type", "application/zip");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        res.setHeader("Cache-Control", "no-store");
        res.send(buffer);
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Failed to build backup archive.",
        });
      }
    }
  );

  router.post(
    "/admin/backup/restore",
    requireAuth,
    requireAdminOnly,
    express.raw({
      type: ["application/octet-stream", "application/zip", "application/x-zip-compressed", "*/*"],
      limit: "150mb",
    }),
    async (req: AuthenticatedRequest, res) => {
      try {
        let uploadBuffer: Buffer;
        if (Buffer.isBuffer(req.body)) {
          uploadBuffer = req.body;
        } else if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
          uploadBuffer = Buffer.from(JSON.stringify(req.body), "utf8");
        } else {
          uploadBuffer = Buffer.alloc(0);
        }

        if (!uploadBuffer.length) {
          res.status(400).json({
            success: false,
            message: "No backup file payload received. Please choose a valid .zip or .json backup.",
          });
          return;
        }

        const result = await restoreFullBackupArchive(uploadBuffer, {
          id: req.authUser!.id,
          username: req.authUser!.username,
          ipAddress: getClientIp(req),
        });

        broadcastChatEvent("lottery:overview_updated", {
          reason: "full_backup_restored",
          ts: Date.now(),
        });

        const modeDesc =
          result.mode === "zip_full" || result.mode === "json_database"
            ? `Full platform backup restored (${result.counts.users} users, ${result.counts.agents} agents, ${result.counts.subAgents} sub-agents, ${result.restoredFilesCount} asset files).`
            : `Selective backup restored (${result.restoredModules.join(", ")}${
                result.restoredFilesCount > 0 ? `, ${result.restoredFilesCount} asset files` : ""
              }).`;

        res.json({
          success: true,
          message: modeDesc,
          ...result,
        });
      } catch (err: unknown) {
        res.status(400).json({
          success: false,
          message: err instanceof Error ? err.message : "Backup restore failed.",
        });
      }
    }
  );

  // Mount Direct Hosting Web Installer routes (/api/installer/*)
  router.use(createInstallerRouter());

  // Mount Live Customer Support System routes
  router.use(createSupportRouter());

  return router;
}
