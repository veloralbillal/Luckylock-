import { getDbSnapshot, withTransaction } from "../db";
import { sendChatEventToUsers } from "../realtime/chatHub";
import { generateId, sanitizeText } from "../security";
import type { LotteryDatabase, SmsDeviceRecord, SmsForwarderConfig, SmsLogRecord } from "../types";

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
