import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  CloudDownload,
  Copy,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";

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

interface SmsDevice {
  device: string;
  lastSender: string;
  lastMessage: string;
  lastSeenAt: string;
  smsCount: number;
  source: "direct" | "remote_sync";
}

interface AdminSmsStorePageProps {
  onBack: () => void;
}

type StatusFilter = "all" | "matched" | "unmatched";

type PendingConfirmAction =
  | { kind: "single"; log: SmsLog }
  | { kind: "selected"; ids: string[] }
  | { kind: "unmatched"; count: number }
  | { kind: "all"; count: number }
  | null;

function formatTimestamp(raw?: string): string {
  if (!raw) return "Unknown";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString();
}

export function AdminSmsStorePage({ onBack }: AdminSmsStorePageProps) {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [devices, setDevices] = useState<SmsDevice[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingRemote, setSyncingRemote] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [deviceFilter, setDeviceFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadStore = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const res = await apiRequest<{
          success: boolean;
          logs: SmsLog[];
          devices?: SmsDevice[];
          pendingOrders: PendingOrder[];
        }>("/api/admin/sms/data");
        if (res?.success) {
          const nextLogs = res.logs || [];
          setLogs(nextLogs);
          setDevices(res.devices || []);
          setPendingOrders(res.pendingOrders || []);
          setSelectedIds((prev) => {
            if (prev.size === 0) return prev;
            const validIds = new Set(nextLogs.map((l) => l.id));
            const next = new Set<string>();
            prev.forEach((id) => {
              if (validIds.has(id)) next.add(id);
            });
            return next;
          });
        }
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Failed to load stored SMS messages",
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
    void loadStore(false);
  }, [loadStore]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadStore(true);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [loadStore]);

  useRealtimeEvents(["sms:updated", "ws:reconnected", "tab:visible"], () => {
    void loadStore(true);
  });

  const handleSyncRemote = async () => {
    try {
      setSyncingRemote(true);
      const res = await apiRequest<{
        success: boolean;
        message: string;
        logs?: SmsLog[];
        devices?: SmsDevice[];
      }>("/api/admin/sms/sync", { method: "POST" });
      if (res.logs) setLogs(res.logs);
      if (res.devices) setDevices(res.devices);
      showToast(res.message || "Synced remote PHP messages.", res.success ? "success" : "error");
      void loadStore(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Remote sync failed", "error");
    } finally {
      setSyncingRemote(false);
    }
  };

  const uniqueDevices = useMemo(() => {
    const names = new Set<string>();
    for (const d of devices) {
      if (d.device) names.add(d.device);
    }
    for (const l of logs) {
      if (l.device) names.add(l.device);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [devices, logs]);

  const matchedCount = useMemo(
    () => logs.filter((l) => Boolean(l.matchedOrderId)).length,
    [logs]
  );
  const unmatchedCount = logs.length - matchedCount;

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (statusFilter === "matched" && !log.matchedOrderId) return false;
      if (statusFilter === "unmatched" && log.matchedOrderId) return false;
      if (deviceFilter !== "all" && (log.device || "") !== deviceFilter) return false;
      if (!q) return true;
      return (
        log.sender.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q) ||
        (log.device || "").toLowerCase().includes(q) ||
        (log.matchedOrderId || "").toLowerCase().includes(q) ||
        (log.receivedAt || "").toLowerCase().includes(q)
      );
    });
  }, [deviceFilter, logs, searchQuery, statusFilter]);

  const allFilteredSelected =
    filteredLogs.length > 0 && filteredLogs.every((l) => selectedIds.has(l.id));

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredLogs.forEach((l) => next.delete(l.id));
      } else {
        filteredLogs.forEach((l) => next.add(l.id));
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const executeConfirmedDelete = async () => {
    if (!confirmAction) return;
    try {
      setDeleting(true);
      if (confirmAction.kind === "single") {
        const targetId = confirmAction.log.id;
        const res = await apiRequest<{ success: boolean; message?: string }>(
          `/api/admin/sms/logs/${encodeURIComponent(targetId)}`,
          { method: "DELETE" }
        );
        if (res?.success) {
          setLogs((prev) => prev.filter((item) => item.id !== targetId));
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(targetId);
            return next;
          });
          showToast(res.message || "Message deleted from store.", "success");
        }
      } else {
        const body =
          confirmAction.kind === "selected"
            ? { mode: "selected", ids: confirmAction.ids }
            : confirmAction.kind === "unmatched"
              ? { mode: "unmatched" }
              : { mode: "all" };
        const res = await apiRequest<{
          success: boolean;
          deletedCount: number;
          message?: string;
        }>("/api/admin/sms/logs/bulk-delete", {
          method: "POST",
          body,
        });
        if (res?.success) {
          showToast(res.message || "Stored SMS messages deleted.", "success");
          setSelectedIds(new Set());
          await loadStore(true);
        }
      }
      setConfirmAction(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to delete stored SMS", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleManualMatch = async (smsId: string, orderId: string) => {
    try {
      const res = await apiRequest<{ success: boolean }>("/api/admin/sms/manual-match", {
        method: "POST",
        body: { smsId, orderId },
      });
      if (res?.success) {
        showToast("SMS matched and order completed!", "success");
        void loadStore(true);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to match SMS", "error");
    }
  };

  const handleCopyMessage = (log: SmsLog) => {
    void navigator.clipboard.writeText(log.message);
    setCopiedId(log.id);
    setTimeout(() => setCopiedId((prev) => (prev === log.id ? null : prev)), 1500);
    showToast("Message copied to clipboard", "success");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to SMS Forwarder
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span>Admin</span>
              <span aria-hidden="true">/</span>
              <span>SMS Forwarder</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">Message Store</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSyncRemote}
              disabled={syncingRemote}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudDownload className={`w-4 h-4 ${syncingRemote ? "animate-bounce" : ""}`} />
              {syncingRemote ? "Syncing..." : "Sync Remote"}
            </button>
            <button
              type="button"
              onClick={() => void loadStore(false)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-medium transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Page Heading + Summary Strip */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 shrink-0">
                <Archive className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Forwarded SMS Store
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                  All forwarded payment and test SMS messages remain stored here until deleted.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-6 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Stored Total</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {logs.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Matched</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {matchedCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Unmatched</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  {unmatchedCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Devices</div>
                <div className="text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {uniqueDevices.length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Filter & Delete Controls */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search sender, device, TrxID, or message..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
                {(["all", "matched", "unmatched"] as StatusFilter[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setStatusFilter(mode)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === mode
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {mode === "all"
                      ? `All (${logs.length})`
                      : mode === "matched"
                        ? `Matched (${matchedCount})`
                        : `Unmatched (${unmatchedCount})`}
                  </button>
                ))}
              </div>

              <select
                value={deviceFilter}
                onChange={(e) => setDeviceFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All Devices ({uniqueDevices.length})</option>
                {uniqueDevices.map((dev) => (
                  <option key={dev} value={dev}>
                    {dev}
                  </option>
                ))}
              </select>
            </div>

            {/* Bulk Delete Controls */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({ kind: "selected", ids: Array.from(selectedIds) })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected ({selectedIds.size})
                </button>
              )}
              {unmatchedCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({ kind: "unmatched", count: unmatchedCount })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Unmatched ({unmatchedCount})
                </button>
              )}
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ kind: "all", count: logs.length })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-700 text-slate-700 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete All
                </button>
              )}
            </div>
          </div>

          {/* Messages Table */}
          {loading ? (
            <div className="space-y-2 py-6">
              {[1, 2, 3, 4].map((row) => (
                <div
                  key={row}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
              <Archive className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {logs.length === 0
                  ? "No forwarded SMS stored yet"
                  : "No stored messages match your current filters"}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {logs.length === 0
                  ? "Incoming SMS from your connected devices or remote PHP receiver will stay stored here automatically."
                  : "Clear the search or status filter to inspect other stored messages."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Select all visible messages"
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Sender &amp; Device</th>
                    <th className="py-3 px-4">Message Content</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLogs.map((log) => {
                    const checked = selectedIds.has(log.id);
                    return (
                      <tr
                        key={log.id}
                        className={`transition ${
                          checked
                            ? "bg-blue-50/60 dark:bg-blue-950/20"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="py-3 px-3 align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectOne(log.id)}
                            aria-label={`Select message from ${log.sender}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer mt-1"
                          />
                        </td>
                        <td className="py-3 px-4 align-top text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {log.receivedAt || formatTimestamp(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {log.sender}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <Smartphone className="w-3 h-3 shrink-0" />
                            <span className="font-mono">{log.device || "Android Device"}</span>
                            <span aria-hidden="true">·</span>
                            <span>{log.source === "remote_sync" ? "Remote PHP" : "Direct"}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top max-w-lg">
                          <p className="font-mono text-xs text-slate-800 dark:text-slate-200 break-words leading-relaxed">
                            {log.message}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {log.matchedOrderId ? (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Matched</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                {log.matchedOrderId.substring(0, 8)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Stored / Unmatched
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {!log.matchedOrderId && pendingOrders.length > 0 && (
                              <select
                                onChange={(e) => {
                                  if (e.target.value) {
                                    void handleManualMatch(log.id, e.target.value);
                                    e.target.value = "";
                                  }
                                }}
                                defaultValue=""
                                className="px-2 py-1 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-medium cursor-pointer"
                              >
                                <option value="" disabled>
                                  Link Order...
                                </option>
                                {pendingOrders.map((ord) => (
                                  <option key={ord.id} value={ord.id}>
                                    {ord.type === "deposit" ? "Dep" : "Shop"} — {ord.username} (
                                    {formatTaka(ord.amount)})
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(log)}
                              title="Copy SMS text"
                              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                              {copiedId === log.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ kind: "single", log })}
                              title="Delete stored message"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 text-rose-700 dark:text-rose-300 text-xs font-semibold transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {confirmAction.kind === "single"
                      ? "Delete Stored Message?"
                      : confirmAction.kind === "selected"
                        ? `Delete ${confirmAction.ids.length} Selected Message(s)?`
                        : confirmAction.kind === "unmatched"
                          ? `Clear ${confirmAction.count} Unmatched Message(s)?`
                          : `Delete All ${confirmAction.count} Stored Messages?`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Deleted messages are removed from the store and will not re-appear during sync.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setConfirmAction(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmAction.kind === "single" && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  {confirmAction.log.sender} · {confirmAction.log.device}
                </div>
                <p className="font-mono text-slate-600 dark:text-slate-400 break-words">
                  {confirmAction.log.message}
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void executeConfirmedDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
