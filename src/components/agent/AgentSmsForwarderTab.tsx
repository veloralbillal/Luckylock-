import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Wifi,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import type {
  AgentSmsDataResponse,
  AgentSmsDeviceRecord,
  AgentSmsForwarderConfig,
  AgentSmsLogRecord,
  AgentSmsPendingOrder,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

const MOBILE_BRAND_OPTIONS = [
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

function formatSeenTime(raw: string): string {
  if (!raw) return "Never";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString();
}

function isDeviceOnlineRecently(raw: string): boolean {
  const ts = new Date(raw).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= 24 * 60 * 60 * 1000;
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 12) return "••••••••••••";
  return `${key.slice(0, 8)}••••••••••••${key.slice(-4)}`;
}

interface AgentSmsForwarderTabProps {
  currencySymbol: string;
  agentUsername: string;
  onOrdersChanged?: () => void;
}

export function AgentSmsForwarderTab({
  currencySymbol,
  agentUsername,
  onOrdersChanged,
}: AgentSmsForwarderTabProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<AgentSmsForwarderConfig>({
    agentId: "",
    agentUsername,
    enabled: true,
    secretKey: "",
    mobileBrand: "Auto-Detect",
    deviceModel: "",
    simLabel: "SIM 1",
    autoMatchOrders: true,
    matchTimeoutSeconds: 300,
    remoteSyncEnabled: true,
    remoteViewUrl: "",
    lastSyncedAt: null,
    lastSyncStatus: "idle",
    lastSyncMessage: "",
    devices: [],
    lastConnectedAt: null,
    lastConnectedDevice: null,
    updatedAt: new Date().toISOString(),
  });
  const [logs, setLogs] = useState<AgentSmsLogRecord[]>([]);
  const [devices, setDevices] = useState<AgentSmsDeviceRecord[]>([]);
  const [pendingOrders, setPendingOrders] = useState<AgentSmsPendingOrder[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingRemote, setSyncingRemote] = useState(false);
  const [sharedBridgeActive, setSharedBridgeActive] = useState(false);
  const [regeneratingKey, setRegeneratingKey] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [testingSms, setTestingSms] = useState(false);
  const [probingWebhook, setProbingWebhook] = useState(false);
  const [probeStatus, setProbeStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testSender, setTestSender] = useState("bKash");
  const [testMessage, setTestMessage] = useState(
    "You have received Tk 500.00 from 01711223344. TrxID AGX928371K."
  );
  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const configDirtyRef = useRef(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const isEphemeralPreview = origin.includes("ais-dev-") || origin.includes("localhost");
  const receiverEndpoint = `${origin}/api/sms/receiver`;
  const agentLoginEndpoint = `${origin}/api/agent/sms/login`;
  const effectiveBrandParam =
    config.mobileBrand && config.mobileBrand !== "Auto-Detect" ? config.mobileBrand : "Samsung";
  const quickConnectUrl = config.secretKey
    ? `${receiverEndpoint}?key=${encodeURIComponent(config.secretKey)}&brand=${encodeURIComponent(
        effectiveBrandParam
      )}${config.deviceModel ? `&model=${encodeURIComponent(config.deviceModel)}` : ""}`
    : receiverEndpoint;
  const agentPollLoginUrl = config.secretKey
    ? `${agentLoginEndpoint}?key=${encodeURIComponent(config.secretKey)}&brand=${encodeURIComponent(
        effectiveBrandParam
      )}`
    : agentLoginEndpoint;

  const phpReceiverBridgeCode = `<?php
// Universal Multi-Key sms-receiver.php (Admin + Agent agk_* Random Keys + App Login Ping)
define('ADMIN_SECRET_KEY', 'HSJZzuaM-FqvesVRdZszidpf_unwf86m');
define('LOG_FILE', __DIR__ . '/sms_log.txt');
header('Content-Type: application/json; charset=utf-8');

$raw = file_get_contents('php://input');
$data = json_decode($raw ?: '', true);
if (!is_array($data)) { $data = $_POST ?: []; }

$headers = function_exists('getallheaders') ? getallheaders() : [];
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? '');
$apiKey = trim((string)(
  $_SERVER['HTTP_X_API_KEY']
  ?? $_SERVER['HTTP_X_SECRET_KEY']
  ?? $_SERVER['HTTP_SECRET_KEY']
  ?? $_GET['key'] ?? $_GET['secret_key'] ?? $_GET['api_key']
  ?? $data['key'] ?? $data['secret_key'] ?? $data['api_key'] ?? ''
));
if ($apiKey === '' && stripos($authHeader, 'Bearer ') === 0) {
  $apiKey = trim(substr($authHeader, 7));
}
$isMaster = ($apiKey !== '' && hash_equals(ADMIN_SECRET_KEY, $apiKey));
$isAgentKey = ($apiKey !== '' && preg_match('/^agk_[A-Za-z0-9_-]{8,}$/', $apiKey));
if (!$isMaster && !$isAgentKey) {
  http_response_code(403);
  echo json_encode(['success' => false, 'error' => 'Wrong secret key']);
  exit;
}

$sender = substr(trim((string)($data['sender'] ?? $_GET['sender'] ?? 'AGENT_LOGIN')), 0, 50);
$message = trim((string)($data['message'] ?? $data['msg'] ?? $_GET['message'] ?? ''));
$brand = substr(trim((string)($data['brand'] ?? $data['mobileBrand'] ?? $_GET['brand'] ?? '')), 0, 40);
$model = substr(trim((string)($data['model'] ?? $data['deviceModel'] ?? $_GET['model'] ?? '')), 0, 60);
$device = substr(trim((string)($data['device'] ?? $_GET['device'] ?? ($brand ? trim("$brand $model") : 'Android Phone'))), 0, 80);
$receivedAt = trim((string)($data['received_at'] ?? $_GET['received_at'] ?? date('Y-m-d H:i:s')));

$record = json_encode([
  'received_at' => $receivedAt,
  'sender' => $message === '' ? 'AGENT_LOGIN' : $sender,
  'device' => $device,
  'brand' => $brand,
  'model' => $model,
  'key' => $apiKey,
  'action' => $message === '' ? 'login' : 'sms',
  'message' => $message === '' ? 'APP_LOGIN' : $message,
], JSON_UNESCAPED_UNICODE) . PHP_EOL;
file_put_contents(LOG_FILE, $record, FILE_APPEND | LOCK_EX);

echo json_encode([
  'success' => true,
  'verified' => true,
  'loggedIn' => true,
  'connected' => true,
  'scope' => $isAgentKey ? 'agent' : 'admin',
  'brand' => $brand,
  'saved' => true,
]);`;

  const phpViewBridgeCode = `<?php
// Universal Multi-Key sms-view.php (Polled every 3s by Server in Dev Mode)
define('ADMIN_SECRET_KEY', 'HSJZzuaM-FqvesVRdZszidpf_unwf86m');
define('LOG_FILE', __DIR__ . '/sms_log.txt');
$key = trim((string)($_GET['key'] ?? $_SERVER['HTTP_X_API_KEY'] ?? ''));
$isMaster = ($key !== '' && hash_equals(ADMIN_SECRET_KEY, $key));
$isAgentKey = ($key !== '' && preg_match('/^agk_[A-Za-z0-9_-]{8,}$/', $key));
if (!$isMaster && !$isAgentKey) {
  http_response_code(403);
  echo 'Wrong key';
  exit;
}
$lines = file_exists(LOG_FILE) ? file(LOG_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : [];
$lines = array_reverse($lines);
$rows = [];
foreach ($lines as $line) {
  $d = json_decode($line, true);
  if (!is_array($d)) continue;
  if ($isAgentKey && !hash_equals((string)($d['key'] ?? ''), $key)) continue;
  $rows[] = $d;
}
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['success' => true, 'logs' => $rows], JSON_UNESCAPED_UNICODE);`;

  const updateConfigField = (patch: Partial<AgentSmsForwarderConfig>) => {
    configDirtyRef.current = true;
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const copyValue = (id: string, value: string, label: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedId(id);
    showToast(`${label} copied to clipboard.`, "success");
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  const fetchData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const res = await apiRequest<AgentSmsDataResponse>("/api/agent/sms/data");
        if (res && res.success) {
          if (!silent || !configDirtyRef.current) {
            setConfig(res.config);
            if (!silent) configDirtyRef.current = false;
          } else {
            setConfig((prev) => ({
              ...prev,
              secretKey: res.config.secretKey,
              devices: res.config.devices,
              lastConnectedAt: res.config.lastConnectedAt,
              lastConnectedDevice: res.config.lastConnectedDevice,
              lastSyncedAt: res.config.lastSyncedAt,
              lastSyncStatus: res.config.lastSyncStatus,
              lastSyncMessage: res.config.lastSyncMessage,
            }));
          }
          setLogs(res.logs || []);
          setDevices(res.devices || []);
          setPendingOrders(res.pendingOrders || []);
          setSharedBridgeActive(Boolean(res.sharedBridgeActive));
        }
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Failed to load Agent SMS Forwarder data.",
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
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchData(true);
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [fetchData, liveSyncEnabled]);

  useRealtimeEvents(["agent:sms_updated", "ws:reconnected", "tab:visible"], () => {
    void fetchData(true);
  });

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const res = await apiRequest<{
        success: boolean;
        config: AgentSmsForwarderConfig;
        message?: string;
      }>("/api/agent/sms/config", {
        method: "PUT",
        body: {
          enabled: config.enabled,
          mobileBrand: config.mobileBrand,
          deviceModel: config.deviceModel,
          simLabel: config.simLabel,
          autoMatchOrders: config.autoMatchOrders,
          matchTimeoutSeconds: config.matchTimeoutSeconds,
          remoteSyncEnabled: config.remoteSyncEnabled !== false,
          remoteViewUrl: (config.remoteViewUrl || "").trim(),
        },
      });
      if (res.success && res.config) {
        setConfig(res.config);
        configDirtyRef.current = false;
        showToast(res.message || "Mobile brand & remote polling settings saved.", "success");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save settings.", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSyncRemote = async () => {
    const cleanUrl = (config.remoteViewUrl || "").trim();
    if (!cleanUrl && !sharedBridgeActive) {
      showToast("Enter your Remote PHP View URL first.", "error");
      return;
    }
    try {
      setSyncingRemote(true);
      if (configDirtyRef.current) {
        const saveRes = await apiRequest<{
          success: boolean;
          config: AgentSmsForwarderConfig;
        }>("/api/agent/sms/config", {
          method: "PUT",
          body: {
            enabled: config.enabled,
            mobileBrand: config.mobileBrand,
            deviceModel: config.deviceModel,
            simLabel: config.simLabel,
            autoMatchOrders: config.autoMatchOrders,
            matchTimeoutSeconds: config.matchTimeoutSeconds,
            remoteSyncEnabled: config.remoteSyncEnabled !== false,
            remoteViewUrl: cleanUrl,
          },
        });
        if (saveRes.success && saveRes.config) {
          setConfig(saveRes.config);
          configDirtyRef.current = false;
        }
      }
      const res = await apiRequest<{
        success: boolean;
        message?: string;
        config?: AgentSmsForwarderConfig;
        logs?: AgentSmsLogRecord[];
        devices?: AgentSmsDeviceRecord[];
      }>("/api/agent/sms/sync", { method: "POST" });
      if (res.config) setConfig(res.config);
      if (res.logs) setLogs(res.logs);
      if (res.devices) setDevices(res.devices);
      showToast(res.message || (res.success ? "Remote SMS pulled!" : "Sync failed."), res.success ? "success" : "error");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not pull remote SMS.", "error");
    } finally {
      setSyncingRemote(false);
    }
  };

  const handleRegenerateKey = async () => {
    try {
      setRegeneratingKey(true);
      const res = await apiRequest<{
        success: boolean;
        config: AgentSmsForwarderConfig;
        message?: string;
      }>("/api/agent/sms/regenerate-key", {
        method: "POST",
      });
      if (res.success && res.config) {
        setConfig(res.config);
        setRevealKey(true);
        showToast(res.message || "New random connection key generated.", "success");
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not generate new random key.",
        "error"
      );
    } finally {
      setRegeneratingKey(false);
    }
  };

  const handleTestSms = async () => {
    if (!testMessage.trim()) {
      showToast("Enter a sample SMS message to test.", "error");
      return;
    }
    try {
      setTestingSms(true);
      const res = await apiRequest<{
        success: boolean;
        matched: boolean;
        message?: string;
      }>("/api/agent/sms/test", {
        method: "POST",
        body: {
          sender: testSender.trim() || "bKash",
          message: testMessage.trim(),
          mobileBrand: config.mobileBrand,
          deviceModel: config.deviceModel,
        },
      });
      if (res.success) {
        showToast(
          res.message || (res.matched ? "Matched Cash-In order!" : "Test SMS logged."),
          "success"
        );
        void fetchData(true);
        if (res.matched) onOrdersChanged?.();
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Test SMS failed.", "error");
    } finally {
      setTestingSms(false);
    }
  };

  const handleProbeLiveWebhook = async () => {
    if (!config.secretKey) {
      showToast("Generate your random key first.", "error");
      return;
    }
    try {
      setProbingWebhook(true);
      setProbeStatus(null);
      const res = await fetch(receiverEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Api-Key": config.secretKey,
        },
        body: JSON.stringify({
          sender: testSender.trim() || "bKash",
          message: testMessage.trim() || "Live Webhook Connection Test",
          brand: effectiveBrandParam,
          model: config.deviceModel || "Web Diagnostic",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        scope?: string;
        mobileBrand?: string;
        error?: string;
        message?: string;
      };
      if (res.ok && json.success) {
        setProbeStatus({
          ok: true,
          text: `HTTP ${res.status} OK · Connected (${json.mobileBrand || effectiveBrandParam}) · Saved`,
        });
        showToast("Webhook URL & Random Key verified (HTTP 200 OK)!", "success");
        void fetchData(true);
      } else {
        const msg = json.error || json.message || `HTTP ${res.status}`;
        setProbeStatus({ ok: false, text: `HTTP ${res.status}: ${msg}` });
        showToast(`Webhook returned HTTP ${res.status}: ${msg}`, "error");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Connection failed";
      setProbeStatus({ ok: false, text: msg });
      showToast(msg, "error");
    } finally {
      setProbingWebhook(false);
    }
  };

  const handleManualMatch = async (smsId: string, orderId: string) => {
    if (!orderId) return;
    try {
      setMatchingId(smsId);
      const res = await apiRequest<{ success: boolean; message?: string }>(
        "/api/agent/sms/manual-match",
        {
          method: "POST",
          body: { smsId, orderId },
        }
      );
      if (res.success) {
        showToast(res.message || "Cash-In order verified & credited.", "success");
        void fetchData(true);
        onOrdersChanged?.();
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Manual match failed.", "error");
    } finally {
      setMatchingId(null);
    }
  };

  const handleDeleteLog = async (smsId: string) => {
    try {
      setDeletingId(smsId);
      const res = await apiRequest<{ success: boolean }>(`/api/agent/sms/logs/${smsId}`, {
        method: "DELETE",
      });
      if (res.success) {
        setLogs((prev) => prev.filter((item) => item.id !== smsId));
        showToast("SMS entry removed.", "success");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not delete SMS log.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredLogs = logs.filter((l) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      l.sender.toLowerCase().includes(q) ||
      l.message.toLowerCase().includes(q) ||
      l.device.toLowerCase().includes(q) ||
      l.mobileBrand.toLowerCase().includes(q) ||
      (l.matchedOrderId && l.matchedOrderId.toLowerCase().includes(q))
    );
  });

  const activeDeviceCount = devices.filter((d) => isDeviceOnlineRecently(d.lastSeenAt)).length;
  const matchedLogsCount = logs.filter((l) => Boolean(l.matchedOrderId)).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-[#0A1038] via-[#0E154B] to-[#080C2D] p-5 sm:p-6 shadow-[0_14px_38px_rgba(3,5,24,0.65)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Smartphone className="w-4 h-4 text-[#FACC15]" />
              <span>Agent Mobile SMS Forwarder</span>
              <span className="text-indigo-300/60">·</span>
              <span className={config.enabled ? "text-emerald-300" : "text-rose-300"}>
                {config.enabled ? "Active" : "Paused"}
              </span>
              <span className="text-indigo-300/60">·</span>
              <span className="text-cyan-300">
                Brand: {config.mobileBrand || "Auto-Detect"}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Random Key & Mobile Brand Auto-Match
            </h2>
            <p className="text-sm text-indigo-100/75 max-w-2xl">
              Connect your own Android phone directly to your Agent Desk using a unique random connection key. Admin system keys stay completely isolated, and incoming bKash/Nagad/Rocket SMS match only your Cash-In orders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLiveSyncEnabled((prev) => !prev)}
              className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                liveSyncEnabled
                  ? "border-emerald-400/45 bg-emerald-950/60 text-emerald-200"
                  : "border-indigo-400/30 bg-[#050922] text-slate-300"
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {liveSyncEnabled ? "Live Sync On" : "Live Sync Paused"}
            </button>
            <button
              type="button"
              onClick={() => void fetchData(false)}
              disabled={loading}
              className="min-h-[42px] px-3.5 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip (zero pill clutter) */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3 border-t border-indigo-400/20 pt-4 text-xs">
          <div className="rounded-2xl border border-indigo-400/20 bg-[#050922]/85 px-4 py-3">
            <p className="text-indigo-200/70">Paired Mobile Brand</p>
            <p className="mt-1 font-bold text-white truncate">
              {config.mobileBrand || "Auto-Detect"}
              {config.deviceModel ? ` · ${config.deviceModel}` : ""}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-400/20 bg-[#050922]/85 px-4 py-3">
            <p className="text-indigo-200/70">Connected Devices (24h)</p>
            <p className="mt-1 font-mono text-base font-extrabold text-emerald-300 tabular-nums">
              {activeDeviceCount} / {devices.length}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-400/20 bg-[#050922]/85 px-4 py-3">
            <p className="text-indigo-200/70">Agent SMS Received</p>
            <p className="mt-1 font-mono text-base font-extrabold text-white tabular-nums">
              {logs.length} · <span className="text-[#FACC15]">{matchedLogsCount} Matched</span>
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-400/20 bg-[#050922]/85 px-4 py-3">
            <p className="text-indigo-200/70">Pending Cash-In Queue</p>
            <p className="mt-1 font-mono text-base font-extrabold text-amber-300 tabular-nums">
              {pendingOrders.length} Orders
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Random Key + Mobile Brand Config vs App Connection Guide */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Random Key Generator & Mobile Brand Pairing */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-6 rounded-3xl border border-indigo-400/30 bg-[#080C2D] p-5 sm:p-6 space-y-5 shadow-[0_12px_32px_rgba(3,5,24,0.55)]"
        >
          {/* Random Key Box */}
          <div className="rounded-2xl border border-amber-400/35 bg-[#050922] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FACC15]" />
                <h3 className="text-sm font-extrabold text-white">
                  Your Random App Connection Key
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Isolated from Admin Key
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#080C2D] px-3 flex items-center justify-between gap-2 font-mono text-xs text-[#FACC15]">
                <span className="truncate select-all">
                  {config.secretKey
                    ? revealKey
                      ? config.secretKey
                      : maskKey(config.secretKey)
                    : "Generating key..."}
                </span>
                <button
                  type="button"
                  onClick={() => setRevealKey((prev) => !prev)}
                  aria-label={revealKey ? "Hide random key" : "Show random key"}
                  className="p-1.5 rounded-lg text-indigo-200 hover:text-white cursor-pointer shrink-0"
                >
                  {revealKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => copyValue("random-key", config.secretKey, "Random connection key")}
                className="min-h-[42px] px-3.5 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedId === "random-key" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copy Key
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-indigo-200/75">
                {config.phpBridgeKeySynced
                  ? "Synced with cPanel API Bridge (sms-agent.php & sms-receiver.php)."
                  : "Server-generated key only. Click below to rotate instantly if compromised."}
              </p>
              <button
                type="button"
                onClick={handleRegenerateKey}
                disabled={regeneratingKey}
                className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-amber-400/20 to-indigo-500/25 border border-amber-400/45 hover:brightness-110 text-xs font-extrabold text-[#FACC15] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {regeneratingKey ? "Generating..." : "Generate New Random Key"}
              </button>
            </div>
          </div>

          {/* Mobile Brand Pairing Fields */}
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-cyan-300" />
              Mobile Brand & Device Pairing
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                  Mobile Brand
                </label>
                <select
                  value={config.mobileBrand || "Auto-Detect"}
                  onChange={(e) => updateConfigField({ mobileBrand: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm text-white focus:outline-none focus:border-[#FACC15]"
                >
                  {MOBILE_BRAND_OPTIONS.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand === "Auto-Detect" ? "Auto-Detect from Phone App" : brand}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                  Device Model (Optional)
                </label>
                <input
                  type="text"
                  value={config.deviceModel || ""}
                  onChange={(e) => updateConfigField({ deviceModel: e.target.value })}
                  placeholder="e.g. Galaxy A54 / Redmi Note 13"
                  className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                  SIM Slot Label
                </label>
                <input
                  type="text"
                  value={config.simLabel || "SIM 1"}
                  onChange={(e) => updateConfigField({ simLabel: e.target.value })}
                  placeholder="SIM 1"
                  className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                  Auto-Match Window (Seconds)
                </label>
                <input
                  type="number"
                  min={60}
                  max={1800}
                  value={config.matchTimeoutSeconds}
                  onChange={(e) =>
                    updateConfigField({
                      matchTimeoutSeconds: Number(e.target.value) || 300,
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm font-mono text-white focus:outline-none focus:border-[#FACC15]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-400/25 bg-[#050922] px-3.5 py-3 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-white">Enable Agent Forwarder</p>
                  <p className="text-[11px] text-indigo-200/70">Accept SMS from your phone</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => updateConfigField({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#FACC15]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-400/25 bg-[#050922] px-3.5 py-3 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-white">Auto-Approve Cash-In</p>
                  <p className="text-[11px] text-indigo-200/70">Instant TrxID/amount credit</p>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoMatchOrders}
                  onChange={(e) => updateConfigField({ autoMatchOrders: e.target.checked })}
                  className="w-4 h-4 accent-[#FACC15]"
                />
              </label>
            </div>
          </div>

          {/* Remote PHP View Polling (Works Even in Dev Preview Mode) */}
          <div className="rounded-2xl border border-cyan-400/30 bg-[#050922] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-300" />
                <h3 className="text-sm font-extrabold text-white">
                  Remote PHP View Auto-Sync (Polling)
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-cyan-200">
                <input
                  type="checkbox"
                  checked={config.remoteSyncEnabled !== false}
                  onChange={(e) =>
                    updateConfigField({ remoteSyncEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-cyan-400"
                />
                <span>{config.remoteSyncEnabled !== false ? "Polling Every 3s" : "Paused"}</span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-indigo-200/80 mb-1">
                {sharedBridgeActive
                  ? "Shared cPanel API Bridge is auto-polling every 3s (optional custom URL override below)"
                  : "Remote SMS View URL (e.g. your public PHP bridge URL)"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={config.remoteViewUrl || ""}
                  onChange={(e) => updateConfigField({ remoteViewUrl: e.target.value })}
                  placeholder={
                    sharedBridgeActive
                      ? "Auto-connected via Shared API Bridge (leave blank or override)"
                      : "https://api.veloralbillal.top/sms-view.php?key=..."
                  }
                  className="flex-1 min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#080C2D] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => void handleSyncRemote()}
                  disabled={syncingRemote || (!sharedBridgeActive && !(config.remoteViewUrl || "").trim())}
                  className="min-h-[40px] px-3.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-extrabold text-cyan-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingRemote ? "animate-spin" : ""}`} />
                  {syncingRemote ? "Pulling..." : "Pull Now"}
                </button>
              </div>
              {config.lastSyncMessage && (
                <p
                  className={`mt-1.5 text-[11px] font-mono ${
                    config.lastSyncStatus === "error"
                      ? "text-rose-300"
                      : "text-emerald-300"
                  }`}
                >
                  {config.lastSyncMessage}
                </p>
              )}
            </div>

            <details className="rounded-xl border border-indigo-400/20 bg-[#080C2D] px-3 py-2 text-[11px] text-indigo-200/85">
              <summary className="cursor-pointer font-bold text-cyan-200 select-none">
                Multi-Key PHP Bridge Scripts (Optional Override for Custom cPanel)
              </summary>
              <p className="mt-2 leading-relaxed text-indigo-200/75">
                Standard <code className="text-[#FACC15]">sms-agent.php</code> + <code className="text-[#FACC15]">sms-receiver.php</code> already sync with your 32-char key automatically. Only use these if setting up a separate custom PHP host:
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyValue("php-recv", phpReceiverBridgeCode, "sms-receiver.php")}
                  className="min-h-[34px] px-3 rounded-lg border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === "php-recv" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy sms-receiver.php
                </button>
                <button
                  type="button"
                  onClick={() => copyValue("php-view", phpViewBridgeCode, "sms-view.php")}
                  className="min-h-[34px] px-3 rounded-lg border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === "php-view" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy sms-view.php
                </button>
              </div>
            </details>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-[0_8px_22px_rgba(250,204,21,0.28)]"
            >
              {savingConfig ? "Saving Settings..." : "Save Brand & Forwarder Settings"}
            </button>
          </div>
        </form>

        {/* Right: Quick App Setup & Test Simulator */}
        <div className="xl:col-span-6 space-y-5">
          {/* Mobile App Setup Instructions */}
          <div className="rounded-3xl border border-indigo-400/30 bg-[#080C2D] p-5 sm:p-6 space-y-4 shadow-[0_12px_32px_rgba(3,5,24,0.55)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-cyan-300" />
                Connect SMS Forwarder Mobile App
              </h3>
              <span className="text-[11px] text-indigo-200/75 font-mono">POST / GET</span>
            </div>

            {isEphemeralPreview && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-950/35 px-3.5 py-2.5 text-[11px] text-amber-200 leading-relaxed">
                Preview domain detected (<code className="text-white">ais-dev-*</code>). Google Cloud preview blocks direct phone requests, so either switch your Android app to your public Live domain or use <strong>Remote PHP View Auto-Sync (Polling)</strong> on the left to pull from your public PHP bridge every 3 seconds just like Admin SMS sync.
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <p className="text-indigo-200/80 font-semibold mb-1">1. Webhook Endpoint URL</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#050922] px-3 py-2 font-mono text-[11px] text-cyan-200 truncate flex items-center">
                    {receiverEndpoint}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue("endpoint-url", receiverEndpoint, "Endpoint URL")}
                    className="min-h-[40px] px-3 rounded-xl border border-indigo-400/30 bg-[#10184D] hover:bg-[#19256E] text-white font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === "endpoint-url" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>

              <div>
                <p className="text-indigo-200/80 font-semibold mb-1">
                  2. Complete Brand-Bound App URL (Paste Directly in URL-Only Apps)
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#050922] px-3 py-2 font-mono text-[11px] text-[#FACC15] truncate flex items-center">
                    {revealKey ? quickConnectUrl : `${receiverEndpoint}?key=agk_••••••••&brand=${effectiveBrandParam}`}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue("quick-url", quickConnectUrl, "Brand-bound connect URL")}
                    className="min-h-[40px] px-3 rounded-xl border border-amber-400/40 bg-amber-400/15 hover:bg-amber-400/25 text-[#FACC15] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === "quick-url" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy Full URL
                  </button>
                </div>
              </div>

              <div>
                <p className="text-indigo-200/80 font-semibold mb-1">
                  3. Agent Login &amp; Poll API Endpoint (<code className="text-cyan-200">/api/agent/sms/login</code> &amp; <code className="text-cyan-200">/poll</code>)
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#050922] px-3 py-2 font-mono text-[11px] text-emerald-200 truncate flex items-center">
                    {revealKey ? agentPollLoginUrl : `${agentLoginEndpoint}?key=agk_••••••••&brand=${effectiveBrandParam}`}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue("agent-login-url", agentPollLoginUrl, "Agent Login/Poll API URL")}
                    className="min-h-[40px] px-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === "agent-login-url" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy Login URL
                  </button>
                </div>
              </div>

              <div>
                <p className="text-indigo-200/80 font-semibold mb-1">
                  4. JSON Body Template (Header: <code className="text-white">X-Api-Key</code>)
                </p>
                <pre className="rounded-xl border border-indigo-400/25 bg-[#050922] p-3 font-mono text-[11px] text-indigo-100 overflow-x-auto leading-relaxed">{`{
  "sender": "[from]",
  "message": "[msg]",
  "brand": "${effectiveBrandParam}",
  "model": "${config.deviceModel || "My Phone Model"}",
  "received_at": "[time]"
}`}</pre>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-indigo-200/75">
                  Also works on <code className="text-cyan-200">/sms-agent.php</code>,{" "}
                  <code className="text-cyan-200">/sms/receiver</code> &amp;{" "}
                  <code className="text-cyan-200">/sms-receiver.php</code>
                </span>
                <button
                  type="button"
                  onClick={() => void handleProbeLiveWebhook()}
                  disabled={probingWebhook || !config.secretKey}
                  className="min-h-[38px] px-3.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-extrabold text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  {probingWebhook ? "Checking..." : "Test Live Endpoint (HTTP Check)"}
                </button>
              </div>

              {probeStatus && (
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] font-mono ${
                    probeStatus.ok
                      ? "border-emerald-400/40 bg-emerald-950/40 text-emerald-200"
                      : "border-rose-400/40 bg-rose-950/40 text-rose-200"
                  }`}
                >
                  {probeStatus.text}
                </div>
              )}
            </div>
          </div>

          {/* Test SMS Simulator */}
          <div className="rounded-3xl border border-indigo-400/30 bg-[#080C2D] p-5 sm:p-6 space-y-3.5 shadow-[0_12px_32px_rgba(3,5,24,0.55)]">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-[#FACC15]" />
              Test Your Agent SMS Forwarder
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                  Sender
                </label>
                <input
                  type="text"
                  value={testSender}
                  onChange={(e) => setTestSender(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-xs text-white focus:outline-none focus:border-[#FACC15]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                  Sample SMS Text (include a pending Cash-In TrxID to test auto-approval)
                </label>
                <input
                  type="text"
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-xs text-white focus:outline-none focus:border-[#FACC15]"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleTestSms}
                disabled={testingSms}
                className="min-h-[40px] px-4 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-extrabold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {testingSms ? "Sending..." : "Simulate Incoming SMS"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Mobile Brand Devices */}
      <div className="rounded-3xl border border-indigo-400/30 bg-[#080C2D] p-5 sm:p-6 space-y-4 shadow-[0_12px_32px_rgba(3,5,24,0.55)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Wifi className="w-4 h-4 text-emerald-300" />
            Paired Mobile Devices ({devices.length})
          </h3>
          {config.lastConnectedAt && (
            <span className="text-xs text-indigo-200/75 font-mono">
              Last Sync: {formatSeenTime(config.lastConnectedAt)}
            </span>
          )}
        </div>

        {devices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-indigo-400/25 bg-[#050922] p-6 text-center text-xs text-indigo-200/75">
            No mobile brand device connected yet. Paste your random key URL into your SMS Forwarder Android app or run a Test SMS above to pair automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {devices.map((dev) => {
              const online = isDeviceOnlineRecently(dev.lastSeenAt);
              return (
                <div
                  key={dev.device}
                  className="rounded-2xl border border-indigo-400/25 bg-[#050922] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">{dev.device}</p>
                      <p className="text-[11px] text-cyan-300 font-semibold truncate">
                        {dev.mobileBrand}
                        {dev.deviceModel ? ` · ${dev.deviceModel}` : ""}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        online ? "text-emerald-300" : "text-slate-400"
                      }`}
                    >
                      {online ? "Connected" : "Idle"}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-100/80 line-clamp-2">{dev.lastMessage}</p>
                  <div className="flex items-center justify-between text-[11px] text-indigo-200/70 font-mono pt-1 border-t border-indigo-400/15">
                    <span>
                      {dev.lastSender} · {dev.smsCount} SMS
                    </span>
                    <span>
                      <Clock className="w-3 h-3 inline mr-1" />
                      {formatSeenTime(dev.lastSeenAt)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Incoming Agent SMS Logs & Manual Cash-In Match */}
      <div className="rounded-3xl border border-indigo-400/30 bg-[#080C2D] p-5 sm:p-6 space-y-4 shadow-[0_12px_32px_rgba(3,5,24,0.55)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-white">
              Agent Incoming SMS Feed ({filteredLogs.length})
            </h3>
            <p className="text-xs text-indigo-200/75">
              Only SMS sent with your random Agent Key appear here and can match your pending Cash-In orders.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-indigo-300/70 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, TrxID, phone, brand..."
              className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-indigo-400/25 bg-[#050922] p-8 text-center text-xs text-indigo-200/75">
            No incoming Agent SMS logs match your filter yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-indigo-400/25 bg-[#050922] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-white">{log.sender}</span>
                    <span className="text-indigo-300/60">·</span>
                    <span className="text-cyan-300 font-semibold">
                      {log.mobileBrand || "Mobile"}
                      {log.deviceModel ? ` (${log.deviceModel})` : ""}
                    </span>
                    <span className="text-indigo-300/60">·</span>
                    <span className="font-mono text-[11px] text-indigo-200/70">
                      {formatSeenTime(log.createdAt || log.receivedAt)}
                    </span>
                    {log.matchedOrderId && (
                      <>
                        <span className="text-indigo-300/60">·</span>
                        <span className="text-emerald-300 font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Matched {log.matchedOrderId}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-indigo-100/90 break-words">{log.message}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!log.matchedOrderId && pendingOrders.length > 0 && (
                    <select
                      aria-label="Match pending Cash-In order"
                      defaultValue=""
                      disabled={matchingId === log.id}
                      onChange={(e) => {
                        const ordId = e.target.value;
                        if (ordId) void handleManualMatch(log.id, ordId);
                      }}
                      className="min-h-[40px] max-w-[260px] rounded-xl border border-amber-400/40 bg-[#080C2D] px-2.5 text-xs text-amber-200 focus:outline-none focus:border-[#FACC15] cursor-pointer"
                    >
                      <option value="" disabled>
                        {matchingId === log.id ? "Matching..." : "Match Cash-In Order..."}
                      </option>
                      {pendingOrders.map((ord) => (
                        <option key={ord.id} value={ord.id}>
                          @{ord.username} · {formatTaka(ord.amount, currencySymbol)} ·{" "}
                          {ord.trxId || ord.gateway}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDeleteLog(log.id)}
                    disabled={deletingId === log.id}
                    aria-label="Delete SMS log"
                    className="min-h-[40px] px-3 rounded-xl border border-rose-400/35 bg-rose-950/40 hover:bg-rose-900/55 text-xs font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
