import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Mail,
  PackageCheck,
  Phone,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  User,
  Webhook,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import { getFulfillmentStatusLabel, getShopCategoryLabel } from "../../lib/shopMedia";
import type {
  AdminTelegramBotLiveResponse,
  PublicTelegramBotConfig,
  ShopOrderRecord,
  TelegramBotLogRecord,
  TelegramDetectedChat,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

interface AdminTgBotWorkspaceProps {
  currencySymbol: string;
  onUpdated?: () => void;
}

type OrderFilter = "all" | "pending" | "delivered" | "cancelled";
type LogFilter = "all" | "digital_order_alert" | "manual_message" | "order_action" | "webhook_command" | "failed";

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatEventLabel(eventType: TelegramBotLogRecord["eventType"]): string {
  switch (eventType) {
    case "digital_order_alert":
      return "Order Alert";
    case "manual_message":
      return "Bot Message";
    case "order_action":
      return "Order Control";
    case "webhook_command":
      return "Bot Command";
    case "test_connection":
      return "Connection Test";
    default:
      return eventType;
  }
}

export function AdminTgBotWorkspace({ currencySymbol, onUpdated }: AdminTgBotWorkspaceProps) {
  const { showToast } = useToast();

  const [liveData, setLiveData] = useState<AdminTelegramBotLiveResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const formInitializedRef = useRef(false);
  const [dirty, setDirty] = useState(false);

  // Bot settings form state
  const [enabled, setEnabled] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [adminChatId, setAdminChatId] = useState("");
  const [connectionMode, setConnectionMode] = useState<"polling" | "webhook">("polling");
  const [notifyDigitalOrders, setNotifyDigitalOrders] = useState(true);
  const [notifyAllShopOrders, setNotifyAllShopOrders] = useState(false);
  const [allowRemoteBotControl, setAllowRemoteBotControl] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detectingChats, setDetectingChats] = useState(false);
  const [detectedChats, setDetectedChats] = useState<TelegramDetectedChat[]>([]);
  const [syncingUpdates, setSyncingUpdates] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);

  // Send message to bot composer
  const [msgDraft, setMsgDraft] = useState("");
  const [msgTargetOrderId, setMsgTargetOrderId] = useState("");
  const [msgCustomChatId, setMsgCustomChatId] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);

  // Digital orders queue & per-order delivery content
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderNotes, setOrderNotes] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [pushingOrderId, setPushingOrderId] = useState<string | null>(null);

  // Activity log filter
  const [logFilter, setLogFilter] = useState<LogFilter>("all");

  const sym = currencySymbol || "৳";

  const hydrateForm = useCallback((cfg: PublicTelegramBotConfig) => {
    setEnabled(cfg.hasBotToken ? cfg.enabled : true);
    setAdminChatId(cfg.adminChatId || "");
    setConnectionMode(cfg.connectionMode || "polling");
    setNotifyDigitalOrders(cfg.notifyDigitalOrders !== false);
    setNotifyAllShopOrders(Boolean(cfg.notifyAllShopOrders));
    setAllowRemoteBotControl(cfg.allowRemoteBotControl !== false);
    if (Array.isArray(cfg.detectedChats)) {
      setDetectedChats(cfg.detectedChats);
    }
  }, []);

  const fetchLive = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await apiRequest<AdminTelegramBotLiveResponse>("/api/admin/tg-bot/live");
        setLiveData(res);
        if (!formInitializedRef.current) {
          hydrateForm(res.config);
          formInitializedRef.current = true;
        }
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Could not load Telegram Bot settings.",
            "error"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hydrateForm, showToast]
  );

  useEffect(() => {
    void fetchLive(false);
  }, [fetchLive]);

  useRealtimeEvents(["shop:orders_updated", "tgbot:updated", "ws:reconnected"], () => {
    void fetchLive(true);
  });

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ success?: boolean; config: PublicTelegramBotConfig; message: string }>(
        "/api/admin/tg-bot/config",
        {
          method: "PUT",
          body: {
            enabled,
            explicitPause: !enabled,
            ...(botToken.trim() ? { botToken: botToken.trim() } : {}),
            adminChatId: adminChatId.trim(),
            connectionMode,
            notifyDigitalOrders,
            notifyAllShopOrders,
            allowRemoteBotControl,
          },
        }
      );
      hydrateForm(res.config);
      setBotToken("");
      setDirty(false);
      showToast(res.message, res.success === false ? "error" : "success");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save bot config.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleActive = async () => {
    const nextEnabled = !(cfg?.enabled ?? enabled);
    setSaving(true);
    try {
      const res = await apiRequest<{ success?: boolean; config: PublicTelegramBotConfig; message: string }>(
        "/api/admin/tg-bot/config",
        {
          method: "PUT",
          body: {
            enabled: nextEnabled,
            explicitPause: !nextEnabled,
          },
        }
      );
      hydrateForm(res.config);
      setDirty(false);
      showToast(res.message, res.success === false ? "error" : "success");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update bot status.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTestBot = async () => {
    setTesting(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string; config: PublicTelegramBotConfig }>(
        "/api/admin/tg-bot/test",
        {
          method: "POST",
          body: {
            ...(botToken.trim() ? { botToken: botToken.trim() } : {}),
            adminChatId: adminChatId.trim(),
          },
        }
      );
      hydrateForm(res.config);
      setBotToken("");
      setDirty(false);
      showToast(res.message, res.success ? "success" : "error");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Bot connection test failed.", "error");
    } finally {
      setTesting(false);
    }
  };

  const handleDetectChats = async () => {
    setDetectingChats(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        botUsername: string | null;
        detectedChats: TelegramDetectedChat[];
        config: PublicTelegramBotConfig;
        message: string;
      }>("/api/admin/tg-bot/detect-chat", {
        method: "POST",
        body: {
          ...(botToken.trim() ? { botToken: botToken.trim() } : {}),
          ...(adminChatId.trim() ? { adminChatId: adminChatId.trim() } : {}),
        },
      });
      setDetectedChats(res.detectedChats || []);
      if (res.config) {
        setLiveData((prev) => (prev ? { ...prev, config: res.config } : prev));
      }
      const curId = adminChatId.trim();
      const matchedUnprefixed = res.detectedChats.find(
        (dc) => curId && (dc.chatId === `-100${curId}` || dc.chatId === `-${curId}`)
      );
      if (matchedUnprefixed) {
        setAdminChatId(matchedUnprefixed.chatId);
        setDirty(true);
      } else if (res.detectedChats.length === 1 && !curId) {
        setAdminChatId(res.detectedChats[0].chatId);
        setDirty(true);
      }
      showToast(res.message, res.detectedChats.length > 0 ? "success" : "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not detect Telegram Chat IDs.", "error");
    } finally {
      setDetectingChats(false);
    }
  };

  const handleRegisterMode = async (mode: "polling" | "webhook") => {
    setRegisteringWebhook(true);
    try {
      const res = await apiRequest<{ message: string; config: PublicTelegramBotConfig }>(
        "/api/admin/tg-bot/register-webhook",
        { method: "POST", body: { mode } }
      );
      hydrateForm(res.config);
      showToast(res.message, "success");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not switch Telegram mode.", "error");
    } finally {
      setRegisteringWebhook(false);
    }
  };

  const handleSyncUpdates = async () => {
    setSyncingUpdates(true);
    try {
      const res = await apiRequest<{ message: string; processedCount: number }>(
        "/api/admin/tg-bot/sync-updates",
        { method: "POST" }
      );
      showToast(res.message, res.processedCount > 0 ? "success" : "info");
      await fetchLive(true);
      onUpdated?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Sync failed.", "error");
    } finally {
      setSyncingUpdates(false);
    }
  };

  const handleSendBotMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgDraft.trim()) {
      showToast("Write a message to send to Telegram Bot.", "error");
      return;
    }
    setSendingMessage(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/admin/tg-bot/send-message", {
        method: "POST",
        body: {
          message: msgDraft.trim(),
          orderId: msgTargetOrderId || undefined,
          chatId: msgCustomChatId.trim() || undefined,
        },
      });
      showToast(res.message, "success");
      setMsgDraft("");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not send message.", "error");
      await fetchLive(true);
    } finally {
      setSendingMessage(false);
    }
  };

  const handlePushOrderToBot = async (order: ShopOrderRecord) => {
    setPushingOrderId(order.id);
    try {
      const res = await apiRequest<{ message: string }>("/api/admin/tg-bot/push-order", {
        method: "POST",
        body: { orderId: order.id },
      });
      showToast(res.message, "success");
      await fetchLive(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to push order to Telegram.", "error");
      await fetchLive(true);
    } finally {
      setPushingOrderId(null);
    }
  };

  const handleOrderAction = async (
    order: ShopOrderRecord,
    action: "approve" | "deliver" | "processing" | "cancel"
  ) => {
    const customText = (orderNotes[order.id] || "").trim();
    setBusyOrderId(order.id);
    try {
      const res = await apiRequest<{ message: string }>("/api/admin/tg-bot/order-action", {
        method: "POST",
        body: {
          orderId: order.id,
          action,
          customText: customText || undefined,
          syncToTelegram: true,
        },
      });
      showToast(res.message, "success");
      setOrderNotes((prev) => ({ ...prev, [order.id]: "" }));
      await fetchLive(true);
      onUpdated?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Order update failed.", "error");
    } finally {
      setBusyOrderId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const list = liveData?.digitalOrders || [];
    const q = orderSearch.trim().toLowerCase();
    return list.filter((ord) => {
      const status = ord.fulfillmentStatus || "pending_admin";
      if (orderFilter === "pending") {
        if (status === "delivered" || status === "auto_delivered" || status === "cancelled") {
          return false;
        }
      } else if (orderFilter === "delivered") {
        if (status !== "delivered" && status !== "auto_delivered") return false;
      } else if (orderFilter === "cancelled") {
        if (status !== "cancelled") return false;
      }
      if (!q) return true;
      return (
        ord.id.toLowerCase().includes(q) ||
        ord.itemTitle.toLowerCase().includes(q) ||
        ord.username.toLowerCase().includes(q) ||
        (ord.customerEmail || "").toLowerCase().includes(q) ||
        (ord.customerPhone || "").toLowerCase().includes(q) ||
        (ord.trxId || "").toLowerCase().includes(q)
      );
    });
  }, [liveData?.digitalOrders, orderFilter, orderSearch]);

  const filteredLogs = useMemo(() => {
    const list = liveData?.logs || [];
    return list.filter((log) => {
      if (logFilter === "all") return true;
      if (logFilter === "failed") return log.status === "failed";
      return log.eventType === logFilter;
    });
  }, [liveData?.logs, logFilter]);

  const cfg = liveData?.config;
  const stats = liveData?.stats || {
    totalLogs: 0,
    alertsSent: 0,
    manualMessages: 0,
    botActions: 0,
    failedCount: 0,
    digitalOrdersCount: 0,
    pendingDigitalCount: 0,
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Operations / TG Bot</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-semibold ${
                cfg?.lastHealthStatus === "connected"
                  ? "text-emerald-700"
                  : cfg?.lastHealthStatus === "error"
                  ? "text-rose-700"
                  : "text-amber-700"
              }`}
            >
              {cfg?.lastHealthStatus === "connected"
                ? `Connected${cfg.botUsername ? ` (@${cfg.botUsername})` : ""}`
                : cfg?.lastHealthStatus === "error"
                ? "Connection Error"
                : cfg?.lastHealthStatus === "disabled"
                ? "Bot Paused"
                : "Not Configured"}
            </span>
            {cfg?.lastCheckedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Checked {formatDateTime(cfg.lastCheckedAt)}</span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-lg font-bold text-slate-900">
            Telegram Bot &amp; Digital Order Control Center
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {cfg?.lastHealthMessage ||
              "Receive real-time digital product orders on Telegram with buyer details, and approve, deliver, or cancel directly from Telegram or below."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {cfg?.hasBotToken && (
            <button
              type="button"
              onClick={handleQuickToggleActive}
              disabled={saving}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                cfg.enabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              {cfg.enabled ? "Pause Bot" : "Activate Bot"}
            </button>
          )}
          <button
            type="button"
            onClick={handleSyncUpdates}
            disabled={syncingUpdates || !cfg?.hasBotToken}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingUpdates ? "animate-spin" : ""}`} />
            Sync Bot Updates
          </button>
          <button
            type="button"
            onClick={handleTestBot}
            disabled={testing || (!cfg?.hasBotToken && !botToken.trim()) || (!cfg?.adminChatId && !adminChatId.trim())}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#0B1221] hover:bg-slate-800 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-amber-400" />
            {testing ? "Testing..." : "Verify & Test Bot"}
          </button>
          <button
            type="button"
            onClick={() => fetchLive(false)}
            disabled={refreshing}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending Digital Orders</p>
          <p className="mt-1 text-2xl font-mono font-bold text-amber-700 tabular-nums">
            {stats.pendingDigitalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {stats.digitalOrdersCount} recent orders synced
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Order Alerts Pushed</p>
          <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {stats.alertsSent}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Auto-dispatched on checkout</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Bot Order Actions</p>
          <p className="mt-1 text-2xl font-mono font-bold text-emerald-700 tabular-nums">
            {stats.botActions}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Approve / Sent / Cancel executed</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Manual Messages Sent</p>
          <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {stats.manualMessages}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {stats.failedCount} delivery errors
          </p>
        </div>
      </div>

      {/* Two-Column Setup & Send Message to Bot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Bot Configuration */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Bot Credentials &amp; Order Automation</h3>
              <p className="text-xs text-slate-500">
                Create a bot via @BotFather on Telegram and paste your Bot Token &amp; Admin Chat ID.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => {
                setEnabled((v) => !v);
                setDirty(true);
              }}
              className={`inline-flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                enabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-300 bg-slate-100 text-slate-600"
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  enabled ? "bg-emerald-600" : "bg-slate-400"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                    enabled ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
              <span>{enabled ? "Bot Active" : "Bot Paused"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telegram Bot Token {cfg?.hasBotToken ? "(Saved)" : ""}
              </label>
              <div className="relative">
                <input
                  type={showToken ? "text" : "password"}
                  value={botToken}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setBotToken(nextVal);
                    if (nextVal.trim() && !cfg?.hasBotToken) {
                      setEnabled(true);
                    }
                    setDirty(true);
                  }}
                  placeholder={cfg?.hasBotToken ? "•••••••••••• (saved — enter new to replace)" : "123456789:ABCdef..."}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 pr-10 py-2 text-xs font-mono bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? "Hide bot token" : "Show bot token"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Admin / Order Group Chat ID
                </label>
                <button
                  type="button"
                  onClick={handleDetectChats}
                  disabled={detectingChats || (!cfg?.hasBotToken && !botToken.trim())}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800 disabled:opacity-40 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  {detectingChats ? "Scanning..." : "Detect Chat ID"}
                </button>
              </div>
              <input
                type="text"
                value={adminChatId}
                onChange={(e) => {
                  setAdminChatId(e.target.value);
                  setDirty(true);
                }}
                placeholder="Numeric ID e.g. 5829104312 or -1001234567890"
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono bg-white"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Open {cfg?.botUsername ? `@${cfg.botUsername}` : "your bot"} in Telegram, press{" "}
                <span className="font-mono font-semibold text-slate-700">/start</span>, then click{" "}
                <span className="font-semibold text-slate-700">Detect Chat ID</span>. Personal{" "}
                <span className="font-mono">@username</span> will cause Telegram &ldquo;chat not found&rdquo;.
              </p>
            </div>
          </div>

          {(cfg?.lastHealthStatus === "error" ||
            (cfg?.lastHealthMessage || "").toLowerCase().includes("chat not found")) && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900 space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                {cfg?.lastHealthMessage}
              </p>
              <p className="text-[11px] text-rose-800 leading-relaxed">
                Fix checklist: <strong>1)</strong> Open{" "}
                {cfg?.botUsername ? `@${cfg.botUsername}` : "your bot"} on Telegram and send{" "}
                <code className="px-1 py-0.5 bg-white/80 rounded border border-rose-200">/start</code> or{" "}
                <code className="px-1 py-0.5 bg-white/80 rounded border border-rose-200">/chatid</code>.{" "}
                <strong>2)</strong> Click <strong>Detect Chat ID</strong> to auto-fill your exact numeric Chat ID.{" "}
                <strong>3)</strong> Click <strong>Verify &amp; Test Bot</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {cfg?.botUsername && (
                  <a
                    href={`https://t.me/${cfg.botUsername.replace(/^@/, "")}?start=admin`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 hover:bg-rose-800 px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open @{cfg.botUsername.replace(/^@/, "")} &amp; Tap Start
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleDetectChats}
                  disabled={detectingChats || (!cfg?.hasBotToken && !botToken.trim())}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white hover:bg-rose-100/70 px-3 py-1.5 text-[11px] font-semibold text-rose-900 cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  {detectingChats ? "Scanning..." : "Detect Chat ID Now"}
                </button>
              </div>
            </div>
          )}

          {detectedChats.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  Detected Telegram Chats ({detectedChats.length}) — click to select Chat ID
                </p>
                <span className="text-[11px] text-slate-500">Most recent first</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detectedChats.map((dc) => {
                  const selected = adminChatId.trim() === dc.chatId;
                  return (
                    <button
                      key={dc.chatId}
                      type="button"
                      onClick={() => {
                        setAdminChatId(dc.chatId);
                        setDirty(true);
                        showToast(`Selected Chat ID ${dc.chatId} (${dc.displayName}). Click Verify & Test Bot.`, "info");
                      }}
                      className={`text-left rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer ${
                        selected
                          ? "border-amber-500 bg-white ring-1 ring-amber-400"
                          : "border-slate-200 bg-white hover:border-amber-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">{dc.displayName}</span>
                        <span className="font-mono text-[11px] font-bold text-amber-700 shrink-0">
                          {dc.chatId}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {dc.username ? `@${dc.username} · ` : ""}
                        {dc.type} · {dc.lastText}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Connection Mode Selector */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800">Receive Updates Mode</p>
                <p className="text-[11px] text-slate-500">
                  Polling works on all servers (including localhost/cPanel); Webhook pushes instantaneously on HTTPS domains.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setConnectionMode("polling");
                    setDirty(true);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    connectionMode === "polling"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Polling Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConnectionMode("webhook");
                    setDirty(true);
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    connectionMode === "webhook"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  HTTPS Webhook
                </button>
              </div>
            </div>

            {cfg?.webhookUrl && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                <span className="font-mono text-slate-600 truncate">
                  Webhook Endpoint: {cfg.webhookUrl}
                </span>
                <button
                  type="button"
                  onClick={() => handleRegisterMode(connectionMode)}
                  disabled={registeringWebhook || !cfg?.hasBotToken}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 px-2.5 py-1 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Webhook className="w-3.5 h-3.5" />
                  {registeringWebhook
                    ? "Applying..."
                    : connectionMode === "webhook"
                    ? "Register HTTPS Webhook"
                    : "Activate Polling"}
                </button>
              </div>
            )}
          </div>

          {/* Trigger Checkboxes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={notifyDigitalOrders}
                onChange={(e) => {
                  setNotifyDigitalOrders(e.target.checked);
                  setDirty(true);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-amber-500"
              />
              <span>
                <span className="font-semibold text-slate-800 block">Digital Order Alerts</span>
                <span className="text-[11px] text-slate-500">
                  Instant alert with buyer info on Digital &amp; Cyber Pack orders
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={notifyAllShopOrders}
                onChange={(e) => {
                  setNotifyAllShopOrders(e.target.checked);
                  setDirty(true);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-amber-500"
              />
              <span>
                <span className="font-semibold text-slate-800 block">All Shop Orders</span>
                <span className="text-[11px] text-slate-500">
                  Also send Physical, SMM &amp; On-Demand orders to Telegram
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={allowRemoteBotControl}
                onChange={(e) => {
                  setAllowRemoteBotControl(e.target.checked);
                  setDirty(true);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-amber-500"
              />
              <span>
                <span className="font-semibold text-slate-800 block">Remote Bot Controls</span>
                <span className="text-[11px] text-slate-500">
                  Enable Approve / Sent / Cancel buttons &amp; slash commands
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-500">
              {dirty ? "Unsaved changes ready to save." : "Settings synced with server."}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-5 py-2 text-xs font-bold text-slate-950 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving
                ? "Saving & Verifying..."
                : enabled
                ? "Save & Activate Bot"
                : "Save Configuration (Paused)"}
            </button>
          </div>
        </form>

        {/* Right: Send Message Directly to Telegram Bot */}
        <form
          onSubmit={handleSendBotMessage}
          className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3.5">
            <h3 className="text-sm font-bold text-slate-900">Send Message to Telegram Bot</h3>
            <p className="text-xs text-slate-500">
              Send custom messages, announcements, or linked digital order controls directly to the bot chat.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Message Text
            </label>
            <textarea
              rows={4}
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              placeholder="Write any message to send via Telegram Bot..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Attach Order Controls (Optional)
              </label>
              <select
                value={msgTargetOrderId}
                onChange={(e) => setMsgTargetOrderId(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">No order attached</option>
                {(liveData?.digitalOrders || []).slice(0, 20).map((ord) => (
                  <option key={ord.id} value={ord.id}>
                    #{ord.id.slice(-6).toUpperCase()} · {ord.itemTitle} (@{ord.username})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Chat ID (Optional Override)
              </label>
              <input
                type="text"
                value={msgCustomChatId}
                onChange={(e) => setMsgCustomChatId(e.target.value)}
                placeholder={cfg?.adminChatId || "Defaults to Admin Chat ID"}
                className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={sendingMessage || !cfg?.hasBotToken}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B1221] hover:bg-slate-800 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-amber-400" />
            {sendingMessage ? "Sending to Bot..." : "Send Message to Bot"}
          </button>

          {/* Supported Telegram Slash Commands Reference */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Supported Telegram Bot Commands:</p>
            <p>
              <code className="font-mono text-slate-900">/orders</code> — List recent digital orders
            </p>
            <p>
              <code className="font-mono text-slate-900">/order &lt;id&gt;</code> — Full buyer &amp; order details
            </p>
            <p>
              <code className="font-mono text-slate-900">/approve &lt;id&gt;</code> — Approve payment
            </p>
            <p>
              <code className="font-mono text-slate-900">/send &lt;id&gt; [key/link]</code> — Mark Product Sent &amp; email buyer
            </p>
            <p>
              <code className="font-mono text-slate-900">/cancel &lt;id&gt; [reason]</code> — Cancel &amp; refund wallet
            </p>
          </div>
        </form>
      </div>

      {/* Digital Product Orders — Full Details & Bot Control Queue */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Digital Product Orders — Full Buyer Details &amp; Bot Controls
            </h3>
            <p className="text-xs text-slate-500">
              Every action below executes identically to Telegram Bot commands and notifies both the buyer and Telegram.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Search user, order ID, email, TrxID..."
              className="min-h-[36px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white w-56"
            />
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "pending", label: "Pending" },
                  { id: "delivered", label: "Sent" },
                  { id: "cancelled", label: "Cancelled" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    orderFilter === f.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No matching digital product orders found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredOrders.map((ord) => {
              const status = ord.fulfillmentStatus || "pending_admin";
              const isBusy = busyOrderId === ord.id;
              const isPushing = pushingOrderId === ord.id;
              const isDone = status === "delivered" || status === "auto_delivered";
              const isCancelled = status === "cancelled";

              return (
                <div key={ord.id} className="p-5 hover:bg-slate-50/50 transition-colors space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    {/* Left: Order & Full Buyer Metadata */}
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono font-bold text-slate-900">
                          #{ord.id.slice(-6).toUpperCase()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getShopCategoryLabel(ord.category || "digital")}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            ord.paymentStatus === "paid"
                              ? "text-emerald-700"
                              : ord.paymentStatus === "rejected"
                              ? "text-rose-700"
                              : "text-amber-700"
                          }`}
                        >
                          Payment: {(ord.paymentStatus || "pending_verification").toUpperCase()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            isDone
                              ? "text-emerald-700"
                              : isCancelled
                              ? "text-rose-700"
                              : "text-amber-700"
                          }`}
                        >
                          {getFulfillmentStatusLabel(status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDateTime(ord.createdAt)}</span>
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{ord.itemTitle}</h4>
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatTaka(ord.amount, sym)}
                        </span>
                      </div>

                      {/* Full "Ke Order Korlo" Buyer Details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-xs text-slate-600">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate font-medium text-slate-800">
                            @{ord.username} ({ord.userId})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{ord.customerEmail || "No email"}</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono truncate">
                            {ord.customerPhone || ord.senderNumber || "No phone"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono truncate">
                            {ord.paymentMethod || "wallet"}
                            {ord.trxId ? ` · TrxID ${ord.trxId}` : ""}
                          </span>
                        </div>
                      </div>

                      {(ord.customNote || ord.targetLink || ord.gameUid || ord.deliveredContent || ord.processedBy) && (
                        <div className="pt-1 text-xs text-slate-600 space-y-0.5">
                          {ord.customNote && <p>Buyer Note: {ord.customNote}</p>}
                          {ord.targetLink && <p>Target Link: {ord.targetLink}</p>}
                          {ord.gameUid && <p>Game UID: {ord.gameUid}</p>}
                          {ord.deliveredContent && (
                            <p className="text-emerald-800 font-medium">
                              Delivered: {ord.deliveredContent}
                            </p>
                          )}
                          {ord.processedBy && (
                            <p className="text-[11px] text-slate-500">Processed by: {ord.processedBy}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Controls Bar */}
                  <div className="flex flex-col md:flex-row md:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={orderNotes[ord.id] || ""}
                      onChange={(e) =>
                        setOrderNotes((prev) => ({ ...prev, [ord.id]: e.target.value }))
                      }
                      placeholder="Optional delivery key, download link, or cancel reason..."
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isCancelled && ord.paymentStatus !== "paid" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOrderAction(ord, "approve")}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve Payment
                        </button>
                      )}
                      {!isCancelled && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOrderAction(ord, "deliver")}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B1221] hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5 text-amber-400" />
                          {isDone ? "Resend Product" : "Product Sent"}
                        </button>
                      )}
                      {!isCancelled && !isDone && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOrderAction(ord, "processing")}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Processing
                        </button>
                      )}
                      {!isCancelled && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOrderAction(ord, "cancel")}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isPushing || !cfg?.hasBotToken}
                        onClick={() => handlePushOrderToBot(ord)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-amber-900 whitespace-nowrap cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isPushing ? "Pushing..." : "Send to Bot"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Telegram Bot Activity & Command Logs */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Telegram Bot Activity &amp; Control Logs</h3>
            <p className="text-xs text-slate-500">
              Live audit log of outbound order alerts, custom bot messages, and remote Telegram actions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: "all", label: "All" },
                { id: "digital_order_alert", label: "Order Alerts" },
                { id: "order_action", label: "Order Actions" },
                { id: "manual_message", label: "Messages" },
                { id: "webhook_command", label: "Commands" },
                { id: "failed", label: "Failed" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLogFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  logFilter === f.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No Telegram Bot activity logs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Time</th>
                  <th className="py-2.5 px-4 font-semibold">Event</th>
                  <th className="py-2.5 px-4 font-semibold">Order</th>
                  <th className="py-2.5 px-4 font-semibold">Chat ID</th>
                  <th className="py-2.5 px-4 font-semibold">Details</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                      {formatEventLabel(log.eventType)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {log.orderId ? `#${log.orderId.slice(-6).toUpperCase()}` : "—"}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {log.chatId || "—"}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-md truncate">
                      {log.messagePreview}
                      {log.errorMessage ? ` — ${log.errorMessage}` : ""}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold whitespace-nowrap">
                      {log.status === "failed" ? (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Failed
                        </span>
                      ) : log.status === "applied" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Applied
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <Check className="w-3.5 h-3.5" />
                          {log.status === "received" ? "Received" : "Sent"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
