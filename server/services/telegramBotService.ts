import { createDefaultTelegramBotConfig } from "../db";
import { generateId } from "../security";
import type {
  LotteryDatabase,
  PublicTelegramBotConfig,
  ShopOrder,
  TelegramBotConfig,
  TelegramBotLogRecord,
  TelegramDetectedChat,
  User,
} from "../types";

export interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export interface TelegramReplyMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export interface TelegramChatInfo {
  id: number | string;
  type?: string;
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    chat?: TelegramChatInfo;
    from?: { id: number | string; username?: string; first_name?: string; last_name?: string };
    reply_to_message?: {
      message_id: number;
      text?: string;
    };
  };
  channel_post?: {
    message_id: number;
    text?: string;
    chat?: TelegramChatInfo;
  };
  my_chat_member?: {
    chat?: TelegramChatInfo;
    from?: { id: number | string; username?: string; first_name?: string; last_name?: string };
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: { id: number | string; username?: string; first_name?: string; last_name?: string };
    message?: {
      message_id: number;
      text?: string;
      chat?: { id: number | string; type?: string };
    };
  };
}

export function ensureTelegramBotState(db: LotteryDatabase): TelegramBotConfig {
  const def = createDefaultTelegramBotConfig();
  if (!db.telegramBotConfig || typeof db.telegramBotConfig !== "object") {
    db.telegramBotConfig = def;
  } else {
    db.telegramBotConfig = {
      ...def,
      ...db.telegramBotConfig,
      botToken: (process.env.TELEGRAM_BOT_TOKEN || "").trim() || db.telegramBotConfig.botToken || "",
      adminChatId:
        (process.env.TELEGRAM_ADMIN_CHAT_ID || "").trim() || db.telegramBotConfig.adminChatId || "",
      webhookSecret: db.telegramBotConfig.webhookSecret || def.webhookSecret,
    };
  }
  if (!Array.isArray(db.telegramBotLogs)) {
    db.telegramBotLogs = [];
  }
  return db.telegramBotConfig;
}

export function toPublicTelegramBotConfig(
  cfg: TelegramBotConfig,
  webhookUrl: string
): PublicTelegramBotConfig {
  return {
    enabled: Boolean(cfg.enabled),
    hasBotToken: Boolean(cfg.botToken && cfg.botToken.trim().length > 10),
    botUsername: cfg.botUsername || null,
    adminChatId: cfg.adminChatId || "",
    webhookUrl,
    connectionMode: cfg.connectionMode === "webhook" ? "webhook" : "polling",
    lastUpdateOffset: Number(cfg.lastUpdateOffset) || 0,
    notifyDigitalOrders: cfg.notifyDigitalOrders !== false,
    notifyAllShopOrders: Boolean(cfg.notifyAllShopOrders),
    allowRemoteBotControl: cfg.allowRemoteBotControl !== false,
    detectedChats: Array.isArray(cfg.detectedChats) ? cfg.detectedChats.slice(0, 10) : [],
    lastHealthStatus: cfg.lastHealthStatus || "not_configured",
    lastHealthMessage: cfg.lastHealthMessage || "",
    lastCheckedAt: cfg.lastCheckedAt || null,
    updatedAt: cfg.updatedAt,
  };
}

export function normalizeTelegramChatId(raw: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  // Extract private channel/supergroup ID from https://t.me/c/6082348655/12 -> -1006082348655
  const tmePrivateMatch = clean.match(/^(?:https?:\/\/)?t\.me\/c\/(\d{4,18})(?:\/\d+)?\/?$/i);
  if (tmePrivateMatch) {
    return `-100${tmePrivateMatch[1]}`;
  }
  // Extract hash ID from web.telegram.org links (e.g. #6082348655 or #-1006082348655)
  const webTgMatch = clean.match(/#(-?\d{4,20})(?:\D|$)/);
  if (webTgMatch && clean.toLowerCase().includes("telegram.org")) {
    return webTgMatch[1];
  }
  // Extract handle from https://t.me/username or t.me/username links
  const tmeMatch = clean.match(/^(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,32})\/?$/i);
  if (tmeMatch) {
    return `@${tmeMatch[1]}`;
  }
  // Strip accidental spaces inside copied numeric IDs
  const compactDigits = clean.replace(/\s+/g, "");
  if (/^-?\d{4,20}$/.test(compactDigits)) {
    return compactDigits;
  }
  return clean;
}

export function formatTelegramSendError(
  rawError: string,
  botToken: string,
  chatId: string,
  botUsername?: string | null
): string {
  const err = String(rawError || "").trim();
  const lower = err.toLowerCase();
  const cleanChatId = String(chatId || "").trim();
  const botOwnerPrefix = botToken.includes(":") ? botToken.split(":")[0].trim() : "";
  const botHandle = botUsername ? `@${botUsername.replace(/^@/, "")}` : "your Telegram Bot";

  if (botOwnerPrefix && cleanChatId === botOwnerPrefix) {
    return `You entered the Bot's own ID (${cleanChatId}), and a bot cannot message itself. Open ${botHandle} on Telegram, press Start (/start), and click "Detect Chat ID".`;
  }
  if (lower.includes("chat not found")) {
    if (cleanChatId.startsWith("@")) {
      return `Bad Request: chat not found (${cleanChatId}). Personal @usernames do not work in Telegram Bot API (only public channels accept @username). Open ${botHandle} on Telegram, press Start (/start), and click "Detect Chat ID" to get your numeric Chat ID.`;
    }
    if (/^\d{6,15}$/.test(cleanChatId)) {
      return `Bad Request: chat not found (${cleanChatId}). If this is a Group/Channel, Telegram requires the "-100" prefix (e.g. -100${cleanChatId}); if it is your personal account, open ${botHandle} on Telegram and tap Start (/start) first, then click "Detect Chat ID".`;
    }
    return `Bad Request: chat not found (${cleanChatId}). Make sure you opened ${botHandle} on Telegram and tapped Start (/start) first (or added the bot to that group/channel as Admin), then click "Detect Chat ID".`;
  }
  if (lower.includes("bot was blocked by the user")) {
    return `Bot is blocked in Telegram Chat ${cleanChatId}. Open ${botHandle} on Telegram and tap Unblock / Start (/start).`;
  }
  if (lower.includes("can't send messages to bots")) {
    return `Bots cannot send messages to another bot ID (${cleanChatId}). Use your own personal Telegram Chat ID or a Group ID.`;
  }
  return err || "Telegram sendMessage failed.";
}

export function extractDetectedChatFromUpdate(upd: TelegramUpdate): TelegramDetectedChat | null {
  const msg = upd.message || upd.channel_post;
  const chat = msg?.chat || upd.my_chat_member?.chat;
  if (!chat || chat.id === undefined || chat.id === null) return null;
  const chatId = String(chat.id).trim();
  if (!chatId) return null;

  const from = upd.message?.from || upd.my_chat_member?.from;
  const username = chat.username || from?.username || null;
  const personName = [chat.first_name || from?.first_name, chat.last_name || from?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const displayName =
    chat.title?.trim() ||
    personName ||
    (username ? `@${username}` : `Chat ${chatId}`);

  return {
    chatId,
    displayName: displayName.slice(0, 80),
    username: username ? username.slice(0, 48) : null,
    type: String(chat.type || "private").slice(0, 24),
    lastText: String(msg?.text || "[Started / Added Bot]").slice(0, 120),
    seenAt: new Date().toISOString(),
  };
}

export function upsertDetectedChat(cfg: TelegramBotConfig, item: TelegramDetectedChat): void {
  const existing = Array.isArray(cfg.detectedChats) ? cfg.detectedChats : [];
  cfg.detectedChats = [
    item,
    ...existing.filter((c) => c.chatId !== item.chatId),
  ].slice(0, 10);
}

export function recordDetectedChat(cfg: TelegramBotConfig, upd: TelegramUpdate): void {
  const item = extractDetectedChatFromUpdate(upd);
  if (!item) return;
  upsertDetectedChat(cfg, item);
}

export function pushTelegramBotLog(
  db: LotteryDatabase,
  entry: Omit<TelegramBotLogRecord, "id" | "createdAt">
) {
  if (!Array.isArray(db.telegramBotLogs)) {
    db.telegramBotLogs = [];
  }
  db.telegramBotLogs.unshift({
    id: generateId("tglog"),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (db.telegramBotLogs.length > 200) {
    db.telegramBotLogs = db.telegramBotLogs.slice(0, 200);
  }
}

export function escapeTgHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatFulfillmentLabel(status?: string | null): string {
  switch (status) {
    case "auto_delivered":
      return "Auto Delivered (Sent)";
    case "delivered":
      return "Delivered / Product Sent";
    case "processing":
      return "Processing";
    case "confirmed":
      return "Confirmed";
    case "packed":
      return "Packed & Ready";
    case "shipped":
      return "Shipped";
    case "out_for_delivery":
      return "Out for Delivery";
    case "partial":
      return "Partially Completed";
    case "cancelled":
      return "Cancelled & Refunded";
    case "pending_admin":
    default:
      return "Pending Admin Action";
  }
}

export function buildOrderInlineKeyboard(
  order: ShopOrder,
  allowRemoteBotControl: boolean
): TelegramReplyMarkup | undefined {
  if (!allowRemoteBotControl) return undefined;
  const rows: TelegramInlineButton[][] = [];
  if (order.fulfillmentStatus !== "cancelled") {
    const firstRow: TelegramInlineButton[] = [];
    if (order.paymentStatus !== "paid") {
      firstRow.push({
        text: "Approve Payment",
        callback_data: `tgord:approve:${order.id}`,
      });
    }
    firstRow.push({
      text: order.fulfillmentStatus === "delivered" || order.fulfillmentStatus === "auto_delivered"
        ? "Resend Product"
        : "Product Sent (Deliver)",
      callback_data: `tgord:deliver:${order.id}`,
    });
    rows.push(firstRow);

    rows.push([
      { text: "Processing", callback_data: `tgord:processing:${order.id}` },
      { text: "Cancel Order", callback_data: `tgord:cancel:${order.id}` },
    ]);
  }
  rows.push([
    { text: "Refresh Full Details", callback_data: `tgord:details:${order.id}` },
  ]);
  return { inline_keyboard: rows };
}

export function formatShopOrderTelegramHtml(
  order: ShopOrder,
  buyer: User | undefined | null,
  currencySymbol: string,
  siteName: string
): string {
  const sym = currencySymbol || "৳";
  const shortCode = order.id.slice(-6).toUpperCase();
  const cat = (order.category || "digital").toUpperCase();
  const buyerName = buyer?.fullName || order.username || "Customer";
  const buyerEmail = order.customerEmail || buyer?.email || "Not provided";
  const buyerPhone = order.customerPhone || buyer?.phone || "Not provided";
  const walletBal =
    typeof buyer?.balance === "number" ? `${sym}${buyer.balance.toLocaleString()}` : "N/A";

  const lines: string[] = [
    `<b>${escapeTgHtml(siteName)} — ${cat} ORDER #${escapeTgHtml(shortCode)}</b>`,
    `Order ID: <code>${escapeTgHtml(order.id)}</code>`,
    `Fulfillment: <b>${escapeTgHtml(formatFulfillmentLabel(order.fulfillmentStatus))}</b>`,
    `Payment: <b>${escapeTgHtml((order.paymentStatus || "pending_verification").toUpperCase())}</b> (${escapeTgHtml(order.paymentMethod || "wallet")})`,
    ``,
    `<b>Product Details</b>`,
    `• Product: <b>${escapeTgHtml(order.itemTitle)}</b>`,
    `• Item ID: <code>${escapeTgHtml(order.itemId)}</code> | Qty: <b>${Number(order.quantity) || 1}</b>`,
    `• Price Paid: <b>${escapeTgHtml(sym)}${Number(order.amount || 0).toLocaleString()}</b>${
      order.discountAmount ? ` (Saved ${escapeTgHtml(sym)}${order.discountAmount}, Coupon: ${escapeTgHtml(order.couponCode || "-")})` : ""
    }`,
    `• Mode: ${escapeTgHtml(order.deliveryMode || "auto_email")}${
      order.digitalFileName ? ` | File: ${escapeTgHtml(order.digitalFileName)}` : ""
    }`,
    ``,
    `<b>Ordered By (Buyer Details)</b>`,
    `• Name: <b>${escapeTgHtml(buyerName)}</b>`,
    `• Username: @${escapeTgHtml(order.username)} (User ID: <code>${escapeTgHtml(order.userId)}</code>)`,
    `• Email: ${escapeTgHtml(buyerEmail)}`,
    `• Phone: ${escapeTgHtml(buyerPhone)}`,
    `• Wallet Balance: ${escapeTgHtml(walletBal)}`,
    ``,
    `<b>Payment &amp; Delivery Info</b>`,
    `• Target: ${escapeTgHtml(order.paymentTargetLabel || "Website Wallet")}`,
  ];

  if (order.senderNumber) {
    lines.push(`• Sender No: <code>${escapeTgHtml(order.senderNumber)}</code>`);
  }
  if (order.trxId) {
    lines.push(`• TrxID: <code>${escapeTgHtml(order.trxId)}</code>`);
  }
  if (order.targetLink) {
    lines.push(`• Target Link: ${escapeTgHtml(order.targetLink)}`);
  }
  if (order.gameUid) {
    lines.push(`• Game UID: <code>${escapeTgHtml(order.gameUid)}</code>`);
  }
  if (order.shippingAddress) {
    lines.push(`• Shipping: ${escapeTgHtml(order.shippingAddress)}`);
  }
  if (order.customNote) {
    lines.push(`• Buyer Note: ${escapeTgHtml(order.customNote)}`);
  }
  if (order.deliveredContent) {
    lines.push(`• Delivered Content: ${escapeTgHtml(order.deliveredContent.slice(0, 320))}`);
  }
  if (order.adminNote) {
    lines.push(`• Admin Note: ${escapeTgHtml(order.adminNote)}`);
  }
  if (order.processedBy) {
    lines.push(`• Processed By: ${escapeTgHtml(order.processedBy)}`);
  }
  lines.push(`• Ordered At: ${escapeTgHtml(new Date(order.createdAt).toLocaleString("en-US", { timeZone: "Asia/Dhaka" }))} (BDT)`);
  lines.push(``);
  lines.push(`<i>Commands: /send ${escapeTgHtml(order.id)} &lt;key/link&gt; · /approve ${escapeTgHtml(order.id)} · /cancel ${escapeTgHtml(order.id)}</i>`);

  return lines.join("\n");
}

function validateTelegramBotToken(token: string): string {
  const clean = token.trim();
  if (!clean || !/^\d{6,14}:[A-Za-z0-9_-]{20,64}$/.test(clean)) {
    throw new Error("Invalid Telegram Bot Token format. Expected format from @BotFather (e.g. 123456:ABC-DEF...).");
  }
  return clean;
}

export async function callTelegramApi<T = unknown>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string; error_code?: number }> {
  const cleanToken = validateTelegramBotToken(botToken);
  if (!/^[a-zA-Z0-9_]{3,40}$/.test(method)) {
    throw new Error("Invalid Telegram API method.");
  }
  // Host is strictly pinned to api.telegram.org over HTTPS; cleanToken is regex-validated
  const url = `https://api.telegram.org/bot${cleanToken}/${method}`;
  const resp = await fetch(url, {
    method: payload ? "POST" : "GET",
    redirect: "error",
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const data = (await resp.json().catch(() => ({
    ok: false,
    description: `HTTP ${resp.status}`,
  }))) as { ok: boolean; result?: T; description?: string; error_code?: number };
  return data;
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  options?: {
    parseMode?: "HTML";
    replyMarkup?: TelegramReplyMarkup;
    replyToMessageId?: number;
    botUsername?: string | null;
  }
): Promise<{ ok: boolean; messageId: number | null; error?: string }> {
  try {
    const cleanChatId = normalizeTelegramChatId(chatId);
    if (!cleanChatId) {
      return { ok: false, messageId: null, error: "Admin Chat ID is missing." };
    }
    const wireChatId =
      /^-?\d{4,15}$/.test(cleanChatId) && Number.isSafeInteger(Number(cleanChatId))
        ? Number(cleanChatId)
        : cleanChatId;
    const payload: Record<string, unknown> = {
      chat_id: wireChatId,
      text: text.slice(0, 4000),
      disable_web_page_preview: true,
    };
    if (options?.parseMode) {
      payload.parse_mode = options.parseMode;
    }
    if (options?.replyMarkup) {
      payload.reply_markup = options.replyMarkup;
    }
    if (options?.replyToMessageId) {
      payload.reply_to_message_id = options.replyToMessageId;
    }
    const res = await callTelegramApi<{ message_id?: number }>(botToken, "sendMessage", payload);
    if (!res.ok) {
      return {
        ok: false,
        messageId: null,
        error: formatTelegramSendError(
          res.description || "Telegram sendMessage failed.",
          botToken,
          cleanChatId,
          options?.botUsername
        ),
      };
    }
    return {
      ok: true,
      messageId: res.result?.message_id ?? null,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      messageId: null,
      error: err instanceof Error ? err.message : "Telegram API error.",
    };
  }
}

export interface ResolvedGroupChatInfo {
  resolvedChatId: string;
  displayName: string;
  type: string;
  username: string | null;
}

/**
 * Telegram Web/Mobile links strip the `-100` (or `-`) prefix from supergroup/channel IDs
 * (e.g. `Luckylock` supergroup `-1006082348655` is displayed as `6082348655`).
 * When a positive numeric ID fails with `chat not found`, check `-100<id>` and `-<id>` via `getChat`.
 */
export async function resolveMissingGroupPrefix(
  botToken: string,
  cleanChatId: string
): Promise<ResolvedGroupChatInfo | null> {
  if (!/^\d{6,15}$/.test(cleanChatId)) return null;
  const candidates = [`-100${cleanChatId}`, `-${cleanChatId}`];
  for (const candidate of candidates) {
    try {
      const chatIdNum = Number(candidate);
      const res = await callTelegramApi<TelegramChatInfo>(botToken, "getChat", {
        chat_id: Number.isSafeInteger(chatIdNum) ? chatIdNum : candidate,
      });
      if (res.ok && res.result?.id !== undefined && res.result?.id !== null) {
        const resolvedId = String(res.result.id);
        return {
          resolvedChatId: resolvedId,
          displayName:
            res.result.title?.trim() ||
            (res.result.username ? `@${res.result.username}` : `Group ${resolvedId}`),
          type: String(res.result.type || "supergroup"),
          username: res.result.username || null,
        };
      }
    } catch {
      // Try next prefix
    }
  }
  return null;
}

export async function sendTelegramMessageWithRecovery(
  botToken: string,
  chatId: string,
  text: string,
  options?: {
    parseMode?: "HTML";
    replyMarkup?: TelegramReplyMarkup;
    replyToMessageId?: number;
    botUsername?: string | null;
  }
): Promise<{
  ok: boolean;
  messageId: number | null;
  error?: string;
  resolvedChat?: ResolvedGroupChatInfo;
}> {
  const firstTry = await sendTelegramMessage(botToken, chatId, text, options);
  if (firstTry.ok) {
    return firstTry;
  }
  const normalized = normalizeTelegramChatId(chatId);
  const errLower = (firstTry.error || "").toLowerCase();
  if (errLower.includes("chat not found") && /^\d{6,15}$/.test(normalized)) {
    const resolved = await resolveMissingGroupPrefix(botToken, normalized);
    if (resolved) {
      const retry = await sendTelegramMessage(botToken, resolved.resolvedChatId, text, options);
      if (retry.ok) {
        return {
          ...retry,
          resolvedChat: resolved,
        };
      }
      return {
        ...retry,
        resolvedChat: resolved,
      };
    }
  }
  return firstTry;
}

export async function editTelegramMessageText(
  botToken: string,
  chatId: string,
  messageId: number,
  text: string,
  replyMarkup?: TelegramReplyMarkup
): Promise<boolean> {
  try {
    const res = await callTelegramApi(botToken, "editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: text.slice(0, 4000),
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return Boolean(res.ok);
  } catch {
    return false;
  }
}

export async function answerTelegramCallback(
  botToken: string,
  callbackQueryId: string,
  text: string,
  showAlert = false
): Promise<void> {
  try {
    await callTelegramApi(botToken, "answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      text: text.slice(0, 190),
      show_alert: showAlert,
    });
  } catch {
    // Non-fatal callback ack failure
  }
}

export function resolveOrderByRef(orders: ShopOrder[], rawRef: string): ShopOrder | null {
  const clean = rawRef.trim();
  if (!clean) return null;
  const exact = orders.find((o) => o.id === clean);
  if (exact) return exact;
  const upper = clean.replace(/^#/, "").toUpperCase();
  return (
    orders.find(
      (o) =>
        o.id.toUpperCase() === upper ||
        o.id.slice(-6).toUpperCase() === upper
    ) || null
  );
}

export function extractOrderIdFromText(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/Order ID:\s*([a-zA-Z0-9_-]{6,64})/i);
  return m?.[1] || null;
}
