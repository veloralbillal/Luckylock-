import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  Check,
  CheckCircle2,
  Clock,
  CloudDownload,
  Copy,
  Key,
  Radio,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Wifi,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

interface SmsDevice {
  device: string;
  lastSender: string;
  lastMessage: string;
  lastSeenAt: string;
  smsCount: number;
  source: "direct" | "remote_sync";
}

interface SmsConfig {
  enabled: boolean;
  secretKey: string;
  autoMatchOrders: boolean;
  matchTimeoutSeconds: number;
  remoteSyncEnabled?: boolean;
  remoteViewUrl?: string;
  lastSyncedAt?: string | null;
  lastSyncStatus?: "ok" | "error" | "idle";
  lastSyncMessage?: string;
  updatedAt: string;
}

interface SmsLog {
  id: string;
  receivedAt: string;
  sender: string;
  device: string;
  message: string;
  source?: "direct" | "remote_sync";
  matchedOrderId: string | null;
  matchedAction: string | null;
  createdAt: string;
}

interface PendingOrder {
  id: string;
  type: "deposit" | "shop_order";
  username: string;
  amount: number;
  gateway: string;
  senderNumber: string;
  trxId: string;
  createdAt: string;
}

interface SyncInfo {
  syncedCount: number;
  matchedCount: number;
  status: "ok" | "error" | "skipped";
  message: string;
  lastCheckedAt?: string;
}

function formatDeviceSeen(raw: string): string {
  if (!raw) return "Unknown";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString();
}

function isRecentlyActive(raw: string): boolean {
  const ts = new Date(raw).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= 24 * 60 * 60 * 1000;
}

interface AdminSmsWorkspaceProps {
  onOpenStore?: () => void;
}

export function AdminSmsWorkspace({ onOpenStore }: AdminSmsWorkspaceProps = {}) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [syncingRemote, setSyncingRemote] = useState(false);
  const [config, setConfig] = useState<SmsConfig>({
    enabled: true,
    secretKey: "HSJZzuaM-FqvesVRdZszidpf_unwf86m",
    autoMatchOrders: true,
    matchTimeoutSeconds: 300,
    remoteSyncEnabled: true,
    remoteViewUrl:
      "https://api.veloralbillal.top/sms-view.php?key=HSJZzuaM-FqvesVRdZszidpf_unwf86m",
    lastSyncedAt: null,
    lastSyncStatus: "idle",
    lastSyncMessage: "",
    updatedAt: new Date().toISOString(),
  });
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [devices, setDevices] = useState<SmsDevice[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [syncInfo, setSyncInfo] = useState<SyncInfo | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const configDirtyRef = useRef(false);
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);
  const [testSmsMessage, setTestSmsMessage] = useState(
    "You have received Tk 500.00 from 01711223344. TrxID BKA9X42100P at 06/12/2026 12:30."
  );
  const [testSmsSender, setTestSmsSender] = useState("bKash");
  const [testingSms, setTestingSms] = useState(false);

  const receiverUrl = `${window.location.origin}/api/sms/receiver`;

  const updateConfigField = (patch: Partial<SmsConfig>) => {
    configDirtyRef.current = true;
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const fetchData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const res = await apiRequest<{
          success: boolean;
          config: SmsConfig;
          logs: SmsLog[];
          devices?: SmsDevice[];
          pendingOrders: PendingOrder[];
          syncInfo?: SyncInfo;
        }>("/api/admin/sms/data");
        if (res && res.success) {
          if (!silent || !configDirtyRef.current) {
            setConfig(res.config);
            if (!silent) configDirtyRef.current = false;
          } else {
            setConfig((prev) => ({
              ...prev,
              lastSyncedAt: res.config.lastSyncedAt,
              lastSyncStatus: res.config.lastSyncStatus,
              lastSyncMessage: res.config.lastSyncMessage,
            }));
          }
          setLogs(res.logs || []);
          setDevices(res.devices || []);
          setPendingOrders(res.pendingOrders || []);
          if (res.syncInfo) setSyncInfo(res.syncInfo);
        }
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Failed to load SMS forwarder data",
            "error"
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    if (!liveSyncEnabled) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchData(true);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchData, liveSyncEnabled]);

  useRealtimeEvents(["sms:updated", "ws:reconnected", "tab:visible"], () => {
    void fetchData(true);
  });

  const handleSyncRemote = async () => {
    try {
      setSyncingRemote(true);
      const res = await apiRequest<{
        success: boolean;
        message: string;
        syncInfo?: SyncInfo;
        config?: SmsConfig;
        logs?: SmsLog[];
        devices?: SmsDevice[];
      }>("/api/admin/sms/sync", { method: "POST" });
      if (res.config) setConfig(res.config);
      if (res.logs) setLogs(res.logs);
      if (res.devices) setDevices(res.devices);
      if (res.syncInfo) setSyncInfo(res.syncInfo);
      if (res.success) {
        showToast(res.message || "Remote PHP SMS logs synced.", "success");
        void fetchData(true);
      } else {
        showToast(res.message || "Remote PHP sync failed.", "error");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Remote sync failed", "error");
    } finally {
      setSyncingRemote(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const res = await apiRequest<{ success: boolean; config: SmsConfig }>(
        "/api/admin/sms/config",
        {
          method: "PUT",
          body: config,
        }
      );
      if (res && res.success) {
        setConfig(res.config);
        configDirtyRef.current = false;
        showToast("SMS Forwarder configuration updated successfully!", "success");
        void fetchData(true);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update configuration", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestSms = async () => {
    try {
      setTestingSms(true);
      const res = await apiRequest<{ success: boolean; matched: boolean; message?: string }>(
        "/api/sms/receiver",
        {
          method: "POST",
          headers: {
            "X-Api-Key": config.secretKey,
          },
          body: {
            sender: testSmsSender,
            message: testSmsMessage,
            received_at: new Date().toISOString().replace("T", " ").substring(0, 19),
            device: "Admin Simulator Device",
          },
        }
      );
      if (res && res.success) {
        showToast(
          res.matched
            ? "Test SMS received and successfully auto-matched pending order!"
            : "Test SMS received and logged successfully.",
          "success"
        );
        void fetchData(true);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to submit test SMS", "error");
    } finally {
      setTestingSms(false);
    }
  };

  const handleManualMatch = async (smsId: string, orderId: string) => {
    try {
      const res = await apiRequest<{ success: boolean }>("/api/admin/sms/manual-match", {
        method: "POST",
        body: { smsId, orderId },
      });
      if (res && res.success) {
        showToast("SMS successfully matched and order completed!", "success");
        void fetchData(true);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to manually match SMS", "error");
    }
  };

  const filteredLogs = logs.filter(
    (l) =>
      l.sender.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.device.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.matchedOrderId && l.matchedOrderId.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-blue-800/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-600/30 border border-blue-400/30 rounded-xl">
              <Smartphone className="w-8 h-8 text-blue-300" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                SMS Forwarder &amp; Auto-Match Payment
              </h2>
              <p className="text-blue-200 text-sm mt-1">
                Live Android forwarding devices, Remote PHP sync (<code>sms-view.php</code>), and
                instant bKash/Nagad/Rocket order verification.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLiveSyncEnabled((prev) => !prev)}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-medium transition shadow-lg text-xs cursor-pointer border ${
              liveSyncEnabled
                ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                liveSyncEnabled ? "bg-emerald-400 animate-ping" : "bg-slate-500"
              }`}
            />
            {liveSyncEnabled ? "Live Sync ON (3s)" : "Live Sync Paused"}
          </button>
          <button
            type="button"
            onClick={handleSyncRemote}
            disabled={syncingRemote}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl font-medium transition shadow-lg text-sm cursor-pointer"
          >
            <CloudDownload className={`w-4 h-4 ${syncingRemote ? "animate-bounce" : ""}`} />
            {syncingRemote ? "Syncing PHP..." : "Sync Remote PHP"}
          </button>
          {onOpenStore && (
            <button
              type="button"
              onClick={onOpenStore}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium transition shadow-lg text-sm cursor-pointer whitespace-nowrap"
            >
              <Archive className="w-4 h-4" />
              Message Store ({logs.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchData(false)}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition shadow-lg text-sm cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Connected Forwarding Devices */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wifi className="w-5 h-5 text-emerald-500" />
              Connected Forwarding Devices ({devices.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active Android phones sending SMS directly or via your remote PHP receiver.
            </p>
          </div>
          {syncInfo && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                syncInfo.status === "ok"
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                  : syncInfo.status === "error"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {syncInfo.message}
            </span>
          )}
        </div>

        {devices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No forwarding device detected yet. Send a test SMS from your Android SMS Forwarder app
            or click <strong className="text-slate-700 dark:text-slate-200">Sync Remote PHP</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {devices.map((dev) => {
              const online = isRecentlyActive(dev.lastSeenAt);
              return (
                <div
                  key={dev.device}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate font-mono">
                          {dev.device}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span
                            className={`inline-block w-2 h-2 rounded-full ${
                              online ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                            }`}
                          />
                          {online ? "Active" : "Idle"} · {dev.smsCount} SMS
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-md shrink-0 ${
                        dev.source === "remote_sync"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                      }`}
                    >
                      {dev.source === "remote_sync" ? "Remote PHP" : "Direct App"}
                    </span>
                  </div>

                  <div className="text-xs bg-white dark:bg-slate-900/80 rounded-lg border border-slate-200/80 dark:border-slate-700/80 p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Last Sender:{" "}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {dev.lastSender}
                        </strong>
                      </span>
                      <span className="truncate">{formatDeviceSeen(dev.lastSeenAt)}</span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                      {dev.lastMessage}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grid: Config & Instructions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configuration Form */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Key className="w-5 h-5 text-indigo-500" />
                Gateway Configuration
              </h3>
              <span
                className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                  config.enabled
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                }`}
              >
                {config.enabled ? "Active" : "Disabled"}
              </span>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Forwarder Status
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.enabled}
                      onChange={(e) => updateConfigField({ enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                  </label>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {config.enabled ? "Receiving incoming SMS" : "Paused"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Secret API Key
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={config.secretKey}
                    onChange={(e) => updateConfigField({ secretKey: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(config.secretKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                      showToast("Secret key copied to clipboard", "success");
                    }}
                    className="p-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition cursor-pointer"
                    title="Copy Key"
                  >
                    {copiedKey ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Remote PHP View Auto-Sync
                </label>
                <div className="flex items-center gap-3 mb-2">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.remoteSyncEnabled !== false}
                      onChange={(e) =>
                        updateConfigField({ remoteSyncEnabled: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
                  </label>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {config.remoteSyncEnabled !== false ? "Pulling sms-view.php" : "Remote sync off"}
                  </span>
                </div>
                <input
                  type="url"
                  value={config.remoteViewUrl || ""}
                  onChange={(e) => updateConfigField({ remoteViewUrl: e.target.value })}
                  placeholder="https://api.example.com/sms-view.php?key=..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {config.lastSyncMessage && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Status: {config.lastSyncMessage}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Auto-Match Orders
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.autoMatchOrders}
                      onChange={(e) => updateConfigField({ autoMatchOrders: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                  </label>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {config.autoMatchOrders ? "Instant Auto-Complete Enabled" : "Manual Only"}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Match Window (Seconds)
                </label>
                <input
                  type="number"
                  min="60"
                  max="1800"
                  value={config.matchTimeoutSeconds}
                  onChange={(e) =>
                    updateConfigField({
                      matchTimeoutSeconds: parseInt(e.target.value, 10) || 300,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingConfig}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition shadow-sm text-sm cursor-pointer"
              >
                {savingConfig ? "Saving..." : "Save Configuration"}
              </button>
            </form>
          </div>
        </div>

        {/* Instructions & Receiver URL */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <Radio className="w-5 h-5 text-blue-500" />
              Android SMS Forwarder Connection Setup
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              In your Android SMS Forwarder app, set <strong>API URL</strong> to{" "}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                https://api.veloralbillal.top/sms-receiver.php
              </code>{" "}
              and keep <strong>Remote PHP View Auto-Sync</strong> enabled on the left. This server
              pulls new SMS from your cPanel endpoint every <strong>3 seconds</strong> in real time.
            </p>
          </div>

          {window.location.hostname.includes("ais-dev-") ||
          window.location.hostname.endsWith(".run.app") ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <p className="font-bold">
                Preview Mode Notice: Do NOT put the <code>ais-dev-*.run.app</code> URL in your
                Android app
              </p>
              <p>
                Preview URLs are protected by Google login cookies — your Android app will see{" "}
                <code>HTTP 200</code> from the login cookie redirect page without ever reaching this
                server. Keep your app pointed to{" "}
                <strong className="font-mono">
                  https://api.veloralbillal.top/sms-receiver.php
                </strong>{" "}
                while testing here, and use the direct webhook URL below only after deploying to
                your own public domain.
              </p>
            </div>
          ) : null}

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
              Direct Webhook Receiver URL (For Custom Domain Deployment Only)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={receiverUrl}
                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-700 dark:text-slate-300"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(receiverUrl);
                  setCopiedUrl(true);
                  setTimeout(() => setCopiedUrl(false), 2000);
                  showToast("Receiver URL copied to clipboard", "success");
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition text-sm flex items-center gap-2 shrink-0 cursor-pointer"
              >
                {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedUrl ? "Copied" : "Copy URL"}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recommended Android App Endpoint:{" "}
              <code className="font-mono">https://api.veloralbillal.top/sms-receiver.php</code>
            </p>
          </div>

          {/* Test SMS Simulator */}
          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Send className="w-4 h-4 text-indigo-500" />
              Test SMS Simulator
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Sender
                </label>
                <input
                  type="text"
                  value={testSmsSender}
                  onChange={(e) => setTestSmsSender(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  SMS Message Text
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testSmsMessage}
                    onChange={(e) => setTestSmsMessage(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleTestSms}
                    disabled={testingSms}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium shrink-0 transition cursor-pointer"
                  >
                    {testingSms ? "Testing..." : "Simulate"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pending Orders Waiting for Payment Match */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500 animate-pulse" />
              Pending Payments &amp; Orders ({pendingOrders.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Orders awaiting SMS arrival or manual matching. Auto-fetch checks incoming SMS before
              falling back to manual verification.
            </p>
          </div>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-sm">
            No pending payments or orders currently waiting for SMS verification.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Gateway</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Sender Number</th>
                  <th className="py-3 px-4">TrxID</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold rounded-full ${
                          ord.type === "deposit"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            : "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"
                        }`}
                      >
                        {ord.type === "deposit" ? "Deposit" : "Shop Order"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                      {ord.username}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                      {ord.gateway}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                      {formatTaka(ord.amount)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 text-xs">
                      {ord.senderNumber || "N/A"}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400 text-xs">
                      {ord.trxId || "N/A"}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {new Date(ord.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-xs text-amber-600 dark:text-amber-400 font-medium flex items-center justify-end gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
                        Manual / Waiting SMS
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Received SMS Logs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-indigo-500" />
              Incoming SMS Logs ({logs.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live feed of all test and payment SMS messages from connected Android devices and
              remote PHP sync.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {onOpenStore && (
              <button
                type="button"
                onClick={onOpenStore}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition whitespace-nowrap cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                Open Store &amp; Manage ({logs.length})
              </button>
            )}
            <div className="relative flex-1 sm:w-72">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search sender, device, TrxID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <Radio className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No SMS messages found in logs matching your search.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Received Time</th>
                  <th className="py-3 px-4">Sender</th>
                  <th className="py-3 px-4">Device / Source</th>
                  <th className="py-3 px-4">Message Content</th>
                  <th className="py-3 px-4">Match Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                {filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {log.receivedAt || new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {log.sender}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                          {log.device || "Android Device"}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {log.source === "remote_sync" ? "Remote PHP" : "Direct"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 font-mono max-w-md break-words">
                      {log.message}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.matchedOrderId ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 text-xs font-semibold rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Matched ({log.matchedOrderId.substring(0, 8)}...)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 text-xs font-medium rounded-full">
                          Unmatched
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!log.matchedOrderId && pendingOrders.length > 0 && (
                        <select
                          onChange={(e) => {
                            if (e.target.value) {
                              void handleManualMatch(log.id, e.target.value);
                              e.target.value = "";
                            }
                          }}
                          defaultValue=""
                          className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-medium cursor-pointer"
                        >
                          <option value="" disabled>
                            Link to Pending Order...
                          </option>
                          {pendingOrders.map((ord) => (
                            <option key={ord.id} value={ord.id}>
                              {ord.type === "deposit" ? "Dep" : "Shop"} — {ord.username} (
                              {formatTaka(ord.amount)})
                            </option>
                          ))}
                        </select>
                      )}
                      {log.matchedOrderId && (
                        <span className="text-xs text-slate-400 font-medium">Completed</span>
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
