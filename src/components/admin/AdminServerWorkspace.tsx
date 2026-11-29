import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Database,
  Download,
  FileCode2,
  GitFork,
  HardDrive,
  KeyRound,
  RefreshCw,
  Save,
  Send,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useToast } from "../ToastProvider";
import { apiRequest } from "../../lib/api";
import type {
  AdminServerStatusResponse,
  LoadBalancerStrategy,
  ServerClusterConfig,
  ServerRuntimeMetrics,
} from "../../types/lottery";

interface AdminServerWorkspaceProps {
  canEdit: boolean;
}

const STRATEGY_LABELS: Record<LoadBalancerStrategy, { label: string; hint: string }> = {
  weighted: {
    label: "Weighted Split (e.g. 60% / 40%)",
    hint: "Distributes incoming traffic proportionally by each server weight.",
  },
  round_robin: {
    label: "Round Robin (50% / 50%)",
    hint: "Alternates each incoming request evenly between Server 1 and Server 2.",
  },
  failover: {
    label: "Active-Passive Failover",
    hint: "Routes 100% traffic to Server 1; fails over to Server 2 automatically if Server 1 goes down.",
  },
  least_connections: {
    label: "Least Connections",
    hint: "Dispatches each request to whichever healthy server has the lowest active request count.",
  },
};

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function generateClientApiKey(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return `lw_br_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function AdminServerWorkspace({ canEdit }: AdminServerWorkspaceProps) {
  const { showToast } = useToast();
  const [cluster, setCluster] = useState<ServerClusterConfig | null>(null);
  const [runtime, setRuntime] = useState<ServerRuntimeMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingRoute, setTestingRoute] = useState(false);
  const [routeResult, setRouteResult] = useState<string | null>(null);

  // Dual PHP API Bridges secret draft fields (Bridge 1 & Bridge 2)
  const [bridge1ApiKeyInput, setBridge1ApiKeyInput] = useState("");
  const [bridge1DbPasswordInput, setBridge1DbPasswordInput] = useState("");
  const [bridge2ApiKeyInput, setBridge2ApiKeyInput] = useState("");
  const [bridge2DbPasswordInput, setBridge2DbPasswordInput] = useState("");
  const [activeBridgeTab, setActiveBridgeTab] = useState<"bridge_1" | "bridge_2" | "both">("both");
  const [testingBridge1, setTestingBridge1] = useState(false);
  const [testingBridge2, setTestingBridge2] = useState(false);
  const [copiedSchema, setCopiedSchema] = useState(false);

  // Live bridge.php SQL Runner (action: query / execute, target: bridge_1 | bridge_2)
  const [bridgeSqlTarget, setBridgeSqlTarget] = useState<"bridge_1" | "bridge_2">("bridge_1");
  const [bridgeSqlAction, setBridgeSqlAction] = useState<"query" | "execute">("query");
  const [bridgeSqlText, setBridgeSqlText] = useState("SHOW TABLES");
  const [bridgeSqlParams, setBridgeSqlParams] = useState("[]");
  const [runningBridgeSql, setRunningBridgeSql] = useState(false);
  const [bridgeSqlOutput, setBridgeSqlOutput] = useState<string | null>(null);

  // MySQL Schema viewer modal
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [schemaSql, setSchemaSql] = useState("");
  const [schemaLoading, setSchemaLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminServerStatusResponse>("/api/admin/server/status");
      setCluster(res.cluster);
      setRuntime(res.runtime);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load server status.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleRunHealthCheck = async () => {
    setChecking(true);
    try {
      const res = await apiRequest<{
        message: string;
        cluster: ServerClusterConfig;
        runtime: ServerRuntimeMetrics;
      }>("/api/admin/server/health-check", { method: "POST" });
      setCluster(res.cluster);
      setRuntime(res.runtime);
      showToast(res.message, "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Health check failed.", "error");
    } finally {
      setChecking(false);
    }
  };

  const handleTestRouting = async () => {
    setTestingRoute(true);
    try {
      const res = await apiRequest<{
        selectedNode: string;
        message: string;
        cluster: ServerClusterConfig;
      }>("/api/admin/server/failover-test", { method: "POST" });
      setCluster(res.cluster);
      setRouteResult(res.message);
      showToast(res.message, "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Routing test failed.", "error");
    } finally {
      setTestingRoute(false);
    }
  };

  const handleTestBridge = async (which: 1 | 2) => {
    if (!cluster) return;
    const isB2 = which === 2;
    if (isB2) setTestingBridge2(true);
    else setTestingBridge1(true);

    try {
      const res = await apiRequest<{
        connected: boolean;
        message: string;
        cluster: ServerClusterConfig;
      }>("/api/admin/server/php-bridge-test", {
        method: "POST",
        body: {
          bridgeId: isB2 ? "bridge_2" : "bridge_1",
          endpointUrl: isB2 ? (cluster.php.bridge2EndpointUrl || "") : cluster.php.endpointUrl,
          bridgeHeaderName: isB2 ? (cluster.php.bridge2HeaderName || "X-Bridge-Key") : (cluster.php.bridgeHeaderName || "X-Bridge-Key"),
          ...(isB2
            ? (bridge2ApiKeyInput.trim() ? { bridgeApiKey: bridge2ApiKeyInput.trim() } : {})
            : (bridge1ApiKeyInput.trim() ? { bridgeApiKey: bridge1ApiKeyInput.trim() } : {})),
        },
      });
      setCluster(res.cluster);
      if (isB2 && bridge2ApiKeyInput.trim()) setBridge2ApiKeyInput("");
      if (!isB2 && bridge1ApiKeyInput.trim()) setBridge1ApiKeyInput("");
      showToast(res.message, res.connected ? "success" : "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : `Bridge ${which} test failed.`, "error");
    } finally {
      if (isB2) setTestingBridge2(false);
      else setTestingBridge1(false);
    }
  };

  const handleRunBridgeSql = async () => {
    if (!cluster) return;
    let parsedParams: unknown[] = [];
    if (bridgeSqlParams.trim()) {
      try {
        const parsed = JSON.parse(bridgeSqlParams);
        if (!Array.isArray(parsed)) {
          showToast("Params must be a JSON array, e.g. [] or [1, \"active\"].", "error");
          return;
        }
        parsedParams = parsed;
      } catch {
        showToast("Invalid JSON in SQL params field.", "error");
        return;
      }
    }
    setRunningBridgeSql(true);
    try {
      const res = await apiRequest<{
        bridgeOk: boolean;
        httpStatus: number;
        latencyMs: number;
        result: unknown;
      }>("/api/admin/server/php-bridge-query", {
        method: "POST",
        body: {
          bridgeId: bridgeSqlTarget,
          endpointUrl: bridgeSqlTarget === "bridge_2" ? (cluster.php.bridge2EndpointUrl || "") : cluster.php.endpointUrl,
          bridgeHeaderName: bridgeSqlTarget === "bridge_2"
            ? (cluster.php.bridge2HeaderName || "X-Bridge-Key")
            : (cluster.php.bridgeHeaderName || "X-Bridge-Key"),
          ...(bridgeSqlTarget === "bridge_2"
            ? (bridge2ApiKeyInput.trim() ? { bridgeApiKey: bridge2ApiKeyInput.trim() } : {})
            : (bridge1ApiKeyInput.trim() ? { bridgeApiKey: bridge1ApiKeyInput.trim() } : {})),
          action: bridgeSqlAction,
          sql: bridgeSqlText,
          params: parsedParams,
        },
      });
      const targetLabel = bridgeSqlTarget === "bridge_2" ? "Bridge 2 (Secondary)" : "Bridge 1 (Primary)";
      setBridgeSqlOutput(
        JSON.stringify(
          {
            target: targetLabel,
            httpStatus: res.httpStatus,
            latencyMs: res.latencyMs,
            response: res.result,
          },
          null,
          2
        )
      );
      showToast(
        res.bridgeOk
          ? `${targetLabel} ${bridgeSqlAction} succeeded (HTTP ${res.httpStatus}, ${res.latencyMs} ms)`
          : `${targetLabel} returned HTTP ${res.httpStatus}`,
        res.bridgeOk ? "success" : "info"
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Bridge SQL execution failed.";
      setBridgeSqlOutput(JSON.stringify({ ok: false, error: msg }, null, 2));
      showToast(msg, "error");
    } finally {
      setRunningBridgeSql(false);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cluster) return;
    setSaving(true);
    try {
      const res = await apiRequest<{
        message: string;
        cluster: ServerClusterConfig;
        runtime: ServerRuntimeMetrics;
      }>("/api/admin/server/config", {
        method: "PUT",
        body: {
          loadBalancer: cluster.loadBalancer,
          nodes: cluster.nodes,
          mysql: cluster.mysql,
          php: {
            ...cluster.php,
            mode: "bridge_api",
            activeBridge: activeBridgeTab === "bridge_2" ? "bridge_2" : "bridge_1",
            ...(bridge1ApiKeyInput.trim() ? { bridgeApiKey: bridge1ApiKeyInput.trim() } : {}),
            ...(bridge1DbPasswordInput ? { bridgeDbPassword: bridge1DbPasswordInput } : {}),
            ...(bridge2ApiKeyInput.trim() ? { bridge2ApiKey: bridge2ApiKeyInput.trim() } : {}),
            ...(bridge2DbPasswordInput ? { bridge2DbPassword: bridge2DbPasswordInput } : {}),
          },
        },
      });
      setCluster(res.cluster);
      setRuntime(res.runtime);
      setBridge1ApiKeyInput("");
      setBridge1DbPasswordInput("");
      setBridge2ApiKeyInput("");
      setBridge2DbPasswordInput("");
      showToast(res.message || "Server, Load Balancer & Dual PHP Bridge configuration saved.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSchema = async () => {
    setSchemaOpen(true);
    if (schemaSql) return;
    setSchemaLoading(true);
    try {
      const res = await apiRequest<{ sql: string }>("/api/admin/schema-sql");
      setSchemaSql(res.sql || "-- Schema not available");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not load SQL schema.", "error");
    } finally {
      setSchemaLoading(false);
    }
  };

  const handleCopySchemaSql = async () => {
    try {
      let sqlToCopy = schemaSql;
      if (!sqlToCopy) {
        setSchemaLoading(true);
        const res = await apiRequest<{ sql: string }>("/api/admin/schema-sql");
        sqlToCopy = res.sql || "";
        setSchemaSql(sqlToCopy);
      }
      if (!sqlToCopy) {
        showToast("Schema SQL is empty or could not be loaded.", "error");
        return;
      }
      await navigator.clipboard.writeText(sqlToCopy);
      setCopiedSchema(true);
      showToast("schema.sql successfully copied to clipboard! (15 KB, 12 tables)", "success");
      setTimeout(() => setCopiedSchema(false), 2500);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to copy schema to clipboard.", "error");
    } finally {
      setSchemaLoading(false);
    }
  };

  const handleLoadSchemaIntoRunner = (target: "bridge_1" | "bridge_2" = "bridge_1") => {
    setBridgeSqlTarget(target);
    setBridgeSqlAction("query");
    setBridgeSqlText("SHOW TABLES");
    setBridgeSqlParams("[]");
    setSchemaOpen(false);
    showToast(`Loaded table inspection into ${target === "bridge_2" ? "Bridge 2" : "Bridge 1"} SQL Runner.`, "info");
    const el = document.getElementById("bridge-sql-runner");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleSaveDualBridgeSettings = async () => {
    await handleSaveConfig();
  };

  if (loading || !cluster) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading Server Cluster, Load Balancer, MySQL &amp; PHP status...
      </div>
    );
  }

  const onlineNodes = cluster.nodes.filter((n) => n.enabled && n.lastStatus === "online").length;
  const totalWeight = Math.max(
    1,
    cluster.nodes.reduce((sum, n) => sum + (n.enabled ? n.weight : 0), 0)
  );
  const node1Pct = cluster.nodes[0]?.enabled
    ? Math.round((cluster.nodes[0].weight / totalWeight) * 100)
    : 0;
  const node2Pct = cluster.nodes[1]?.enabled ? 100 - node1Pct : 0;

  const statusTone = (st: string) => {
    if (st === "online" || st === "connected" || st === "running" || st === "external_connected") {
      return "text-emerald-700 bg-emerald-50 border-emerald-200";
    }
    if (st === "configured") {
      return "text-sky-800 bg-sky-50 border-sky-200";
    }
    if (st === "degraded" || st === "standby" || st === "not_configured") {
      return "text-amber-800 bg-amber-50 border-amber-200";
    }
    return "text-rose-700 bg-rose-50 border-rose-200";
  };

  const phpStatusLabel = (st: string) => {
    if (st === "external_connected") return "Bridge Online";
    if (st === "running") return "Connected";
    if (st === "configured" || st === "not_installed") return "Configured · Ready";
    if (st === "unreachable") return "Unreachable";
    return st.replace("_", " ");
  };

  return (
    <form onSubmit={handleSaveConfig} className="space-y-5">
      {/* Header + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Server Cluster &amp; Dual PHP API Bridges
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            2-server load balancing with Dual PHP API Bridges (Bridge 1 &amp; Bridge 2) for high availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving || !canEdit}
            className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className={`w-4 h-4 ${saving ? "animate-pulse" : ""}`} />
            {saving ? "Saving..." : "Save Config"}
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRunHealthCheck()}
            className="min-h-[42px] px-4 rounded-xl bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Probing..." : "Run Health Check"}
          </button>
          <button
            type="button"
            disabled={testingRoute}
            onClick={() => void handleTestRouting()}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <GitFork className="w-4 h-4 text-[#0D1A36]" />
            Test Balancer
          </button>
        </div>
      </div>

      {/* Top 4 Status Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-[#0D1A36]" />
            Load Balanced Servers
          </p>
          <p className="mt-1.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900">
            {onlineNodes} / {cluster.nodes.length} Online
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {cluster.loadBalancer.enabled ? STRATEGY_LABELS[cluster.loadBalancer.strategy].label : "Balancer Paused"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#0D1A36]" />
            PHP Bridge 1 (Primary)
          </p>
          <p className="mt-1.5 text-base sm:text-lg font-bold capitalize text-slate-900">
            {cluster.php.lastStatus === "external_connected"
              ? "Online"
              : cluster.php.lastStatus === "unreachable"
              ? "Unreachable"
              : "Configured"}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
            {cluster.php.bridgeLastLatencyMs ? `${cluster.php.bridgeLastLatencyMs}ms · ` : ""}{cluster.php.bridgeDbName || "veloralb_lottery"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
            PHP Bridge 2 (Secondary)
          </p>
          <p className="mt-1.5 text-base sm:text-lg font-bold capitalize text-slate-900">
            {cluster.php.bridge2LastStatus === "external_connected"
              ? "Online"
              : cluster.php.bridge2LastStatus === "unreachable"
              ? "Unreachable"
              : "Configured"}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
            {cluster.php.bridge2LastLatencyMs ? `${cluster.php.bridge2LastLatencyMs}ms · ` : ""}{cluster.php.bridge2DbName || "veloralb_lottery"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-700" />
            App Runtime
          </p>
          <p className="mt-1.5 text-base sm:text-lg font-bold font-mono text-emerald-700">
            Node {runtime?.nodeVersion || ""}
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
            Uptime {runtime ? formatUptime(runtime.uptimeSeconds) : "—"}
          </p>
        </div>
      </div>

      {/* Routing Test Feedback */}
      {routeResult && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-medium">{routeResult}</span>
          </div>
          <button
            type="button"
            onClick={() => setRouteResult(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: LOAD BALANCER SETTINGS + 2 SERVER NODES */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 bg-[#0B152B] text-white flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
              <GitFork className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                2-Server Load Balancing Pool
              </h3>
              <p className="text-[11px] text-slate-300">
                Configure traffic distribution, auto-failover, and live HTTP endpoints for Server 1 &amp; Server 2.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cluster.loadBalancer.enabled}
              onChange={(e) =>
                setCluster({
                  ...cluster,
                  loadBalancer: { ...cluster.loadBalancer, enabled: e.target.checked },
                })
              }
              className="w-4 h-4 rounded"
            />
            Load Balancer Enabled
          </label>
        </div>

        <div className="p-5 space-y-5">
          {/* Strategy & Policy Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Balancing Strategy
              </label>
              <select
                value={cluster.loadBalancer.strategy}
                onChange={(e) =>
                  setCluster({
                    ...cluster,
                    loadBalancer: {
                      ...cluster.loadBalancer,
                      strategy: e.target.value as LoadBalancerStrategy,
                    },
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {(Object.keys(STRATEGY_LABELS) as LoadBalancerStrategy[]).map((key) => (
                  <option key={key} value={key}>
                    {STRATEGY_LABELS[key].label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {STRATEGY_LABELS[cluster.loadBalancer.strategy].hint}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Health Check Interval (sec)
              </label>
              <input
                type="number"
                min={5}
                max={600}
                value={cluster.loadBalancer.healthCheckIntervalSec}
                onChange={(e) =>
                  setCluster({
                    ...cluster,
                    loadBalancer: {
                      ...cluster.loadBalancer,
                      healthCheckIntervalSec: Number(e.target.value) || 30,
                    },
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div className="flex flex-col justify-center gap-2.5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cluster.loadBalancer.autoFailover}
                  onChange={(e) =>
                    setCluster({
                      ...cluster,
                      loadBalancer: {
                        ...cluster.loadBalancer,
                        autoFailover: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Auto Failover on Downtime
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cluster.loadBalancer.stickySession}
                  onChange={(e) =>
                    setCluster({
                      ...cluster,
                      loadBalancer: {
                        ...cluster.loadBalancer,
                        stickySession: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 rounded"
                />
                Sticky Sessions (Cookie Affinity)
              </label>
            </div>
          </div>

          {/* Traffic Split Visual Bar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>
                {cluster.nodes[0]?.name || "Server 1"}:{" "}
                <strong className="font-mono text-[#0D1A36]">{node1Pct}%</strong>
              </span>
              <span>
                {cluster.nodes[1]?.name || "Server 2"}:{" "}
                <strong className="font-mono text-emerald-700">{node2Pct}%</strong>
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-200 overflow-hidden flex">
              <div
                className="bg-[#0D1A36] transition-all duration-300"
                style={{ width: `${node1Pct}%` }}
              />
              <div
                className="bg-emerald-600 transition-all duration-300"
                style={{ width: `${node2Pct}%` }}
              />
            </div>
          </div>

          {/* 2 Server Node Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {cluster.nodes.slice(0, 2).map((node, idx) => (
              <div
                key={node.id}
                className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                  node.enabled ? "border-slate-200 bg-white" : "border-slate-200 bg-slate-50/70 opacity-85"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? "bg-[#0D1A36] text-amber-300"
                          : "bg-emerald-700 text-white"
                      }`}
                    >
                      <Server className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{node.name}</p>
                      <p className="text-[11px] font-mono text-slate-500 uppercase">
                        {node.role} Node · Routed: {node.routedRequests || 0}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase shrink-0 ${statusTone(
                      node.lastStatus
                    )}`}
                  >
                    {node.lastStatus === "online" ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : node.lastStatus === "offline" ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {node.lastStatus}
                    {node.lastLatencyMs ? ` · ${node.lastLatencyMs}ms` : ""}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Server Label
                    </label>
                    <input
                      type="text"
                      value={node.name}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, name: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Region / Datacenter
                    </label>
                    <input
                      type="text"
                      value={node.region}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, region: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Server Endpoint URL (Health Check Target)
                    </label>
                    <input
                      type="text"
                      value={node.hostUrl}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, hostUrl: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      placeholder="https://srv1.yourdomain.com"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Traffic Weight ({node.weight}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={node.weight}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, weight: val };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      className="w-full accent-[#0D1A36] cursor-pointer"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={node.enabled}
                        onChange={(e) => {
                          const next = [...cluster.nodes];
                          next[idx] = { ...node, enabled: e.target.checked };
                          setCluster({ ...cluster, nodes: next });
                        }}
                        className="w-4 h-4 rounded"
                      />
                      Active in Pool
                    </label>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
                  <p className="font-mono break-all">{node.lastCheckMessage}</p>
                  {node.lastCheckedAt && (
                    <p className="text-slate-400 font-mono">
                      Checked: {new Date(node.lastCheckedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: DUAL PHP API BRIDGES (Bridge 1 & Bridge 2) */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
        <div className="px-5 py-4 bg-[#0B152B] text-white flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                Dual PHP API Bridges (Bridge 1 &amp; Bridge 2)
              </h3>
              <p className="text-[11px] text-slate-300">
                Redundant dual PHP bridge endpoints (<span className="font-mono">X-Bridge-Key</span> + PDO MySQL) for high availability
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${statusTone(
                cluster.php.lastStatus === "not_installed" ? "configured" : cluster.php.lastStatus
              )}`}
            >
              Bridge 1: {phpStatusLabel(cluster.php.lastStatus)}
            </span>
            <span
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${statusTone(
                cluster.php.bridge2LastStatus === "not_installed" ? "configured" : (cluster.php.bridge2LastStatus || "not_configured")
              )}`}
            >
              Bridge 2: {phpStatusLabel(cluster.php.bridge2LastStatus || "not_configured")}
            </span>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Bridge View Switcher (Bridge 1 | Bridge 2 | Both Side-by-Side) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveBridgeTab("both")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  activeBridgeTab === "both"
                    ? "bg-[#0D1A36] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Side-by-Side (Dual View)
              </button>
              <button
                type="button"
                onClick={() => setActiveBridgeTab("bridge_1")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeBridgeTab === "bridge_1"
                    ? "bg-[#0D1A36] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cluster.php.lastStatus === "external_connected" ? "bg-emerald-400" : "bg-slate-400"}`} />
                Bridge 1 (Primary)
              </button>
              <button
                type="button"
                onClick={() => setActiveBridgeTab("bridge_2")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeBridgeTab === "bridge_2"
                    ? "bg-[#0D1A36] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cluster.php.bridge2LastStatus === "external_connected" ? "bg-emerald-400" : "bg-slate-400"}`} />
                Bridge 2 (Secondary / Backup)
              </button>
            </div>

            {/* Quick action buttons for schemas & bulk save */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOpenSchema()}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <FileCode2 className="w-3.5 h-3.5 text-[#0D1A36]" />
                1-Click Schema Tools
              </button>
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={() => void handleSaveDualBridgeSettings()}
                className="min-h-[36px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving Bridges..." : "Save Dual Bridge Settings"}
              </button>
            </div>
          </div>

          {/* DUAL BRIDGES GRID */}
          <div className={`grid gap-5 ${activeBridgeTab === "both" ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1"}`}>
            {/* BRIDGE 1 CARD */}
            {(activeBridgeTab === "both" || activeBridgeTab === "bridge_1") && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-[#0D1A36] text-amber-300 flex items-center justify-center font-bold text-xs">
                      B1
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        PHP Bridge 1 (Primary)
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusTone(
                            cluster.php.lastStatus === "not_installed" ? "configured" : cluster.php.lastStatus
                          )}`}
                        >
                          {phpStatusLabel(cluster.php.lastStatus)}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Primary bridge script endpoint &amp; MySQL configuration
                      </p>
                    </div>
                  </div>
                  <a
                    href="/api/admin/server/download-bridge-php?bridge=1"
                    download="bridge1.php"
                    className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download bridge1.php
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 1 Endpoint URL
                    </label>
                    <input
                      type="text"
                      value={cluster.php.endpointUrl}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, endpointUrl: e.target.value },
                        })
                      }
                      placeholder="https://server1.yourdomain.com/bridge1.php"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs sm:text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        BRIDGE_KEY 1{" "}
                        {cluster.php.hasBridgeApiKey && !bridge1ApiKeyInput && (
                          <span className="font-mono text-emerald-700">
                            (Saved: {cluster.php.bridgeApiKeyPreview})
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const key = generateClientApiKey();
                          setBridge1ApiKeyInput(key);
                          showToast("New Bridge 1 Key generated. Click Save or Send Test Request.", "info");
                        }}
                        className="text-[11px] font-bold text-[#0D1A36] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        Generate Key
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bridge1ApiKeyInput}
                      onChange={(e) => setBridge1ApiKeyInput(e.target.value)}
                      placeholder={
                        cluster.php.hasBridgeApiKey
                          ? "Leave blank to keep saved key, or enter new key"
                          : "Enter Bridge 1 secret key (e.g. Billal2026@bd1)"
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Auth Header Name
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridgeHeaderName || "X-Bridge-Key"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridgeHeaderName: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 1 DB Host
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridgeDbHost || "localhost"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridgeDbHost: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 1 DB Name
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridgeDbName || "veloralb_lottery"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridgeDbName: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 1 DB User
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridgeDbUser || "veloralb_billal"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridgeDbUser: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 1 DB Password{" "}
                      {cluster.php.hasBridgeDbPassword && !bridge1DbPasswordInput && (
                        <span className="text-emerald-700 font-semibold">(Saved in bridge1.php config)</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={bridge1DbPasswordInput}
                      onChange={(e) => setBridge1DbPasswordInput(e.target.value)}
                      placeholder={
                        cluster.php.hasBridgeDbPassword
                          ? "•••••••• (leave blank to keep saved password)"
                          : "Enter Bridge 1 DB password"
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      ALLOWED_ORIGINS (comma-separated or *)
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridgeAllowedOrigins || "*"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridgeAllowedOrigins: e.target.value },
                        })
                      }
                      placeholder="*"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Status & Test Button */}
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-700">
                      {cluster.php.bridgeLastHttpCode
                        ? `HTTP ${cluster.php.bridgeLastHttpCode} · ${cluster.php.bridgeLastLatencyMs ?? 0} ms latency`
                        : "Ready to test bridge1.php connection"}
                    </span>
                    {cluster.php.bridgeLastCheckedAt && (
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(cluster.php.bridgeLastCheckedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 break-all">
                    {cluster.php.bridgeLastMessage || "No test ping recorded yet."}
                  </p>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={testingBridge1}
                    onClick={() => void handleTestBridge(1)}
                    className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-2xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingBridge1 ? "Pinging Bridge 1..." : "Send Test Request to Bridge 1"}
                  </button>
                </div>
              </div>
            )}

            {/* BRIDGE 2 CARD */}
            {(activeBridgeTab === "both" || activeBridgeTab === "bridge_2") && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-[#0D1A36] text-sky-300 flex items-center justify-center font-bold text-xs">
                      B2
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        PHP Bridge 2 (Secondary / Backup)
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusTone(
                            cluster.php.bridge2LastStatus === "not_installed" ? "configured" : (cluster.php.bridge2LastStatus || "not_configured")
                          )}`}
                        >
                          {phpStatusLabel(cluster.php.bridge2LastStatus || "not_configured")}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Secondary / backup bridge script endpoint &amp; MySQL configuration
                      </p>
                    </div>
                  </div>
                  <a
                    href="/api/admin/server/download-bridge-php?bridge=2"
                    download="bridge2.php"
                    className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download bridge2.php
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 2 Endpoint URL
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2EndpointUrl || ""}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2EndpointUrl: e.target.value },
                        })
                      }
                      placeholder="https://server2.yourdomain.com/bridge2.php"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs sm:text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        BRIDGE_KEY 2{" "}
                        {cluster.php.hasBridge2ApiKey && !bridge2ApiKeyInput && (
                          <span className="font-mono text-emerald-700">
                            (Saved: {cluster.php.bridge2ApiKeyPreview})
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const key = generateClientApiKey();
                          setBridge2ApiKeyInput(key);
                          showToast("New Bridge 2 Key generated. Click Save or Send Test Request.", "info");
                        }}
                        className="text-[11px] font-bold text-[#0D1A36] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-sky-500" />
                        Generate Key
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bridge2ApiKeyInput}
                      onChange={(e) => setBridge2ApiKeyInput(e.target.value)}
                      placeholder={
                        cluster.php.hasBridge2ApiKey
                          ? "Leave blank to keep saved key, or enter new key"
                          : "Enter Bridge 2 secret key (e.g. Billal2026@bd2)"
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Auth Header Name
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2HeaderName || "X-Bridge-Key"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2HeaderName: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 2 DB Host
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2DbHost || "localhost"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2DbHost: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 2 DB Name
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2DbName || "veloralb_lottery"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2DbName: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 2 DB User
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2DbUser || "veloralb_billal"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2DbUser: e.target.value },
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Bridge 2 DB Password{" "}
                      {cluster.php.hasBridge2DbPassword && !bridge2DbPasswordInput && (
                        <span className="text-emerald-700 font-semibold">(Saved in bridge2.php config)</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={bridge2DbPasswordInput}
                      onChange={(e) => setBridge2DbPasswordInput(e.target.value)}
                      placeholder={
                        cluster.php.hasBridge2DbPassword
                          ? "•••••••• (leave blank to keep saved password)"
                          : "Enter Bridge 2 DB password"
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      ALLOWED_ORIGINS (comma-separated or *)
                    </label>
                    <input
                      type="text"
                      value={cluster.php.bridge2AllowedOrigins || "*"}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          php: { ...cluster.php, bridge2AllowedOrigins: e.target.value },
                        })
                      }
                      placeholder="*"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Status & Test Button */}
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-700">
                      {cluster.php.bridge2LastHttpCode
                        ? `HTTP ${cluster.php.bridge2LastHttpCode} · ${cluster.php.bridge2LastLatencyMs ?? 0} ms latency`
                        : "Ready to test bridge2.php connection"}
                    </span>
                    {cluster.php.bridge2LastCheckedAt && (
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(cluster.php.bridge2LastCheckedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 break-all">
                    {cluster.php.bridge2LastMessage || "No test ping recorded yet."}
                  </p>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={testingBridge2}
                    onClick={() => void handleTestBridge(2)}
                    className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-2xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingBridge2 ? "Pinging Bridge 2..." : "Send Test Request to Bridge 2"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live bridge.php SQL Query / Execute Runner */}
          <div id="bridge-sql-runner" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#0D1A36]" />
                <span className="text-sm font-bold text-slate-900">
                  Live PHP Bridge SQL Runner (<span className="font-mono">query</span> / <span className="font-mono">execute</span>)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBridgeSqlAction("query");
                    setBridgeSqlText("SHOW TABLES");
                    setBridgeSqlParams("[]");
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-mono text-slate-700 cursor-pointer"
                >
                  SHOW TABLES
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBridgeSqlAction("query");
                    setBridgeSqlText("SELECT DATABASE() AS db_name, NOW() AS server_time");
                    setBridgeSqlParams("[]");
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-mono text-slate-700 cursor-pointer"
                >
                  SELECT DATABASE()
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBridgeSqlAction("query");
                    setBridgeSqlText("SELECT COUNT(*) AS total_users FROM users");
                    setBridgeSqlParams("[]");
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-mono text-slate-700 cursor-pointer"
                >
                  COUNT users
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Bridge
                </label>
                <select
                  value={bridgeSqlTarget}
                  onChange={(e) =>
                    setBridgeSqlTarget(e.target.value === "bridge_2" ? "bridge_2" : "bridge_1")
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
                >
                  <option value="bridge_1">Bridge 1 (Primary)</option>
                  <option value="bridge_2">Bridge 2 (Secondary)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Action
                </label>
                <select
                  value={bridgeSqlAction}
                  onChange={(e) =>
                    setBridgeSqlAction(e.target.value === "execute" ? "execute" : "query")
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono"
                >
                  <option value="query">query (SELECT / SHOW)</option>
                  <option value="execute">execute (INSERT / UPDATE / DELETE)</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SQL Statement
                </label>
                <input
                  type="text"
                  value={bridgeSqlText}
                  onChange={(e) => setBridgeSqlText(e.target.value)}
                  placeholder="SHOW TABLES"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Params (JSON)
                </label>
                <input
                  type="text"
                  value={bridgeSqlParams}
                  onChange={(e) => setBridgeSqlParams(e.target.value)}
                  placeholder="[]"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-slate-500 font-mono">
                Running via: {bridgeSqlTarget === "bridge_2" ? (cluster.php.bridge2EndpointUrl || "Bridge 2 (not set)") : (cluster.php.endpointUrl || "Bridge 1 (not set)")}
              </span>
              <button
                type="button"
                disabled={runningBridgeSql}
                onClick={() => void handleRunBridgeSql()}
                className="min-h-[40px] px-4 rounded-xl bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-2xs"
              >
                <Terminal className="w-3.5 h-3.5" />
                {runningBridgeSql ? "Running SQL..." : `Run ${bridgeSqlAction} on ${bridgeSqlTarget === "bridge_2" ? "Bridge 2" : "Bridge 1"}`}
              </button>
            </div>

            {bridgeSqlOutput && (
              <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-[11px] font-mono overflow-auto max-h-56 leading-relaxed">
                {bridgeSqlOutput}
              </pre>
            )}
          </div>

          {/* 1-Click Schema Tools Toolbar & Guidance */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#0D1A36]" />
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  1-Click Database Schema Tools (schema.sql)
                </span>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">
                12 Production Tables · InnoDB · UTF8MB4
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Easily inspect, copy, or download the full MySQL database schema to run directly via phpMyAdmin or the Live PHP Bridge SQL Runner above.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleOpenSchema()}
                className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <FileCode2 className="w-3.5 h-3.5 text-[#0D1A36]" />
                1-Click Load / View Schema
              </button>
              <button
                type="button"
                onClick={() => void handleCopySchemaSql()}
                className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                {copiedSchema ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-bold">Copied to Clipboard!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-600" />
                    <span>Copy schema.sql</span>
                  </>
                )}
              </button>
              <a
                href="/api/admin/schema-sql/download"
                download="schema.sql"
                className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                Download schema.sql
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: HOST ENVIRONMENT METRICS (MySQL cluster pool section removed per user request) */}
      {runtime && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0D1A36]" />
              <h3 className="text-sm font-bold text-slate-900">Active Host Environment</h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Host: {runtime.hostname}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500">Platform</p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">
                {runtime.platform} / {runtime.arch}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500">CPU Cores</p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.cpuCores} vCPU</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500">Process RAM</p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.rssMemoryMb} MB</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500">1m Load Avg</p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.loadAvg1m}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500">Live Sockets</p>
              <p className="mt-0.5 font-mono font-bold text-emerald-700">
                {runtime.activeWebSockets}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-slate-500 flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                DB Storage
              </p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.dbFileSizeKb} KB</p>
            </div>
          </div>
        </section>
      )}

      {/* Save Configuration Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500">
          Last updated:{" "}
          <span className="font-mono text-slate-700">
            {new Date(cluster.updatedAt).toLocaleString()}
          </span>
        </p>
        <button
          type="submit"
          disabled={saving || !canEdit}
          className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving Cluster Config..." : "Save Server & Dual PHP Bridge Config"}
        </button>
      </div>

      {/* MySQL Schema Modal */}
      {schemaOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 bg-[#0B152B] text-white flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-amber-400/15 text-amber-300 flex items-center justify-center">
                  <FileCode2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold">MySQL Production Schema (schema.sql)</h3>
                  <p className="text-[11px] text-slate-300">
                    database/schema.sql · 15.5 KB · 12 Tables (InnoDB / UTF8MB4)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySchemaSql()}
                  className="min-h-[34px] px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {copiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-800" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSchema ? "Copied!" : "Copy All SQL"}
                </button>
                <a
                  href="/api/admin/schema-sql/download"
                  download="schema.sql"
                  className="min-h-[34px] px-3 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => handleLoadSchemaIntoRunner()}
                  className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Load into Runner
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaOpen(false)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-5 py-2.5 bg-slate-900 border-b border-slate-800 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Ready for phpMyAdmin, cPanel MySQL import or local MySQL CLI:</span>
              <span className="font-mono text-emerald-400 text-[10.5px]">
                Tip: In cPanel phpMyAdmin, click &quot;Import&quot; or copy &amp; paste into the &quot;SQL&quot; tab.
              </span>
            </div>

            <div className="p-4 overflow-auto bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed flex-1 select-all">
              {schemaLoading ? (
                <div className="py-12 text-center text-slate-400">Loading SQL schema from database/schema.sql...</div>
              ) : (
                <pre className="whitespace-pre-wrap">{schemaSql}</pre>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
