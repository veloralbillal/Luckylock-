import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Inbox,
  Lock,
  Mail,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import type { PublicUser, ShopInboxMessage } from "../../types/lottery";
import { ShopInboxBannerArt, ShopInboxHeaderIcon } from "./ShopInboxBannerArt";

interface ShopInboxWorkspaceProps {
  user: PublicUser | null;
  messages: ShopInboxMessage[];
  loading: boolean;
  inboxDraft: string;
  sendingInbox: boolean;
  onInboxDraftChange: (value: string) => void;
  onRefresh: () => void;
  onSendMessage: (e: React.FormEvent) => void;
  onRequireAuth: () => void;
}

type InboxVisualCategory = "Admin" | "Delivery" | "Lottery" | "Sent";

function classifyMessage(msg: ShopInboxMessage): InboxVisualCategory {
  if (msg.senderRole === "user") return "Sent";
  if (msg.senderRole === "admin") return "Admin";

  const subjectLower = (msg.subject || "").toLowerCase();
  const senderLower = (msg.senderName || "").toLowerCase();
  const bodyLower = (msg.message || "").toLowerCase();

  if (
    msg.downloadUrl ||
    msg.attachmentName ||
    subjectLower.includes("delivered") ||
    subjectLower.includes("delivery") ||
    subjectLower.includes("cyber pack") ||
    subjectLower.includes("shipped") ||
    subjectLower.includes("tracking") ||
    subjectLower.includes("digital file") ||
    bodyLower.includes("activated for")
  ) {
    if (!subjectLower.includes("order received")) {
      return "Delivery";
    }
  }

  if (
    senderLower.includes("admin") &&
    !senderLower.includes("orders") &&
    !senderLower.includes("auto-delivery")
  ) {
    return "Admin";
  }

  return "Lottery";
}

function formatInboxTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy}, ${hh}:${min}:${ss}`;
}

function splitAdminSenderName(senderName: string, senderRole: ShopInboxMessage["senderRole"]) {
  const trimmed = (senderName || "").trim();
  const adminMatch = trimmed.match(/^(.*?)\s*(\(Admin\))$/i);
  if (adminMatch) {
    return {
      primary: adminMatch[1].trim() || "System Administrator",
      tag: adminMatch[2],
    };
  }
  if (senderRole === "admin") {
    return {
      primary: trimmed || "System Administrator",
      tag: "(Admin)",
    };
  }
  return { primary: trimmed || "Lottery Winner Orders", tag: null };
}

export function ShopInboxWorkspace({
  user,
  messages,
  loading,
  inboxDraft,
  sendingInbox,
  onInboxDraftChange,
  onRefresh,
  onSendMessage,
  onRequireAuth,
}: ShopInboxWorkspaceProps) {
  const storageKey = user?.id ? `lw_shop_inbox_read_${user.id}` : null;

  const [readIds, setReadIds] = useState<string[]>(() => {
    if (!storageKey || typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") {
      setReadIds([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setReadIds(
        Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []
      );
    } catch {
      setReadIds([]);
    }
  }, [storageKey]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const markMessageRead = (id: string) => {
    if (readSet.has(id)) return;
    const next = [...readIds, id].slice(-300);
    setReadIds(next);
    if (storageKey && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const toggleExpandMessage = (msg: ShopInboxMessage) => {
    markMessageRead(msg.id);
    setExpandedId((prev) => (prev === msg.id ? null : msg.id));
  };

  return (
    <section className="max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4 sm:space-y-5">
      {/* Royal Blue-Violet Hero Banner */}
      <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#072378] via-[#1245CE] to-[#6B1FE8] px-4 py-5 sm:px-7 sm:py-6 text-white shadow-[0_14px_34px_rgba(24,52,148,0.22)]">
        {/* Glossy decorative curve waves */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 right-10 w-64 h-64 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-1/3 w-72 h-40 rounded-full bg-indigo-400/20 blur-xl rotate-[-12deg]"
        />

        <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#072B7A]/80 border border-white/15 shadow-inner flex items-center justify-center shrink-0 mt-0.5">
              <ShopInboxHeaderIcon className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <div className="min-w-0">
              <h1 className="text-[22px] sm:text-[28px] font-extrabold tracking-tight text-white leading-tight">
                Shop Inbox
              </h1>
              <p className="mt-1 text-[11.5px] sm:text-[13px] text-blue-100/90 leading-snug max-w-md">
                Order confirmations, digital file attachments, Cyber Pack deliveries &amp; support replies.
              </p>
            </div>
          </div>

          <ShopInboxBannerArt
            count={user ? messages.length : 0}
            className="w-24 h-20 sm:w-36 sm:h-28 -my-1"
          />
        </div>
      </div>

      {/* Toolbar Row: Refresh Button & Total Messages Pill */}
      {user && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[42px] px-4 rounded-full bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200/80 shadow-[0_6px_16px_rgba(15,23,42,0.06)] text-xs sm:text-[13px] font-bold text-[#1447E6] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <div className="min-h-[42px] px-3.5 sm:px-4 rounded-full bg-[#E9EEFF] border border-[#D4DFFF] shadow-[0_4px_12px_rgba(37,99,235,0.06)] text-xs sm:text-[13px] font-medium text-[#1E3A8A] inline-flex items-center gap-2 whitespace-nowrap shrink-0">
            <span className="w-5 h-5 rounded-md bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
              <Mail className="w-3 h-3" />
            </span>
            <span>
              Total Messages:{" "}
              <strong className="font-bold font-mono tabular-nums text-[#0F172A]">
                {messages.length}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      {!user ? (
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-8 sm:p-12 text-center shadow-[0_10px_28px_rgba(15,23,42,0.05)] space-y-3.5">
          <div className="w-14 h-14 rounded-full bg-[#E8F0FE] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base sm:text-lg font-extrabold text-[#0F172A]">
              Sign in to access your Shop Inbox
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              View order updates, digital download attachments, Cyber Pack activations, and direct admin replies.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-6 py-2.5 rounded-full bg-gradient-to-r from-[#103FC8] to-[#5B21B6] hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_rgba(29,78,216,0.28)] cursor-pointer transition-all"
          >
            Sign In
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {messages.length === 0 ? (
            <div className="rounded-[22px] border border-slate-200/80 bg-white py-14 px-6 text-center shadow-[0_10px_28px_rgba(15,23,42,0.05)] space-y-2.5">
              <div className="w-14 h-14 rounded-full bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto">
                <Inbox className="w-6 h-6" />
              </div>
              <p className="text-base font-bold text-[#0F172A]">Shop Inbox is empty</p>
              <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                Order updates, digital file attachments, and messages with Shop Admin will appear here.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const category = classifyMessage(msg);
              const isExpanded = expandedId === msg.id;
              const isRead = msg.senderRole === "user" || readSet.has(msg.id);
              const formattedTime = formatInboxTimestamp(msg.createdAt);
              const adminSender = splitAdminSenderName(msg.senderName, msg.senderRole);

              const avatarTheme =
                category === "Admin"
                  ? {
                      circle: "bg-gradient-to-br from-[#DCEAFF] to-[#BBD4FF] text-[#1D4ED8]",
                      pill: "bg-[#E6EFFF] text-[#1D4ED8]",
                      Icon: Settings,
                    }
                  : category === "Delivery"
                  ? {
                      circle: "bg-gradient-to-br from-[#EFE4FF] to-[#D9C4FF] text-[#7C3AED]",
                      pill: "bg-[#F3E8FF] text-[#6D28D9]",
                      Icon: ShieldCheck,
                    }
                  : category === "Sent"
                  ? {
                      circle: "bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD] text-[#0369A1]",
                      pill: "bg-[#E0F2FE] text-[#0369A1]",
                      Icon: Send,
                    }
                  : {
                      circle: "bg-gradient-to-br from-[#ECE8FF] to-[#D5CEFF] text-[#5B21B6]",
                      pill: "bg-[#EDE9FE] text-[#5B21B6]",
                      Icon: Trophy,
                    };

              const AvatarIcon = avatarTheme.Icon;

              const statusChipClass = isRead
                ? "bg-[#DCFCE7] text-[#15803D]"
                : category === "Delivery"
                ? "bg-[#F5E8FF] text-[#6D28D9]"
                : "bg-[#E6EEFF] text-[#1D4ED8]";

              const showAdminLayout = category === "Admin";
              const showDeliveryLayout = category === "Delivery";

              return (
                <article
                  key={msg.id}
                  className={`rounded-[20px] bg-white border transition-all duration-150 shadow-[0_8px_24px_rgba(15,23,42,0.05)] ${
                    isExpanded
                      ? "border-[#93B4FF] shadow-[0_12px_30px_rgba(29,78,216,0.11)]"
                      : "border-slate-200/80 hover:border-indigo-200 hover:shadow-[0_10px_28px_rgba(29,78,216,0.08)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpandMessage(msg)}
                    aria-expanded={isExpanded}
                    className="w-full text-left p-3.5 sm:p-5 flex items-stretch gap-3 sm:gap-4 cursor-pointer rounded-[20px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    {/* Left Column: Avatar Circle + Category Tag */}
                    <div className="w-[58px] sm:w-[66px] shrink-0 flex flex-col items-center justify-start pt-0.5">
                      <div
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shadow-xs ${avatarTheme.circle}`}
                      >
                        <AvatarIcon className="w-5 h-5 sm:w-[22px] sm:h-[22px]" />
                      </div>
                      <span
                        className={`-mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shadow-xs border border-white ${avatarTheme.pill}`}
                      >
                        {category === "Sent" ? "You" : category}
                      </span>
                    </div>

                    {/* Vertical Column Separator */}
                    <div
                      aria-hidden="true"
                      className="w-px self-stretch bg-indigo-200/75 shrink-0"
                    />

                    {/* Middle + Right Body */}
                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <div className="flex items-start justify-between gap-2.5">
                        {/* Primary Title Block */}
                        <div className="min-w-0 flex-1">
                          {showAdminLayout ? (
                            <div>
                              <p className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A] leading-snug">
                                {adminSender.primary}
                              </p>
                              {adminSender.tag && (
                                <p className="text-[13px] font-semibold text-[#1D4ED8] leading-tight">
                                  {adminSender.tag}
                                </p>
                              )}
                            </div>
                          ) : showDeliveryLayout ? (
                            <p className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A] leading-snug">
                              {msg.subject}
                            </p>
                          ) : (
                            <p className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A] leading-snug">
                              {msg.senderRole === "user"
                                ? `${msg.senderName} · Support`
                                : msg.senderName || msg.subject}
                            </p>
                          )}

                          {/* Timestamp Line */}
                          <p className="mt-1 flex items-center gap-1.5 text-[11.5px] sm:text-[12px] text-slate-500 font-medium tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{formattedTime}</span>
                          </p>
                        </div>

                        {/* Right Status Pill + Disclosure Chevron */}
                        <div className="flex items-center gap-2 shrink-0 pt-0.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${statusChipClass}`}
                          >
                            {isRead ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{msg.senderRole === "user" ? "Sent" : "Read"}</span>
                              </>
                            ) : (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="w-2 h-2 rounded-full bg-[#EF233C] shrink-0"
                                />
                                <span>New</span>
                              </>
                            )}
                          </span>

                          <ChevronRight
                            className={`w-4 h-4 text-[#1D4ED8] transition-transform duration-150 shrink-0 ${
                              isExpanded ? "rotate-90" : ""
                            }`}
                          />
                        </div>
                      </div>

                      {/* Subject & Preview Lines */}
                      <div className="mt-2 space-y-1">
                        {showAdminLayout ? (
                          <>
                            <p className="text-[13px] sm:text-[14px] font-bold text-[#0F172A] leading-snug">
                              {msg.subject}
                            </p>
                            <p
                              className={`text-[12.5px] sm:text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap ${
                                isExpanded ? "" : "line-clamp-2"
                              }`}
                            >
                              {msg.message}
                            </p>
                          </>
                        ) : showDeliveryLayout ? (
                          <p
                            className={`text-[12.5px] sm:text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap ${
                              isExpanded ? "" : "line-clamp-2"
                            }`}
                          >
                            {msg.message}
                          </p>
                        ) : (
                          <>
                            <p className="text-[12.5px] sm:text-[13px] text-slate-600 leading-snug font-medium">
                              {msg.subject}
                            </p>
                            {isExpanded && msg.message && (
                              <p className="pt-1 text-[12.5px] sm:text-[13px] text-slate-600 leading-relaxed whitespace-pre-wrap">
                                {msg.message}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Attachment Action or Expanded Footer Metadata */}
                  {(msg.downloadUrl || (isExpanded && msg.orderId)) && (
                    <div className="px-4 pb-4 sm:px-5 sm:pb-4 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 ml-0 sm:ml-[82px]">
                      {msg.orderId && (
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          Order Ref: #{msg.orderId.slice(-8).toUpperCase()}
                        </span>
                      )}
                      {msg.downloadUrl && (
                        <a
                          href={msg.downloadUrl}
                          download={msg.attachmentName || undefined}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>Download {msg.attachmentName || "Digital File"}</span>
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}

          {/* Message Shop Admin Composer */}
          <form
            onSubmit={onSendMessage}
            className="rounded-[20px] bg-white border border-slate-200/80 shadow-[0_8px_24px_rgba(15,23,42,0.05)] p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={inboxDraft}
              onChange={(e) => onInboxDraftChange(e.target.value)}
              placeholder="Message Shop Admin about your order..."
              className="flex-1 min-h-[44px] rounded-full border border-slate-200 bg-[#F8FAFF] px-4 text-xs sm:text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={sendingInbox || !inboxDraft.trim()}
              className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-[#0F3EC8] to-[#5B21B6] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(29,78,216,0.24)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-all"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{sendingInbox ? "Sending..." : "Send"}</span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
