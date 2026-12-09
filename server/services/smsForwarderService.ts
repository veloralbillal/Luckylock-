import crypto from "crypto";
import { getDbSnapshot, withTransaction } from "../db";
import { sendChatEventToUsers } from "../realtime/chatHub";
import { generateId, sanitizeText } from "../security";
import type {
  AgentSmsDeviceRecord,
  AgentSmsForwarderConfig,
  DistrictAgent,
  LotteryDatabase,
  Payment,
  SmsDeviceRecord,
  SmsForwarderConfig,
  SmsLogRecord,
} from "../types";
import { issueTicketsForPurchase } from "./lotteryService";
import { creditDepositReferralCommission } from "./referralService";

let activeRemoteSyncPromise: Promise<{
  syncedCount: number;
  matchedCount: number;
  status: "ok" | "error" | "skipped";
  message: string;
  lastCheckedAt?: string;
}> | null = null;
let lastRemoteCheckedAt: string | null = null;

export function getLastRemoteCheckedAt(): string | null {
  return lastRemoteCheckedAt;
}

export function notifyStaffSmsUpdated(
  db: LotteryDatabase,
  detail: {
    syncedCount?: number;
    matchedCount?: number;
    sender?: string;
    device?: string;
    matchedOrderId?: string | null;
    matchedUserIds?: string[];
  }
): void {
  try {
    const staffIds = (db.users || [])
      .filter((u) => u.role === "admin" || u.role === "moderator")
      .map((u) => u.id);
    if (staffIds.length > 0) {
      sendChatEventToUsers(staffIds, "sms:updated", {
        ...detail,
        at: new Date().toISOString(),
      });
    }
    if (detail.matchedUserIds && detail.matchedUserIds.length > 0) {
      sendChatEventToUsers(detail.matchedUserIds, "notification:new", {
        title: "Payment Verified Automatically",
        message: "Your payment has been matched via SMS Forwarder.",
        type: "success",
      });
      sendChatEventToUsers(detail.matchedUserIds, "shop:orders_updated", {
        at: new Date().toISOString(),
      });
    }
  } catch {
    // Ignore non-critical WS broadcast errors
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .trim();
}

function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

export function isValidRemoteSmsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function upsertSmsDeviceInTransaction(
  dbState: LotteryDatabase,
  params: {
    device: string;
    sender: string;
    message: string;
    seenAt: string;
    source: "direct" | "remote_sync";
  }
): void {
  if (!dbState.smsForwarderConfig) return;
  if (!Array.isArray(dbState.smsForwarderConfig.devices)) {
    dbState.smsForwarderConfig.devices = [];
  }
  const deviceName = sanitizeText(params.device || "Android Device", 80) || "Android Device";
  const existing = dbState.smsForwarderConfig.devices.find(
    (d) => d.device.toLowerCase() === deviceName.toLowerCase()
  );
  if (existing) {
    existing.smsCount = (existing.smsCount || 0) + 1;
    existing.lastSender = params.sender;
    existing.lastMessage = params.message.slice(0, 200);
    existing.lastSeenAt = params.seenAt;
    existing.source = params.source;
  } else {
    dbState.smsForwarderConfig.devices.unshift({
      device: deviceName,
      lastSender: params.sender,
      lastMessage: params.message.slice(0, 200),
      lastSeenAt: params.seenAt,
      smsCount: 1,
      source: params.source,
    });
  }
  dbState.smsForwarderConfig.devices.sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
  );
  if (dbState.smsForwarderConfig.devices.length > 50) {
    dbState.smsForwarderConfig.devices = dbState.smsForwarderConfig.devices.slice(0, 50);
  }
}

export function buildSmsDeviceList(db: LotteryDatabase): SmsDeviceRecord[] {
  const map = new Map<string, SmsDeviceRecord>();
  const storedDevices = db.smsForwarderConfig?.devices || [];
  for (const dev of storedDevices) {
    const key = dev.device.trim().toLowerCase();
    if (!key) continue;
    map.set(key, { ...dev });
  }

  for (const log of db.smsLogs || []) {
    const devName = (log.device || "Android Device").trim();
    const key = devName.toLowerCase();
    const logTime = log.createdAt || log.receivedAt || new Date().toISOString();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        device: devName,
        lastSender: log.sender,
        lastMessage: log.message.slice(0, 200),
        lastSeenAt: logTime,
        smsCount: 1,
        source: log.source || "direct",
      });
    } else if (!storedDevices.some((d) => d.device.trim().toLowerCase() === key)) {
      existing.smsCount += 1;
      if (new Date(logTime).getTime() > new Date(existing.lastSeenAt).getTime()) {
        existing.lastSeenAt = logTime;
        existing.lastSender = log.sender;
        existing.lastMessage = log.message.slice(0, 200);
        existing.source = log.source || existing.source;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
  );
}

export function tryAutoMatchSmsInTransaction(
  dbState: LotteryDatabase,
  params: {
    sender: string;
    message: string;
    timeoutSeconds: number;
  }
): { matchedOrderId: string | null; matchedAction: string | null; matchedUserId?: string | null } {
  const { sender, message, timeoutSeconds } = params;
  const now = Date.now();
  const timeoutMs = (timeoutSeconds || 300) * 1000;
  const upperMsg = message.toUpperCase();
  const words = upperMsg
    .replace(/[^A-Z0-9]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && w.length <= 25);
  const amountMatches = message.match(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g) || [];
  const amounts = amountMatches
    .map((v) => Number(v.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (!Array.isArray(dbState.payments)) dbState.payments = [];
  if (!Array.isArray(dbState.shopOrders)) dbState.shopOrders = [];

  for (const pay of dbState.payments) {
    if (pay.status !== "pending") continue;
    const payTime = new Date(pay.createdAt || "").getTime();
    const isRecent = !Number.isNaN(payTime) ? now - payTime <= timeoutMs : true;

    const cleanTrx = (pay.trxId || "").trim().toUpperCase();
    const matchTrx =
      cleanTrx.length >= 4 && (words.includes(cleanTrx) || upperMsg.includes(cleanTrx));
    const matchAmount = amounts.includes(pay.amount);
    const cleanPhone = (pay.senderNumber || "").replace(/[^0-9]/g, "");
    const matchPhone = cleanPhone.length >= 6 && message.includes(cleanPhone);

    if (matchTrx || (matchAmount && matchPhone && isRecent)) {
      pay.status = "approved";
      pay.verifiedAt = new Date().toISOString();
      pay.verificationNote = `Auto-matched via SMS from ${sender}: ${message.substring(0, 80)}`;

      const user = dbState.users.find((u) => u.id === pay.userId);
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
          description: `${pay.gateway} deposit auto-verified via SMS Forwarder (TrxID: ${pay.trxId})`,
          createdAt: new Date().toISOString(),
        });

        dbState.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Deposit Approved Automatically",
          message: `Your ${pay.gateway} deposit of ${pay.amount} Taka has been verified automatically via SMS and credited to your wallet.`,
          type: "success",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      return {
        matchedOrderId: pay.id,
        matchedAction: "auto_approved_deposit",
        matchedUserId: pay.userId,
      };
    }
  }

  for (const ord of dbState.shopOrders) {
    if (ord.paymentStatus !== "pending_verification") continue;
    const ordTime = new Date(ord.createdAt || "").getTime();
    const isRecent = !Number.isNaN(ordTime) ? now - ordTime <= timeoutMs : true;

    const cleanTrx = (ord.trxId || "").trim().toUpperCase();
    const matchTrx =
      cleanTrx.length >= 4 && (words.includes(cleanTrx) || upperMsg.includes(cleanTrx));
    const matchAmount = amounts.includes(ord.amount);
    const cleanPhone = (ord.senderNumber || "").replace(/[^0-9]/g, "");
    const matchPhone = cleanPhone.length >= 6 && message.includes(cleanPhone);

    if (matchTrx || (matchAmount && matchPhone && isRecent)) {
      ord.paymentStatus = "paid";
      ord.fulfillmentStatus = ord.deliveryMode === "auto_email" ? "auto_delivered" : "confirmed";
      ord.updatedAt = new Date().toISOString();

      const user = dbState.users.find((u) => u.id === ord.userId);
      if (user) {
        dbState.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Shop Payment Verified Automatically",
          message: `Payment for your order "${ord.itemTitle}" has been verified automatically via SMS.`,
          type: "success",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      return {
        matchedOrderId: ord.id,
        matchedAction: "auto_approved_shop_order",
        matchedUserId: ord.userId,
      };
    }
  }

  return { matchedOrderId: null, matchedAction: null, matchedUserId: null };
}

export function tryMatchExistingSmsForPaymentInTransaction(
  dbState: LotteryDatabase,
  paymentId: string
): boolean {
  const config = dbState.smsForwarderConfig;
  if (!config?.enabled || !config?.autoMatchOrders) return false;

  const pay = (dbState.payments || []).find((p) => p.id === paymentId);
  if (!pay || pay.status !== "pending") return false;

  const now = Date.now();
  const timeoutMs = (config.matchTimeoutSeconds || 300) * 1000;
  const cleanTrx = (pay.trxId || "").trim().toUpperCase();
  const cleanPhone = (pay.senderNumber || "").replace(/[^0-9]/g, "");

  for (const log of dbState.smsLogs || []) {
    if (log.matchedOrderId) continue;
    const logTime = new Date(log.createdAt || log.receivedAt || "").getTime();
    if (!Number.isNaN(logTime) && now - logTime > timeoutMs) continue;

    const upperMsg = log.message.toUpperCase();
    const words = upperMsg
      .replace(/[^A-Z0-9]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && w.length <= 25);
    const amountMatches = log.message.match(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g) || [];
    const amounts = amountMatches
      .map((v) => Number(v.replace(/,/g, "")))
      .filter((n) => Number.isFinite(n) && n > 0);

    const matchTrx =
      cleanTrx.length >= 4 && (words.includes(cleanTrx) || upperMsg.includes(cleanTrx));
    const matchAmount = amounts.includes(pay.amount);
    const matchPhone = cleanPhone.length >= 6 && log.message.includes(cleanPhone);

    if (matchTrx || (matchAmount && matchPhone)) {
      pay.status = "approved";
      pay.verifiedAt = new Date().toISOString();
      pay.verificationNote = `Auto-matched via SMS from ${log.sender}: ${log.message.substring(0, 80)}`;
      log.matchedOrderId = pay.id;
      log.matchedAction = "auto_approved_deposit";

      const user = dbState.users.find((u) => u.id === pay.userId);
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
          description: `${pay.gateway} deposit auto-verified via SMS Forwarder (TrxID: ${pay.trxId})`,
          createdAt: new Date().toISOString(),
        });

        dbState.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Deposit Approved Automatically",
          message: `Your ${pay.gateway} deposit of ${pay.amount} Taka has been verified automatically via SMS and credited to your wallet.`,
          type: "success",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      return true;
    }
  }
  return false;
}

export function tryMatchExistingSmsForShopOrderInTransaction(
  dbState: LotteryDatabase,
  orderId: string
): boolean {
  const config = dbState.smsForwarderConfig;
  if (!config?.enabled || !config?.autoMatchOrders) return false;

  const ord = (dbState.shopOrders || []).find((o) => o.id === orderId);
  if (!ord || ord.paymentStatus !== "pending_verification") return false;

  const now = Date.now();
  const timeoutMs = (config.matchTimeoutSeconds || 300) * 1000;
  const cleanTrx = (ord.trxId || "").trim().toUpperCase();
  const cleanPhone = (ord.senderNumber || "").replace(/[^0-9]/g, "");

  for (const log of dbState.smsLogs || []) {
    if (log.matchedOrderId) continue;
    const logTime = new Date(log.createdAt || log.receivedAt || "").getTime();
    if (!Number.isNaN(logTime) && now - logTime > timeoutMs) continue;

    const upperMsg = log.message.toUpperCase();
    const words = upperMsg
      .replace(/[^A-Z0-9]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && w.length <= 25);
    const amountMatches = log.message.match(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g) || [];
    const amounts = amountMatches
      .map((v) => Number(v.replace(/,/g, "")))
      .filter((n) => Number.isFinite(n) && n > 0);

    const matchTrx =
      cleanTrx.length >= 4 && (words.includes(cleanTrx) || upperMsg.includes(cleanTrx));
    const matchAmount = amounts.includes(ord.amount);
    const matchPhone = cleanPhone.length >= 6 && log.message.includes(cleanPhone);

    if (matchTrx || (matchAmount && matchPhone)) {
      ord.paymentStatus = "paid";
      ord.fulfillmentStatus = ord.deliveryMode === "auto_email" ? "auto_delivered" : "confirmed";
      ord.updatedAt = new Date().toISOString();
      log.matchedOrderId = ord.id;
      log.matchedAction = "auto_approved_shop_order";

      const user = dbState.users.find((u) => u.id === ord.userId);
      if (user) {
        dbState.notifications.unshift({
          id: generateId("notif"),
          userId: user.id,
          title: "Shop Payment Verified Automatically",
          message: `Payment for your order "${ord.itemTitle}" has been verified automatically via SMS.`,
          type: "success",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      return true;
    }
  }
  return false;
}

interface ParsedRemoteSmsRow {
  receivedAt: string;
  sender: string;
  device: string;
  message: string;
}

function parseRemoteSmsResponse(bodyText: string): ParsedRemoteSmsRow[] {
  const trimmed = bodyText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const json = JSON.parse(trimmed);
      const arr = Array.isArray(json)
        ? json
        : Array.isArray(json?.logs)
          ? json.logs
          : Array.isArray(json?.data)
            ? json.data
            : [];
      return arr
        .filter((item: any) => item && (item.message || item.msg || item.text))
        .map((item: any) => ({
          receivedAt: sanitizeText(String(item.received_at || item.receivedAt || item.time || ""), 60),
          sender: sanitizeText(String(item.sender || item.from || "SMS"), 50),
          device: sanitizeText(String(item.device || item.device_name || "Remote Device"), 80),
          message: String(item.message || item.msg || item.text || "").trim(),
        }));
    } catch {
      // Fall through to HTML parsing
    }
  }

  const rows: ParsedRemoteSmsRow[] = [];
  const trMatches = bodyText.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const tr of trMatches) {
    const rowHtml = tr[1];
    if (/<th\b/i.test(rowHtml)) continue;
    const tds = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      stripHtmlTags(m[1])
    );
    if (tds.length >= 4) {
      const [receivedAt, sender, device, ...rest] = tds;
      const message = rest.join(" ").trim();
      if (message) {
        rows.push({
          receivedAt: sanitizeText(receivedAt, 60) || new Date().toISOString(),
          sender: sanitizeText(sender || "SMS", 50) || "SMS",
          device: sanitizeText(device || "Remote Device", 80) || "Remote Device",
          message,
        });
      }
    }
  }
  return rows;
}

export function buildSmsSignature(row: {
  receivedAt: string;
  sender: string;
  device: string;
  message: string;
}): string {
  return `${row.receivedAt.trim()}|${row.sender.trim().toLowerCase()}|${row.device.trim().toLowerCase()}|${row.message.trim()}`;
}

export function buildSmsOccurrenceSignatures<
  T extends { receivedAt: string; sender: string; device: string; message: string }
>(rows: T[]): Array<{ row: T; sig: string }> {
  const counts = new Map<string, number>();
  const out: Array<{ row: T; sig: string }> = [];
  for (const r of rows) {
    const base = buildSmsSignature(r);
    const nextCount = (counts.get(base) || 0) + 1;
    counts.set(base, nextCount);
    const sig = nextCount === 1 ? base : `${base}##${nextCount}`;
    out.push({ row: r, sig });
  }
  return out;
}

function appendCacheBuster(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.searchParams.set("_rt", String(Date.now()));
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

export async function syncRemoteSmsViewLogs(force = false): Promise<{
  syncedCount: number;
  matchedCount: number;
  status: "ok" | "error" | "skipped";
  message: string;
  lastCheckedAt?: string;
}> {
  if (activeRemoteSyncPromise) return activeRemoteSyncPromise;

  activeRemoteSyncPromise = (async () => {
    try {
      const snap = getDbSnapshot();
      const cfg: SmsForwarderConfig | undefined = snap.smsForwarderConfig;
      if (!cfg || !cfg.enabled) {
        return {
          syncedCount: 0,
          matchedCount: 0,
          status: "skipped",
          message: "SMS Forwarder disabled",
          lastCheckedAt: lastRemoteCheckedAt || undefined,
        };
      }
      if (!force && cfg.remoteSyncEnabled === false) {
        return {
          syncedCount: 0,
          matchedCount: 0,
          status: "skipped",
          message: "Remote sync paused",
          lastCheckedAt: lastRemoteCheckedAt || undefined,
        };
      }
      const remoteUrl = (cfg.remoteViewUrl || "").trim();
      if (!remoteUrl) {
        return {
          syncedCount: 0,
          matchedCount: 0,
          status: "skipped",
          message: "No remote PHP view URL set",
          lastCheckedAt: lastRemoteCheckedAt || undefined,
        };
      }
      if (!isValidRemoteSmsUrl(remoteUrl)) {
        await withTransaction((dbState) => {
          if (dbState.smsForwarderConfig) {
            dbState.smsForwarderConfig.lastSyncStatus = "error";
            dbState.smsForwarderConfig.lastSyncMessage = "Invalid or private remote URL blocked.";
          }
        });
        return { syncedCount: 0, matchedCount: 0, status: "error", message: "Invalid remote PHP URL" };
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let text = "";
      try {
        const resp = await fetch(appendCacheBuster(remoteUrl), {
          method: "GET",
          cache: "no-store",
          headers: {
            Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
            "Cache-Control": "no-cache, no-store, max-age=0",
            Pragma: "no-cache",
          },
          signal: controller.signal,
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} from remote PHP endpoint`);
        }
        text = await resp.text();
      } finally {
        clearTimeout(timer);
      }

      if (text.trim() === "Wrong key") {
        throw new Error("Remote PHP endpoint rejected key (Wrong key)");
      }

      lastRemoteCheckedAt = new Date().toISOString();
      const parsedRows = parseRemoteSmsResponse(text);
      // Remote sms-view.php returns newest first; process oldest-to-newest so unshift keeps newest at index 0
      const chronological = [...parsedRows].reverse();

      const existingChrono = [...(snap.smsLogs || [])].reverse();
      const existingSigSet = new Set(buildSmsOccurrenceSignatures(existingChrono).map((x) => x.sig));
      const deletedSigSet = new Set(cfg.deletedSmsSignatures || []);
      const incomingWithSigs = buildSmsOccurrenceSignatures(chronological);
      const pendingNewRows = incomingWithSigs.filter(
        (x) => !existingSigSet.has(x.sig) && !deletedSigSet.has(x.sig)
      );

      const lastSyncedTs = cfg.lastSyncedAt ? new Date(cfg.lastSyncedAt).getTime() : 0;
      const shouldPersistIdleHeartbeat =
        cfg.lastSyncStatus !== "ok" ||
        force ||
        !lastSyncedTs ||
        Date.now() - lastSyncedTs >= 60_000;

      if (pendingNewRows.length === 0 && !shouldPersistIdleHeartbeat) {
        return {
          syncedCount: 0,
          matchedCount: 0,
          status: "ok",
          message: `Live (${parsedRows.length} logs on remote)`,
          lastCheckedAt: lastRemoteCheckedAt,
        };
      }

      const result = await withTransaction((dbState) => {
        if (!Array.isArray(dbState.smsLogs)) dbState.smsLogs = [];
        const dbChrono = [...dbState.smsLogs].reverse();
        const existingSignatures = new Set(
          buildSmsOccurrenceSignatures(dbChrono).map((x) => x.sig)
        );
        const deletedSignatures = new Set(
          dbState.smsForwarderConfig?.deletedSmsSignatures || []
        );

        let syncedCount = 0;
        let matchedCount = 0;
        const matchedUserIds: string[] = [];

        for (const { row, sig } of incomingWithSigs) {
          if (existingSignatures.has(sig) || deletedSignatures.has(sig)) continue;
          existingSignatures.add(sig);

          let matchedOrderId: string | null = null;
          let matchedAction: string | null = null;

          if (dbState.smsForwarderConfig?.autoMatchOrders) {
            const matchRes = tryAutoMatchSmsInTransaction(dbState, {
              sender: row.sender,
              message: row.message,
              timeoutSeconds: dbState.smsForwarderConfig.matchTimeoutSeconds || 300,
            });
            matchedOrderId = matchRes.matchedOrderId;
            matchedAction = matchRes.matchedAction;
            if (matchedOrderId) matchedCount += 1;
            if (matchRes.matchedUserId) matchedUserIds.push(matchRes.matchedUserId);
          }

          const newLog: SmsLogRecord = {
            id: generateId("sms"),
            receivedAt: row.receivedAt,
            sender: row.sender,
            device: row.device,
            message: row.message,
            source: "remote_sync",
            matchedOrderId,
            matchedAction,
            createdAt: new Date().toISOString(),
          };
          dbState.smsLogs.unshift(newLog);
          upsertSmsDeviceInTransaction(dbState, {
            device: row.device,
            sender: row.sender,
            message: row.message,
            seenAt: row.receivedAt || newLog.createdAt,
            source: "remote_sync",
          });
          syncedCount += 1;
        }

        if (dbState.smsLogs.length > 5000) {
          dbState.smsLogs = dbState.smsLogs.slice(0, 5000);
        }

        if (dbState.smsForwarderConfig) {
          dbState.smsForwarderConfig.lastSyncedAt = lastRemoteCheckedAt || new Date().toISOString();
          dbState.smsForwarderConfig.lastSyncStatus = "ok";
          dbState.smsForwarderConfig.lastSyncMessage =
            syncedCount > 0
              ? `Synced ${syncedCount} new SMS from remote PHP (${parsedRows.length} total on remote)`
              : `Connected (${parsedRows.length} SMS on remote, all up to date)`;
        }

        return {
          syncedCount,
          matchedCount,
          matchedUserIds,
          totalRemote: parsedRows.length,
          dbSnapshot: dbState,
        };
      });

      if (result.syncedCount > 0 || result.matchedCount > 0) {
        notifyStaffSmsUpdated(result.dbSnapshot, {
          syncedCount: result.syncedCount,
          matchedCount: result.matchedCount,
          matchedUserIds: result.matchedUserIds,
        });
      }

      return {
        syncedCount: result.syncedCount,
        matchedCount: result.matchedCount,
        status: "ok",
        message:
          result.syncedCount > 0
            ? `Fetched ${result.syncedCount} new SMS from remote PHP`
            : `Remote PHP connected (${result.totalRemote} logs)`,
        lastCheckedAt: lastRemoteCheckedAt,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Remote SMS sync failed";
      lastRemoteCheckedAt = new Date().toISOString();
      try {
        await withTransaction((dbState) => {
          if (dbState.smsForwarderConfig) {
            dbState.smsForwarderConfig.lastSyncedAt = lastRemoteCheckedAt;
            dbState.smsForwarderConfig.lastSyncStatus = "error";
            dbState.smsForwarderConfig.lastSyncMessage = errMsg;
          }
        });
      } catch {
        // Ignore secondary write error
      }
      return {
        syncedCount: 0,
        matchedCount: 0,
        status: "error",
        message: errMsg,
        lastCheckedAt: lastRemoteCheckedAt,
      };
    } finally {
      activeRemoteSyncPromise = null;
    }
  })();

  return activeRemoteSyncPromise;
}

export const AGENT_MOBILE_BRANDS = [
  "Auto-Detect",
  "Samsung",
  "Xiaomi / Redmi",
  "Vivo",
  "Oppo",
  "Realme",
  "OnePlus",
  "Tecno",
  "Infinix",
  "Motorola",
  "Google Pixel",
  "Nokia",
  "Walton",
  "Symphony",
  "Honor",
  "Huawei",
  "Apple iPhone",
  "Other",
] as const;

export function timingSafeEqualSmsKey(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateAgentSmsRandomKey(
  existingAgentKeys: string[] = [],
  adminKey = ""
): string {
  const blocked = new Set<string>(existingAgentKeys.filter(Boolean));
  if (adminKey) blocked.add(adminKey);

  for (let i = 0; i < 16; i += 1) {
    const candidate = `agk_${crypto.randomBytes(24).toString("base64url")}`;
    if (!blocked.has(candidate)) {
      return candidate;
    }
  }
  return `agk_${crypto.randomBytes(32).toString("base64url")}`;
}

export function ensureAgentSmsConfigInTransaction(
  dbState: LotteryDatabase,
  agent: DistrictAgent
): AgentSmsForwarderConfig {
  if (!Array.isArray(dbState.agentSmsConfigs)) {
    dbState.agentSmsConfigs = [];
  }
  const existing = dbState.agentSmsConfigs.find((c) => c.agentId === agent.id);
  if (existing) {
    if (!existing.secretKey) {
      existing.secretKey = generateAgentSmsRandomKey(
        dbState.agentSmsConfigs.map((c) => c.secretKey),
        dbState.smsForwarderConfig?.secretKey || ""
      );
      existing.updatedAt = new Date().toISOString();
    }
    if (!Array.isArray(existing.devices)) existing.devices = [];
    if (!existing.mobileBrand) existing.mobileBrand = "Auto-Detect";
    if (!existing.simLabel) existing.simLabel = "SIM 1";
    existing.agentUsername = agent.username;
    return existing;
  }

  const now = new Date().toISOString();
  const created: AgentSmsForwarderConfig = {
    agentId: agent.id,
    agentUsername: agent.username,
    enabled: true,
    secretKey: generateAgentSmsRandomKey(
      dbState.agentSmsConfigs.map((c) => c.secretKey),
      dbState.smsForwarderConfig?.secretKey || ""
    ),
    mobileBrand: "Auto-Detect",
    deviceModel: "",
    simLabel: "SIM 1",
    autoMatchOrders: true,
    matchTimeoutSeconds: 300,
    devices: [],
    lastConnectedAt: null,
    lastConnectedDevice: null,
    updatedAt: now,
  };
  dbState.agentSmsConfigs.push(created);
  return created;
}

export function normalizeMobileBrandName(raw: string): string {
  const v = (raw || "").trim().toLowerCase();
  if (!v || v === "auto" || v === "auto-detect") return "";
  if (/(samsung|galaxy|\bsm-[a-z0-9])/i.test(v)) return "Samsung";
  if (/(xiaomi|redmi|poco|mi\s*\d|\bm2\d{3}|\b2[2-6]\d{4})/i.test(v)) return "Xiaomi / Redmi";
  if (/(vivo|iqoo|\bv2\d{3})/i.test(v)) return "Vivo";
  if (/(oppo|\bcph\d{4}|\breno)/i.test(v)) return "Oppo";
  if (/(realme|\brmx\d{4}|narzo)/i.test(v)) return "Realme";
  if (/(oneplus|\bcph2|\ble2\d{3}|\bnord)/i.test(v)) return "OnePlus";
  if (/tecno|spark|camon|pova/i.test(v)) return "Tecno";
  if (/infinix|hot\s*\d|note\s*\d|zero/i.test(v)) return "Infinix";
  if (/moto|motorola/i.test(v)) return "Motorola";
  if (/pixel/i.test(v)) return "Google Pixel";
  if (/nokia/i.test(v)) return "Nokia";
  if (/walton|primo/i.test(v)) return "Walton";
  if (/symphony/i.test(v)) return "Symphony";
  if (/honor/i.test(v)) return "Honor";
  if (/huawei/i.test(v)) return "Huawei";
  if (/iphone|ipad|apple|ios/i.test(v)) return "Apple iPhone";
  const matchedKnown = AGENT_MOBILE_BRANDS.find(
    (b) => b !== "Auto-Detect" && b.toLowerCase() === v
  );
  if (matchedKnown) return matchedKnown;
  return sanitizeText(raw, 40);
}

export function detectMobileBrandAndModel(params: {
  body: Record<string, unknown>;
  query: Record<string, unknown>;
  userAgent: string;
  fallbackBrand?: string;
  fallbackModel?: string;
  simLabel?: string;
}): {
  mobileBrand: string;
  deviceModel: string;
  device: string;
  detectedFromRequest: boolean;
} {
  const { body, query, userAgent, fallbackBrand, fallbackModel, simLabel } = params;

  const rawExplicitBrand = sanitizeText(
    String(
      body.brand ??
        body.mobile_brand ??
        body.mobileBrand ??
        body.device_brand ??
        body.deviceBrand ??
        body.manufacturer ??
        body.oem ??
        query.brand ??
        query.mobile_brand ??
        query.device_brand ??
        ""
    ),
    60
  );

  const rawExplicitDevice = sanitizeText(
    String(
      body.device ??
        body.device_name ??
        body.deviceName ??
        body.device_id ??
        body.model ??
        body.device_model ??
        body.deviceModel ??
        query.device ??
        query.model ??
        ""
    ),
    80
  );

  const rawModel = sanitizeText(
    String(body.model ?? body.device_model ?? body.deviceModel ?? query.model ?? ""),
    60
  );

  let inferredModel = rawModel;
  if (!inferredModel && userAgent) {
    const uaAndroidMatch = userAgent.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    if (uaAndroidMatch && uaAndroidMatch[1]) {
      const cleaned = sanitizeText(uaAndroidMatch[1], 50);
      if (cleaned && !/^(K|Mobile|Linux|U)$/i.test(cleaned)) {
        inferredModel = cleaned;
      }
    }
  }

  const normalizedExplicit = normalizeMobileBrandName(rawExplicitBrand);
  const normalizedFromDevice = normalizeMobileBrandName(
    [rawExplicitDevice, inferredModel, userAgent].filter(Boolean).join(" ")
  );

  const detectedBrand = normalizedExplicit || normalizedFromDevice;
  const fallbackCleanBrand =
    fallbackBrand && fallbackBrand !== "Auto-Detect" ? sanitizeText(fallbackBrand, 40) : "";

  const finalBrand = detectedBrand || fallbackCleanBrand || "Android";
  const finalModel =
    inferredModel ||
    (rawExplicitDevice && !/android device/i.test(rawExplicitDevice) ? rawExplicitDevice : "") ||
    sanitizeText(fallbackModel || "", 60);

  const cleanSim = sanitizeText(
    String(body.sim ?? body.sim_slot ?? query.sim ?? simLabel ?? ""),
    24
  );

  let displayDevice = rawExplicitDevice;
  if (!displayDevice || /^android device$/i.test(displayDevice)) {
    const parts = [finalBrand, finalModel].filter(Boolean);
    displayDevice = parts.join(" ").trim() || "Agent Mobile";
  } else if (finalBrand && finalBrand !== "Android" && !displayDevice.toLowerCase().includes(finalBrand.toLowerCase().split(" ")[0])) {
    displayDevice = `${finalBrand} (${displayDevice})`;
  }
  if (cleanSim && !displayDevice.toLowerCase().includes(cleanSim.toLowerCase())) {
    displayDevice = `${displayDevice} · ${cleanSim}`;
  }

  return {
    mobileBrand: finalBrand,
    deviceModel: finalModel,
    device: sanitizeText(displayDevice, 80) || "Agent Mobile",
    detectedFromRequest: Boolean(detectedBrand),
  };
}

export function upsertAgentSmsDeviceInTransaction(
  agentConfig: AgentSmsForwarderConfig,
  params: {
    device: string;
    mobileBrand: string;
    deviceModel: string;
    sender: string;
    message: string;
    seenAt: string;
    detectedFromRequest?: boolean;
  }
): AgentSmsDeviceRecord {
  if (!Array.isArray(agentConfig.devices)) {
    agentConfig.devices = [];
  }
  const deviceName = sanitizeText(params.device || "Agent Mobile", 80) || "Agent Mobile";
  const mobileBrand = sanitizeText(params.mobileBrand || "Android", 40) || "Android";
  const deviceModel = sanitizeText(params.deviceModel || "", 60);

  let record = agentConfig.devices.find(
    (d) => d.device.toLowerCase() === deviceName.toLowerCase()
  );
  if (record) {
    record.smsCount = (record.smsCount || 0) + 1;
    record.mobileBrand = mobileBrand;
    if (deviceModel) record.deviceModel = deviceModel;
    record.lastSender = params.sender;
    record.lastMessage = params.message.slice(0, 200);
    record.lastSeenAt = params.seenAt;
  } else {
    record = {
      device: deviceName,
      mobileBrand,
      deviceModel,
      lastSender: params.sender,
      lastMessage: params.message.slice(0, 200),
      lastSeenAt: params.seenAt,
      smsCount: 1,
    };
    agentConfig.devices.unshift(record);
  }

  agentConfig.devices.sort(
    (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
  );
  if (agentConfig.devices.length > 20) {
    agentConfig.devices = agentConfig.devices.slice(0, 20);
  }

  agentConfig.lastConnectedAt = params.seenAt;
  agentConfig.lastConnectedDevice = deviceName;
  if (
    params.detectedFromRequest &&
    mobileBrand &&
    mobileBrand !== "Android" &&
    (!agentConfig.mobileBrand || agentConfig.mobileBrand === "Auto-Detect")
  ) {
    agentConfig.mobileBrand = mobileBrand;
  }
  if (deviceModel && !agentConfig.deviceModel) {
    agentConfig.deviceModel = deviceModel;
  }
  agentConfig.updatedAt = params.seenAt;
  return record;
}

export function approveAgentCashInPaymentInTransaction(
  dbState: LotteryDatabase,
  agent: DistrictAgent,
  pay: Payment,
  verificationNote: string,
  verifiedByUserId?: string
): {
  commissionEarned: number;
  playerId: string;
  playerUsername: string;
  referrerUserId: string | null;
} {
  const player = dbState.users.find((u) => u.id === pay.userId);
  if (!player) {
    throw new Error("Player account not found.");
  }
  const agentUser =
    dbState.users.find((u) => u.id === (verifiedByUserId || agent.userId)) ||
    dbState.users.find(
      (u) =>
        u.agentId === agent.id ||
        u.username.toLowerCase() === agent.username.toLowerCase()
    );

  const now = new Date().toISOString();
  pay.status = "approved";
  pay.verificationNote = verificationNote;
  pay.verifiedBy = agentUser?.id || agent.id;
  pay.verifiedAt = now;

  player.balance = Math.round((player.balance + pay.amount) * 100) / 100;
  player.totalDeposited = Math.round((player.totalDeposited + pay.amount) * 100) / 100;
  player.updatedAt = now;

  dbState.transactions.unshift({
    id: generateId("txn"),
    userId: player.id,
    username: player.username,
    direction: "credit",
    category: "deposit",
    amount: pay.amount,
    balanceAfter: player.balance,
    referenceId: pay.id,
    gateway: `${pay.gateway} (Agent @${agent.username})`,
    description: `Cash-In approved by Agent @${agent.username} via SMS Forwarder (TrxID: ${pay.trxId})`,
    createdAt: now,
  });

  dbState.notifications.unshift({
    id: generateId("notif"),
    userId: player.id,
    title: "Agent Cash-In Approved Automatically",
    message: `Agent @${agent.username} verified your ${pay.gateway} deposit of ${dbState.settings.currencySymbol}${pay.amount} automatically via SMS Forwarder (TrxID: ${pay.trxId}).`,
    type: "success",
    isRead: false,
    createdAt: now,
  });

  dbState.ticketReservations = (dbState.ticketReservations || []).filter(
    (r) => r.paymentId !== pay.id
  );
  if (
    pay.reservedLotteryId &&
    Array.isArray(pay.reservedSlots) &&
    pay.reservedSlots.length > 0
  ) {
    try {
      issueTicketsForPurchase(
        dbState,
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

  creditDepositReferralCommission(dbState, player, pay.amount, pay.id);

  const rate = Number(agent.commissionRate ?? (agent.tier === "sub_agent" ? 2.5 : 4.5));
  const commissionEarned = Math.round(pay.amount * (rate / 100) * 100) / 100;
  agent.cashInOrders = (agent.cashInOrders || 0) + 1;
  agent.totalOrders = (agent.totalOrders || 0) + 1;
  agent.commissionEarned =
    Math.round(((agent.commissionEarned || 0) + commissionEarned) * 100) / 100;

  if (commissionEarned > 0 && agentUser) {
    agentUser.balance = Math.round((agentUser.balance + commissionEarned) * 100) / 100;
    agentUser.updatedAt = now;
    dbState.transactions.unshift({
      id: generateId("txn"),
      userId: agentUser.id,
      username: agentUser.username,
      direction: "credit",
      category: "agent_commission",
      amount: commissionEarned,
      balanceAfter: agentUser.balance,
      referenceId: pay.id,
      gateway: pay.gateway,
      description: `Cash-In Commission (${rate}%) on ${dbState.settings.currencySymbol}${pay.amount} for @${player.username}`,
      createdAt: now,
    });
  }

  return {
    commissionEarned,
    playerId: player.id,
    playerUsername: player.username,
    referrerUserId: player.referredByUserId || null,
  };
}

export function isPaymentAssignedToAgentScope(
  dbState: LotteryDatabase,
  agent: DistrictAgent,
  pay: Payment
): boolean {
  const subIds = new Set(
    (dbState.agents || []).filter((a) => a.parentAgentId === agent.id).map((a) => a.id)
  );
  return Boolean(
    pay.agentId === agent.id ||
      (pay.agentId && subIds.has(pay.agentId)) ||
      (pay.agentUsername &&
        pay.agentUsername.toLowerCase() === agent.username.toLowerCase())
  );
}

export function tryAutoMatchAgentSmsInTransaction(
  dbState: LotteryDatabase,
  agent: DistrictAgent,
  params: {
    sender: string;
    message: string;
    timeoutSeconds: number;
  }
): {
  matchedOrderId: string | null;
  matchedAction: string | null;
  matchedUserId: string | null;
  matchedAmount?: number;
  commissionEarned?: number;
  referrerUserId?: string | null;
} {
  if (agent.status === "suspended") {
    return { matchedOrderId: null, matchedAction: null, matchedUserId: null };
  }

  const { sender, message, timeoutSeconds } = params;
  const now = Date.now();
  const timeoutMs = (timeoutSeconds || 300) * 1000;
  const upperMsg = message.toUpperCase();
  const words = upperMsg
    .replace(/[^A-Z0-9]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && w.length <= 25);
  const amountMatches = message.match(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g) || [];
  const amounts = amountMatches
    .map((v) => Number(v.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (!Array.isArray(dbState.payments)) dbState.payments = [];

  for (const pay of dbState.payments) {
    if (pay.status !== "pending") continue;
    if (!isPaymentAssignedToAgentScope(dbState, agent, pay)) continue;

    const payTime = new Date(pay.createdAt || "").getTime();
    const isRecent = !Number.isNaN(payTime) ? now - payTime <= timeoutMs : true;

    const cleanTrx = (pay.trxId || "").trim().toUpperCase();
    const matchTrx =
      cleanTrx.length >= 4 && (words.includes(cleanTrx) || upperMsg.includes(cleanTrx));
    const matchAmount = amounts.includes(pay.amount);
    const cleanPhone = (pay.senderNumber || "").replace(/[^0-9]/g, "");
    const matchPhone = cleanPhone.length >= 6 && message.includes(cleanPhone);

    if (matchTrx || (matchAmount && matchPhone && isRecent)) {
      try {
        const approval = approveAgentCashInPaymentInTransaction(
          dbState,
          agent,
          pay,
          `Auto-matched via Agent SMS (${agent.username}) from ${sender}: ${message.substring(0, 80)}`
        );
        return {
          matchedOrderId: pay.id,
          matchedAction: "auto_approved_agent_cashin",
          matchedUserId: approval.playerId,
          matchedAmount: pay.amount,
          commissionEarned: approval.commissionEarned,
          referrerUserId: approval.referrerUserId,
        };
      } catch {
        return { matchedOrderId: null, matchedAction: null, matchedUserId: null };
      }
    }
  }

  return { matchedOrderId: null, matchedAction: null, matchedUserId: null };
}

export function notifyAgentSmsUpdated(
  db: LotteryDatabase,
  agent: DistrictAgent,
  detail: {
    sender?: string;
    device?: string;
    mobileBrand?: string;
    matchedOrderId?: string | null;
    matchedUserId?: string | null;
    matchedAmount?: number;
    referrerUserId?: string | null;
    reason?: string;
  }
): void {
  try {
    const agentUserIds = (db.users || [])
      .filter(
        (u) =>
          u.id === agent.userId ||
          u.agentId === agent.id ||
          u.username.toLowerCase() === agent.username.toLowerCase()
      )
      .map((u) => u.id);

    if (agentUserIds.length > 0) {
      const payload = {
        ...detail,
        agentId: agent.id,
        at: new Date().toISOString(),
      };
      sendChatEventToUsers(agentUserIds, "agent:sms_updated", payload);
      if (detail.matchedOrderId) {
        sendChatEventToUsers(agentUserIds, "agent:portal_updated", payload);
      }
    }

    if (detail.matchedUserId && detail.matchedOrderId) {
      sendChatEventToUsers([detail.matchedUserId], "notification:new", {
        id: generateId("notif"),
        title: "Agent Cash-In Approved Automatically",
        message: `Agent @${agent.username} verified your Cash-In deposit of ৳${detail.matchedAmount || ""} via SMS Forwarder.`,
        type: "success",
        url: "/wallet",
        tag: `agent_sms_cashin_${detail.matchedOrderId}`,
      });
    }

    if (detail.referrerUserId && detail.matchedUserId && detail.matchedOrderId) {
      sendChatEventToUsers([detail.referrerUserId], "user:referrals_updated", {
        trigger: "deposit",
        referredUserId: detail.matchedUserId,
      });
    }
  } catch {
    // Ignore non-critical WS broadcast errors
  }
}

