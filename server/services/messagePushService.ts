import { getDbSnapshot } from "../db";
import { sendChatEventToUsers } from "../realtime/chatHub";
import {
  emitSupportToAllRepresentatives,
  emitSupportToCustomer,
  emitSupportToExactRepresentative,
} from "../realtime/supportHub";
import type { LotteryDatabase } from "../types";

export type MessagePushRole = "user" | "admin" | "agent" | "representative";

export type MessagePushCategory =
  | "direct_message"
  | "community_message"
  | "support_message"
  | "shop_message"
  | "shop_order";

export function isMessagePushAllowedForRole(
  db: Pick<LotteryDatabase, "settings">,
  role: MessagePushRole
): boolean {
  const nf = db.settings?.notificationFlags;
  if (!nf) return true;
  if (nf.notificationsEnabled === false) return false;
  if (nf.messagePushNotifications === false) return false;

  switch (role) {
    case "user":
      return nf.messagePushUser !== false;
    case "admin":
      return nf.messagePushAdmin !== false;
    case "agent":
      return nf.messagePushAgent !== false;
    case "representative":
      return nf.messagePushRepresentative !== false;
    default:
      return true;
  }
}

export function classifyUserPushRole(userRole: string): "user" | "admin" | "agent" {
  if (userRole === "admin" || userRole === "moderator") return "admin";
  if (userRole === "agent" || userRole === "sub_agent") return "agent";
  return "user";
}

export function dispatchMessagePushToUsers(options: {
  senderId?: string | null;
  recipientUserIds: string[];
  title: string;
  message: string;
  tag: string;
  defaultUrl?: string;
  urlByRole?: Partial<Record<"user" | "admin" | "agent", string>>;
  category?: MessagePushCategory;
  senderName?: string;
  channel?: string;
}): void {
  const db = getDbSnapshot();
  const senderId = options.senderId || null;
  const uniqueIds = Array.from(new Set(options.recipientUserIds.filter(Boolean))).filter(
    (id) => !senderId || id !== senderId
  );
  if (uniqueIds.length === 0) return;

  const userById = new Map(db.users.map((u) => [u.id, u]));
  const buckets: Record<"user" | "admin" | "agent", string[]> = {
    user: [],
    admin: [],
    agent: [],
  };

  for (const uid of uniqueIds) {
    const u = userById.get(uid);
    if (!u || u.status !== "active") continue;
    const roleGroup = classifyUserPushRole(u.role);
    buckets[roleGroup].push(u.id);
  }

  for (const roleGroup of ["user", "admin", "agent"] as const) {
    const targetIds = buckets[roleGroup];
    if (targetIds.length === 0) continue;
    if (!isMessagePushAllowedForRole(db, roleGroup)) continue;

    sendChatEventToUsers(targetIds, "notification:new", {
      id: options.tag,
      title: options.title,
      message: options.message,
      type: "info",
      url: options.urlByRole?.[roleGroup] || options.defaultUrl || "/",
      tag: options.tag,
      targetRole: roleGroup,
      category: options.category || "direct_message",
      senderName: options.senderName,
      channel: options.channel,
    });
  }
}

export function dispatchMessagePushToAdmins(options: {
  senderId?: string | null;
  excludeUserIds?: string[];
  title: string;
  message: string;
  tag: string;
  url?: string;
  category?: MessagePushCategory;
  senderName?: string;
}): void {
  const db = getDbSnapshot();
  if (!isMessagePushAllowedForRole(db, "admin")) return;

  const excluded = new Set([
    ...(options.senderId ? [options.senderId] : []),
    ...(options.excludeUserIds || []),
  ]);

  const adminIds = db.users
    .filter(
      (u) =>
        u.status === "active" &&
        (u.role === "admin" || u.role === "moderator") &&
        !excluded.has(u.id)
    )
    .map((u) => u.id);

  if (adminIds.length === 0) return;

  sendChatEventToUsers(adminIds, "notification:new", {
    id: options.tag,
    title: options.title,
    message: options.message,
    type: "info",
    url: options.url || "/admin",
    tag: options.tag,
    targetRole: "admin",
    category: options.category || "direct_message",
    senderName: options.senderName,
  });
}

export function dispatchMessagePushToCommunity(options: {
  senderId: string;
  senderName: string;
  message: string;
  channel: "general" | "winners" | "agents";
  msgId: string;
}): void {
  const db = getDbSnapshot();
  const eligibleIds = db.users
    .filter((u) => {
      if (u.status !== "active" || u.id === options.senderId) return false;
      if (options.channel === "agents") {
        return (
          u.role === "agent" ||
          u.role === "sub_agent" ||
          u.role === "admin" ||
          u.role === "moderator"
        );
      }
      return true;
    })
    .map((u) => u.id);

  if (eligibleIds.length === 0) return;

  const channelTitle =
    options.channel === "agents"
      ? "Agent Lounge"
      : options.channel === "winners"
      ? "Winners Circle"
      : "Community Chat";

  dispatchMessagePushToUsers({
    senderId: options.senderId,
    recipientUserIds: eligibleIds,
    title: `${channelTitle} · ${options.senderName}`,
    message: options.message.slice(0, 140),
    tag: `msg_comm_${options.msgId}`,
    defaultUrl: "/chat/community",
    category: "community_message",
    senderName: options.senderName,
    channel: options.channel,
  });
}

export function dispatchMessagePushToRepresentative(options: {
  representativeId: string;
  chatId: string;
  title: string;
  message: string;
  msgId: string;
  ticketCode?: string;
}): void {
  const db = getDbSnapshot();
  if (!isMessagePushAllowedForRole(db, "representative")) return;

  emitSupportToExactRepresentative(options.representativeId, "support:message_push", {
    id: options.msgId,
    chatId: options.chatId,
    ticketCode: options.ticketCode || null,
    title: options.title,
    message: options.message.slice(0, 160),
    tag: `rep_msg_${options.msgId}`,
    url: "/support/rep",
    targetRole: "representative",
    category: "support_message",
  });
}

export function dispatchMessagePushToAllRepresentatives(options: {
  title: string;
  message: string;
  tag: string;
  url?: string;
}): void {
  const db = getDbSnapshot();
  if (db.settings?.notificationFlags?.notificationsEnabled === false) return;

  emitSupportToAllRepresentatives("support:broadcast_push", {
    id: options.tag,
    title: options.title,
    message: options.message,
    tag: options.tag,
    url: options.url || "/support/rep",
    targetRole: "representative",
  });
}

export function dispatchMessagePushToSupportCustomer(options: {
  chatId: string;
  customerUserId?: string | null;
  title: string;
  message: string;
  msgId: string;
}): void {
  const db = getDbSnapshot();
  if (!isMessagePushAllowedForRole(db, "user")) return;

  const tag = `support_msg_${options.msgId}`;
  const preview = options.message.slice(0, 160);

  emitSupportToCustomer(options.chatId, "support:message_push", {
    id: options.msgId,
    chatId: options.chatId,
    title: options.title,
    message: preview,
    tag,
    url: "/?openSupport=1",
    targetRole: "user",
    category: "support_message",
  });

  if (options.customerUserId) {
    dispatchMessagePushToUsers({
      recipientUserIds: [options.customerUserId],
      title: options.title,
      message: preview,
      tag,
      defaultUrl: "/?openSupport=1",
      category: "support_message",
    });
  }
}
