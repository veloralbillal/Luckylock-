import fs from "fs";
import path from "path";
import { withTransaction } from "../db";
import { generateId } from "../security";
import type {
  LotteryDatabase,
  SmtpConfig,
  SmtpEmailLogRecord,
  SmtpEmailTrigger,
} from "../types";

const activeSmtpLogIds = new Set<string>();
const STALE_SENDING_MS = 45_000;
const MAX_HTTP_ATTACHMENT_BYTES = 8 * 1024 * 1024;

export function isHttpMailApiPreset(preset?: string | null): boolean {
  return preset === "brevo_api" || preset === "resend_api" || preset === "cpanel_https";
}

export function isSmtpLogInFlight(logId: string): boolean {
  return activeSmtpLogIds.has(logId);
}

export function createDefaultSmtpConfig(siteName = "Lottery Winner"): SmtpConfig {
  const now = new Date().toISOString();
  const envHost = (process.env.SMTP_HOST || "").trim();
  const envPort = Number(process.env.SMTP_PORT || 587) || 587;
  const envUser = (process.env.SMTP_USER || "").trim();
  const envPass = (process.env.SMTP_PASS || "").trim();
  const envFromEmail = (process.env.SMTP_FROM_EMAIL || envUser || "").trim();

  const hasEnv = Boolean(envHost && envUser && envPass);

  return {
    enabled: hasEnv,
    providerPreset: envHost.includes("gmail")
      ? "gmail"
      : envHost.includes("brevo")
      ? "brevo"
      : envHost.includes("zoho")
      ? "zoho"
      : "custom",
    host: envHost,
    port: envPort,
    secure: envPort === 465,
    username: envUser,
    password: envPass,
    fromName: siteName,
    fromEmail: envFromEmail,
    replyToEmail: envFromEmail,
    triggers: {
      digitalProductSent: true,
      physicalOrderConfirmation: true,
      onDemandConfirmation: true,
      cyberPackSent: true,
    },
    lastHealthStatus: hasEnv ? "connected" : "not_configured",
    lastHealthMessage: hasEnv
      ? "Configured from server environment variables."
      : "Enter your SMTP Host, Username & App Password (or choose Brevo/Resend HTTP API) to enable live email delivery.",
    lastHealthLatencyMs: null,
    lastCheckedAt: null,
    updatedAt: now,
  };
}

export function ensureSmtpConfig(db: LotteryDatabase): SmtpConfig {
  if (!db.smtpConfig) {
    db.smtpConfig = createDefaultSmtpConfig(db.settings?.siteName || "Lottery Winner");
  }
  if (!db.smtpConfig.triggers) {
    db.smtpConfig.triggers = {
      digitalProductSent: true,
      physicalOrderConfirmation: true,
      onDemandConfirmation: true,
      cyberPackSent: true,
    };
  }
  if (!Array.isArray(db.smtpLogs)) {
    db.smtpLogs = [];
  }
  return db.smtpConfig;
}

/**
 * Recovers orphaned `"sending"` logs that were interrupted by server restart or crash.
 */
export function recoverStuckSmtpLogsInDb(db: LotteryDatabase): number {
  const logs = Array.isArray(db.smtpLogs) ? db.smtpLogs : [];
  if (logs.length === 0) return 0;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  let recovered = 0;

  for (const rec of logs) {
    if (rec.status !== "sending") continue;
    if (activeSmtpLogIds.has(rec.id)) continue;
    const createdMs = Date.parse(rec.createdAt || "");
    if (!Number.isFinite(createdMs) || now - createdMs >= STALE_SENDING_MS) {
      rec.status = "failed";
      rec.errorMessage =
        rec.errorMessage ||
        "Delivery timed out or was interrupted before completion. Click Retry to resend.";
      rec.completedAt = nowIso;
      recovered += 1;
    }
  }
  return recovered;
}

export function toPublicSmtpConfig(cfg: SmtpConfig) {
  const { password, ...rest } = cfg;
  return {
    ...rest,
    hasPassword: Boolean(password && password.trim().length > 0),
  };
}

export function isSmtpTriggerEnabled(cfg: SmtpConfig, trigger: SmtpEmailTrigger): boolean {
  switch (trigger) {
    case "digital_product_sent":
      return cfg.triggers.digitalProductSent !== false;
    case "physical_order_confirmation":
    case "physical_order_update":
      return cfg.triggers.physicalOrderConfirmation !== false;
    case "on_demand_confirmation":
      return cfg.triggers.onDemandConfirmation !== false;
    case "cyber_pack_sent":
      return cfg.triggers.cyberPackSent !== false;
    case "admin_order_update":
    case "test_email":
    default:
      return true;
  }
}

export function validateCpanelBridgeUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid https:// URL for your cPanel smtp-bridge.php file.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Bridge URL must start with https:// or http://.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "::1" ||
    hostname.startsWith("127.") ||
    hostname.startsWith("10.") ||
    hostname.startsWith("192.168.") ||
    hostname.startsWith("169.254.") ||
    hostname.startsWith("0.") ||
    hostname.startsWith("fc") ||
    hostname.startsWith("fd") ||
    hostname.startsWith("fe80:")
  ) {
    throw new Error("Private or localhost Bridge URLs are not allowed.");
  }
  const m172 = hostname.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) {
      throw new Error("Private network Bridge URLs are not allowed.");
    }
  }
  return parsed.toString();
}

export function hasCompleteSmtpCredentials(cfg: SmtpConfig): boolean {
  const hasSecret = Boolean(cfg.password && cfg.password.trim().length > 0);
  if (cfg.providerPreset === "cpanel_https") {
    const sender = (cfg.fromEmail || cfg.username || "").trim();
    const bridge = (cfg.host || "").trim();
    return Boolean(hasSecret && sender.includes("@") && bridge.startsWith("http"));
  }
  if (isHttpMailApiPreset(cfg.providerPreset)) {
    const sender = (cfg.fromEmail || cfg.username || "").trim();
    return Boolean(hasSecret && sender.includes("@"));
  }
  return Boolean(
    cfg.host &&
      cfg.host.trim().length >= 3 &&
      Number.isFinite(cfg.port) &&
      cfg.port > 0 &&
      cfg.username &&
      cfg.username.trim().length > 0 &&
      hasSecret
  );
}

export function normalizeSmtpPassword(cfg: Pick<SmtpConfig, "providerPreset" | "host" | "password">): string {
  const raw = String(cfg.password || "").trim();
  const hostLower = String(cfg.host || "").toLowerCase();
  if (cfg.providerPreset === "gmail" || hostLower.includes("gmail.com")) {
    return raw.replace(/\s+/g, "");
  }
  return raw;
}

interface TransportCandidate {
  label: string;
  port: number;
  secure: boolean;
  rejectUnauthorized: boolean;
  authMethod?: "PLAIN" | "LOGIN";
}

function buildTransportCandidates(cfg: SmtpConfig): TransportCandidate[] {
  const primaryPort = Number(cfg.port) || 587;
  const primarySecure = Boolean(cfg.secure) || primaryPort === 465;
  const allowLaxTlsFirst = cfg.providerPreset === "cpanel" || cfg.providerPreset === "custom";

  const seen = new Set<string>();
  const list: TransportCandidate[] = [];
  const pushCandidate = (c: TransportCandidate) => {
    const key = `${c.port}:${c.secure}:${c.rejectUnauthorized}:${c.authMethod || "auto"}`;
    if (!seen.has(key)) {
      seen.add(key);
      list.push(c);
    }
  };

  pushCandidate({
    label: `port ${primaryPort} (${primarySecure ? "SSL" : "STARTTLS"})`,
    port: primaryPort,
    secure: primarySecure,
    rejectUnauthorized: !allowLaxTlsFirst,
  });

  if (!allowLaxTlsFirst) {
    pushCandidate({
      label: `port ${primaryPort} (${primarySecure ? "SSL" : "STARTTLS"}, flexible TLS)`,
      port: primaryPort,
      secure: primarySecure,
      rejectUnauthorized: false,
    });
  }

  pushCandidate({
    label: `port ${primaryPort} (AUTH LOGIN)`,
    port: primaryPort,
    secure: primarySecure,
    rejectUnauthorized: false,
    authMethod: "LOGIN",
  });

  if (primaryPort !== 587) {
    pushCandidate({
      label: "port 587 (STARTTLS)",
      port: 587,
      secure: false,
      rejectUnauthorized: false,
    });
  }
  if (primaryPort !== 465) {
    pushCandidate({
      label: "port 465 (SSL)",
      port: 465,
      secure: true,
      rejectUnauthorized: false,
    });
  }
  if (primaryPort !== 2525 && (cfg.providerPreset === "brevo" || cfg.providerPreset === "custom")) {
    pushCandidate({
      label: "port 2525 (STARTTLS)",
      port: 2525,
      secure: false,
      rejectUnauthorized: false,
    });
  }

  return list;
}

async function createNodemailerTransport(cfg: SmtpConfig, candidate: TransportCandidate) {
  let nodemailerMod: {
    createTransport?: (...args: unknown[]) => any;
    default?: { createTransport?: (...args: unknown[]) => any };
  };
  try {
    nodemailerMod = (await import("nodemailer")) as unknown as typeof nodemailerMod;
  } catch {
    throw new Error(
      "SMTP email module (nodemailer) is not installed on the server. Run npm install to enable live emails."
    );
  }
  const createTransport = nodemailerMod.default?.createTransport || nodemailerMod.createTransport;
  if (typeof createTransport !== "function") {
    throw new Error("SMTP transport initializer is unavailable.");
  }

  const normalizedPass = normalizeSmtpPassword(cfg);
  return createTransport({
    host: cfg.host.trim(),
    port: candidate.port,
    secure: candidate.secure,
    ...(candidate.authMethod ? { authMethod: candidate.authMethod } : {}),
    auth: {
      user: cfg.username.trim(),
      pass: normalizedPass,
    },
    tls: {
      rejectUnauthorized: candidate.rejectUnauthorized,
      minVersion: "TLSv1.2",
    },
    connectionTimeout: 7_500,
    greetingTimeout: 7_500,
    socketTimeout: 14_000,
  });
}

function classifySmtpError(err: unknown): {
  rawMessage: string;
  isTimeoutOrSocket: boolean;
  isAuthError: boolean;
  isTlsError: boolean;
} {
  const rawMessage = err instanceof Error ? err.message : String(err || "SMTP error");
  const lower = rawMessage.toLowerCase();
  const code = String((err as { code?: string; responseCode?: number } | null)?.code || "").toLowerCase();
  const responseCode = Number((err as { responseCode?: number } | null)?.responseCode || 0);

  const isAuthError =
    responseCode === 535 ||
    responseCode === 534 ||
    code === "eauth" ||
    lower.includes("535") ||
    lower.includes("invalid login") ||
    lower.includes("authentication");

  const isTlsError =
    lower.includes("certificate") ||
    lower.includes("self signed") ||
    lower.includes("altnames") ||
    lower.includes("wrong version number");

  const isTimeoutOrSocket =
    code === "etimedout" ||
    code === "econnrefused" ||
    code === "ehostunreach" ||
    code === "enetunreach" ||
    code === "esocket" ||
    code === "econnreset" ||
    lower.includes("timeout") ||
    lower.includes("econnrefused") ||
    lower.includes("socket close");

  return { rawMessage, isTimeoutOrSocket, isAuthError, isTlsError };
}

function formatFriendlySmtpFailure(
  cfg: SmtpConfig,
  lastRawError: string,
  triedPorts: number[]
): string {
  const lower = lastRawError.toLowerCase();
  if (lower.includes("timeout") || lower.includes("econnrefused") || lower.includes("socket")) {
    const portList = Array.from(new Set(triedPorts)).join(", ");
    return (
      `${lastRawError} (tried ports: ${portList}). Cloud Run / AI Studio preview blocks outbound SMTP ports (25/465/587) — ` +
      `use "cPanel HTTPS (443)" (upload smtp-bridge.php to your cPanel) or "Brevo API (443)" / "Resend API (443)" to deliver over HTTPS.`
    );
  }
  if (lower.includes("535") || lower.includes("invalid login") || lower.includes("authentication")) {
    if (cfg.providerPreset === "gmail" || cfg.host.toLowerCase().includes("gmail")) {
      return (
        `${lastRawError}. For Gmail SMTP, enable 2-Step Verification and paste a 16-character Google App Password (not your regular Gmail password).`
      );
    }
    if (cfg.providerPreset === "cpanel") {
      return (
        `${lastRawError}. Verify your full webmail email address as Username and exact email mailbox password in cPanel -> Email Accounts.`
      );
    }
    return `${lastRawError}. Double-check SMTP username and password/API key.`;
  }
  return lastRawError;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtmlEmail(opts: {
  siteName: string;
  subject: string;
  body: string;
  trigger: SmtpEmailTrigger;
  orderId?: string | null;
  attachmentName?: string | null;
}): string {
  const triggerLabelMap: Record<SmtpEmailTrigger, string> = {
    digital_product_sent: "Digital Product Auto-Delivery",
    physical_order_confirmation: "Physical Order Confirmation",
    physical_order_update: "Physical Order Shipping Update",
    on_demand_confirmation: "On-Demand Order Confirmation",
    cyber_pack_sent: "Cyber Pack Delivery",
    admin_order_update: "Shop Order Update",
    test_email: "SMTP Live Verification",
  };
  const kicker = triggerLabelMap[opts.trigger] || "Shop Notification";
  const formattedBody = escapeHtml(opts.body).replace(/\n/g, "<br/>");

  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0B1221;color:#ffffff;padding:20px 24px;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#fbbf24;font-weight:700;">
          ${escapeHtml(kicker)}
        </div>
        <div style="font-size:20px;font-weight:700;margin-top:6px;">
          ${escapeHtml(opts.siteName)}
        </div>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 12px 0;font-size:18px;color:#0f172a;">${escapeHtml(opts.subject)}</h2>
        ${
          opts.orderId
            ? `<p style="margin:0 0 14px 0;font-size:12px;color:#64748b;font-family:monospace;">Order Ref: #${escapeHtml(
                opts.orderId.slice(-6).toUpperCase()
              )}</p>`
            : ""
        }
        <div style="font-size:14px;line-height:1.6;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;">
          ${formattedBody}
        </div>
        ${
          opts.attachmentName
            ? `<p style="margin:14px 0 0 0;font-size:13px;color:#047857;font-weight:600;">Attached Digital File: ${escapeHtml(
                opts.attachmentName
              )}</p>`
            : ""
        }
      </div>
      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Sent automatically by ${escapeHtml(opts.siteName)} · You can also view your order inside My Orders &amp; Shop Inbox.
      </div>
    </div>
  </body>
</html>`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyHttpApiConnection(cfg: SmtpConfig, started: number): Promise<{
  ok: boolean;
  status: SmtpConfig["lastHealthStatus"];
  message: string;
  latencyMs: number | null;
}> {
  const apiKey = cfg.password.trim();
  if (cfg.providerPreset === "cpanel_https") {
    const bridgeUrl = validateCpanelBridgeUrl(cfg.host);
    const resp = await fetchWithTimeout(bridgeUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Bridge-Key": apiKey,
      },
      body: JSON.stringify({ action: "ping" }),
    });
    const latencyMs = Math.max(1, Date.now() - started);
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      phpMail?: boolean;
      smtpMode?: string;
    } | null;
    if (!resp.ok || data?.ok === false) {
      return {
        ok: false,
        status: "error",
        message:
          data?.message ||
          `cPanel HTTPS Bridge returned HTTP ${resp.status}. Make sure smtp-bridge.php is uploaded and the Bridge Key matches.`,
        latencyMs,
      };
    }
    if (!data) {
      return {
        ok: false,
        status: "error",
        message: "Bridge URL did not return valid JSON from smtp-bridge.php. Check the URL.",
        latencyMs,
      };
    }
    return {
      ok: true,
      status: "connected",
      message:
        data.message ||
        (data.smtpMode === "smtp_auth"
          ? `Authenticated cPanel SMTP Bridge connected (Port 443 -> Local Exim Auth) in ${latencyMs} ms.`
          : `Connected to cPanel HTTPS Bridge (Port 443) in ${latencyMs} ms. Add your cPanel email password in smtp-bridge.php if emails don't arrive in Gmail.`),
      latencyMs,
    };
  }

  if (cfg.providerPreset === "brevo_api") {
    const resp = await fetchWithTimeout("https://api.brevo.com/v3/account", {
      method: "GET",
      headers: {
        Accept: "application/json",
        "api-key": apiKey,
      },
    });
    const latencyMs = Math.max(1, Date.now() - started);
    const data = (await resp.json().catch(() => null)) as { email?: string; message?: string } | null;
    if (!resp.ok) {
      return {
        ok: false,
        status: "error",
        message: data?.message || `Brevo API rejected key (HTTP ${resp.status}).`,
        latencyMs,
      };
    }
    return {
      ok: true,
      status: "connected",
      message: `Connected to Brevo HTTPS API (Port 443${data?.email ? ` · ${data.email}` : ""}) in ${latencyMs} ms.`,
      latencyMs,
    };
  }

  // resend_api
  const resp = await fetchWithTimeout("https://api.resend.com/domains", {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
  });
  const latencyMs = Math.max(1, Date.now() - started);
  const data = (await resp.json().catch(() => null)) as { message?: string } | null;
  if (resp.status === 401 || resp.status === 403) {
    return {
      ok: false,
      status: "error",
      message: data?.message || `Resend API key rejected (HTTP ${resp.status}).`,
      latencyMs,
    };
  }
  if (!resp.ok && resp.status !== 404) {
    return {
      ok: false,
      status: "error",
      message: data?.message || `Resend API error (HTTP ${resp.status}).`,
      latencyMs,
    };
  }
  return {
    ok: true,
    status: "connected",
    message: `Connected to Resend HTTPS API (Port 443) in ${latencyMs} ms. Ready to send live emails.`,
    latencyMs,
  };
}

export async function verifySmtpConnection(cfg: SmtpConfig): Promise<{
  ok: boolean;
  status: SmtpConfig["lastHealthStatus"];
  message: string;
  latencyMs: number | null;
}> {
  if (!cfg.enabled) {
    return {
      ok: false,
      status: "disabled",
      message: "Mail delivery is currently toggled OFF.",
      latencyMs: null,
    };
  }
  if (!hasCompleteSmtpCredentials(cfg)) {
    return {
      ok: false,
      status: "not_configured",
      message: isHttpMailApiPreset(cfg.providerPreset)
        ? "Missing API Key or From Email address."
        : "Missing SMTP Host, Port, Username, or Password.",
      latencyMs: null,
    };
  }

  const started = Date.now();
  if (isHttpMailApiPreset(cfg.providerPreset)) {
    try {
      return await verifyHttpApiConnection(cfg, started);
    } catch (err: unknown) {
      return {
        ok: false,
        status: "error",
        message: err instanceof Error ? err.message : "HTTPS mail API verification failed.",
        latencyMs: Math.max(1, Date.now() - started),
      };
    }
  }

  const candidates = buildTransportCandidates(cfg);
  const triedPorts: number[] = [];
  let lastErrorMsg = "SMTP handshake failed.";
  let authFailedOnWorkingSocket = false;

  for (const candidate of candidates) {
    triedPorts.push(candidate.port);
    try {
      const transporter = await createNodemailerTransport(cfg, candidate);
      await transporter.verify();
      const latencyMs = Math.max(1, Date.now() - started);
      const fallbackNote =
        candidate.port !== Number(cfg.port) ? ` [auto-fallback from port ${cfg.port}]` : "";
      return {
        ok: true,
        status: "connected",
        message: `Connected to ${cfg.host.trim()} via ${candidate.label}${fallbackNote} (${latencyMs} ms). Ready to deliver live emails.`,
        latencyMs,
      };
    } catch (err: unknown) {
      const info = classifySmtpError(err);
      lastErrorMsg = info.rawMessage;
      if (info.isAuthError) {
        authFailedOnWorkingSocket = true;
        // Try AUTH LOGIN fallback if available, otherwise stop spinning on port fallbacks
        if (candidate.authMethod === "LOGIN") {
          break;
        }
        continue;
      }
      if (!info.isTimeoutOrSocket && !info.isTlsError) {
        break;
      }
      if (authFailedOnWorkingSocket) break;
    }
  }

  const latencyMs = Math.max(1, Date.now() - started);
  return {
    ok: false,
    status: "error",
    message: formatFriendlySmtpFailure(cfg, lastErrorMsg, triedPorts),
    latencyMs,
  };
}

export interface QueuedSmtpJob {
  logId: string;
  toEmail: string;
  subject: string;
  body: string;
  trigger: SmtpEmailTrigger;
  orderId: string | null;
  attachmentName: string | null;
  attachmentPath: string | null;
  siteName: string;
  configSnapshot: SmtpConfig;
}

/**
 * Call inside withTransaction(db) to log an email dispatch immediately.
 * Returns a QueuedSmtpJob if live SMTP/Mail API is enabled & configured, which you must
 * pass to `deliverSmtpJob(job)` / `dispatchSmtpJobsInBackground([job])` right AFTER the transaction commits.
 */
export function recordSmtpLogInDb(
  db: LotteryDatabase,
  opts: {
    orderId?: string | null;
    userId?: string | null;
    username?: string | null;
    trigger: SmtpEmailTrigger;
    toEmail: string;
    subject: string;
    body: string;
    attachmentName?: string | null;
    attachmentPath?: string | null;
  }
): { log: SmtpEmailLogRecord; job: QueuedSmtpJob | null } {
  const cfg = ensureSmtpConfig(db);
  const nowIso = new Date().toISOString();
  const triggerOn = isSmtpTriggerEnabled(cfg, opts.trigger);
  const canSendLive = cfg.enabled && triggerOn && hasCompleteSmtpCredentials(cfg);

  const log: SmtpEmailLogRecord = {
    id: generateId("smtp"),
    orderId: opts.orderId || null,
    userId: opts.userId || null,
    username: opts.username || null,
    trigger: opts.trigger,
    toEmail: opts.toEmail,
    subject: opts.subject,
    bodyPreview: opts.body.slice(0, 260),
    attachmentName: opts.attachmentName || null,
    attachmentPath: opts.attachmentPath || null,
    status: canSendLive ? "sending" : "logged_only",
    providerMessageId: null,
    errorMessage: canSendLive
      ? null
      : !triggerOn
      ? "Trigger disabled in SMTP settings (logged locally)."
      : !cfg.enabled
      ? "SMTP disabled (logged in Shop Email History)."
      : "SMTP / Mail API credentials not configured yet (logged locally).",
    latencyMs: null,
    createdAt: nowIso,
    completedAt: canSendLive ? null : nowIso,
  };

  db.smtpLogs!.unshift(log);
  if (db.smtpLogs!.length > 250) {
    db.smtpLogs = db.smtpLogs!.slice(0, 250);
  }

  if (!canSendLive) {
    return { log, job: null };
  }

  return {
    log,
    job: {
      logId: log.id,
      toEmail: opts.toEmail,
      subject: opts.subject,
      body: opts.body,
      trigger: opts.trigger,
      orderId: opts.orderId || null,
      attachmentName: opts.attachmentName || null,
      attachmentPath: opts.attachmentPath || null,
      siteName: db.settings?.siteName || "Lottery Winner",
      configSnapshot: { ...cfg, triggers: { ...cfg.triggers } },
    },
  };
}

function readOptionalAttachmentBase64(job: QueuedSmtpJob): { filename: string; content: string } | null {
  if (!job.attachmentPath || !fs.existsSync(job.attachmentPath)) return null;
  try {
    const stat = fs.statSync(job.attachmentPath);
    if (!stat.isFile() || stat.size > MAX_HTTP_ATTACHMENT_BYTES) return null;
    const raw = fs.readFileSync(job.attachmentPath);
    return {
      filename: job.attachmentName || path.basename(job.attachmentPath) || "digital-file",
      content: raw.toString("base64"),
    };
  } catch {
    return null;
  }
}

async function sendViaHttpApi(
  job: QueuedSmtpJob,
  cfg: SmtpConfig,
  html: string
): Promise<{ messageId: string | null }> {
  const apiKey = cfg.password.trim();
  const fromEmail = (cfg.fromEmail || cfg.username).trim();
  const fromName = (cfg.fromName || job.siteName || "Store").replace(/"/g, "").trim();
  const replyToEmail = (cfg.replyToEmail || fromEmail).trim();
  const attachment = readOptionalAttachmentBase64(job);

  if (cfg.providerPreset === "cpanel_https") {
    const bridgeUrl = validateCpanelBridgeUrl(cfg.host);
    const payload = {
      action: "send",
      fromName,
      fromEmail,
      replyTo: replyToEmail || fromEmail,
      to: job.toEmail,
      subject: job.subject,
      text: job.body,
      html,
      attachments: attachment
        ? [{ filename: attachment.filename, contentBase64: attachment.content }]
        : [],
    };
    const resp = await fetchWithTimeout(bridgeUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Bridge-Key": apiKey,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      messageId?: string;
      message?: string;
    } | null;
    if (!resp.ok || data?.ok === false) {
      throw new Error(
        data?.message || `cPanel HTTPS Bridge send failed (HTTP ${resp.status}).`
      );
    }
    return { messageId: data?.messageId || null };
  }

  if (cfg.providerPreset === "brevo_api") {
    const payload: Record<string, unknown> = {
      sender: { name: fromName, email: fromEmail },
      to: [{ email: job.toEmail }],
      ...(replyToEmail ? { replyTo: { email: replyToEmail } } : {}),
      subject: job.subject,
      htmlContent: html,
      textContent: job.body,
      ...(attachment ? { attachment: [{ name: attachment.filename, content: attachment.content }] } : {}),
    };

    const resp = await fetchWithTimeout("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => null)) as { messageId?: string; message?: string } | null;
    if (!resp.ok) {
      throw new Error(data?.message || `Brevo HTTPS send failed (HTTP ${resp.status}).`);
    }
    return { messageId: data?.messageId || null };
  }

  // resend_api
  const fromHeader = fromName ? `${fromName} <${fromEmail}>` : fromEmail;
  const payload: Record<string, unknown> = {
    from: fromHeader,
    to: [job.toEmail],
    ...(replyToEmail ? { reply_to: replyToEmail } : {}),
    subject: job.subject,
    html,
    text: job.body,
    ...(attachment ? { attachments: [{ filename: attachment.filename, content: attachment.content }] } : {}),
  };

  const resp = await fetchWithTimeout("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!resp.ok) {
    throw new Error(data?.message || `Resend HTTPS send failed (HTTP ${resp.status}).`);
  }
  return { messageId: data?.id || null };
}

async function sendViaNodemailerWithFallback(
  job: QueuedSmtpJob,
  cfg: SmtpConfig,
  html: string
): Promise<{ messageId: string | null }> {
  const fromEmail = (cfg.fromEmail || cfg.username).trim();
  const fromHeader = cfg.fromName
    ? `"${cfg.fromName.replace(/"/g, "")}" <${fromEmail}>`
    : fromEmail;

  const attachments: Array<{ filename: string; path: string }> = [];
  if (job.attachmentPath && fs.existsSync(job.attachmentPath)) {
    attachments.push({
      filename: job.attachmentName || "digital-file",
      path: job.attachmentPath,
    });
  }

  const candidates = buildTransportCandidates(cfg);
  const triedPorts: number[] = [];
  let lastRawError = "SMTP send failed.";

  for (const candidate of candidates) {
    triedPorts.push(candidate.port);
    try {
      const transporter = await createNodemailerTransport(cfg, candidate);
      const info = await transporter.sendMail({
        from: fromHeader,
        to: job.toEmail,
        replyTo: cfg.replyToEmail || fromEmail,
        subject: job.subject,
        text: job.body,
        html,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      return { messageId: info?.messageId || null };
    } catch (err: unknown) {
      const classified = classifySmtpError(err);
      lastRawError = classified.rawMessage;
      if (classified.isAuthError) {
        if (candidate.authMethod === "LOGIN") break;
        continue;
      }
      if (!classified.isTimeoutOrSocket && !classified.isTlsError) {
        break;
      }
    }
  }

  throw new Error(formatFriendlySmtpFailure(cfg, lastRawError, triedPorts));
}

/**
 * Executes a real nodemailer SMTP or Port-443 HTTPS Mail API send for a queued log job
 * and persists final status (sent / failed), messageId, and latency back to the DB.
 */
export async function deliverSmtpJob(job: QueuedSmtpJob): Promise<{
  ok: boolean;
  messageId: string | null;
  errorMessage: string | null;
  latencyMs: number;
}> {
  const cfg = job.configSnapshot;
  const started = Date.now();
  activeSmtpLogIds.add(job.logId);

  try {
    const html = buildHtmlEmail({
      siteName: job.siteName,
      subject: job.subject,
      body: job.body,
      trigger: job.trigger,
      orderId: job.orderId,
      attachmentName: job.attachmentName,
    });

    const result = isHttpMailApiPreset(cfg.providerPreset)
      ? await sendViaHttpApi(job, cfg, html)
      : await sendViaNodemailerWithFallback(job, cfg, html);

    const latencyMs = Math.max(1, Date.now() - started);
    const nowIso = new Date().toISOString();

    await withTransaction((db) => {
      const liveCfg = ensureSmtpConfig(db);
      liveCfg.lastHealthStatus = "connected";
      liveCfg.lastHealthLatencyMs = latencyMs;
      liveCfg.lastHealthMessage = `Delivered to ${job.toEmail} (${latencyMs} ms)`;
      liveCfg.lastCheckedAt = nowIso;

      const rec = (db.smtpLogs || []).find((l) => l.id === job.logId);
      if (rec) {
        rec.status = "sent";
        rec.providerMessageId = result.messageId || null;
        rec.errorMessage = null;
        rec.latencyMs = latencyMs;
        rec.completedAt = nowIso;
      }
    });

    return { ok: true, messageId: result.messageId || null, errorMessage: null, latencyMs };
  } catch (err: unknown) {
    const latencyMs = Math.max(1, Date.now() - started);
    const errorMessage = err instanceof Error ? err.message : "SMTP send failed.";
    const nowIso = new Date().toISOString();

    await withTransaction((db) => {
      const liveCfg = ensureSmtpConfig(db);
      liveCfg.lastHealthStatus = "error";
      liveCfg.lastHealthLatencyMs = latencyMs;
      liveCfg.lastHealthMessage = errorMessage;
      liveCfg.lastCheckedAt = nowIso;

      const rec = (db.smtpLogs || []).find((l) => l.id === job.logId);
      if (rec) {
        rec.status = "failed";
        rec.errorMessage = errorMessage;
        rec.latencyMs = latencyMs;
        rec.completedAt = nowIso;
      }
    });

    return { ok: false, messageId: null, errorMessage, latencyMs };
  } finally {
    activeSmtpLogIds.delete(job.logId);
  }
}

export function dispatchSmtpJobsInBackground(jobs: QueuedSmtpJob[]) {
  for (const job of jobs) {
    void deliverSmtpJob(job).catch((err) => {
      console.error("[SMTP Async Delivery Error]", err);
    });
  }
}
