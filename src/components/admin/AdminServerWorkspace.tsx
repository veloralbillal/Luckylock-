import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  GitFork,
  HardDrive,
  KeyRound,
  Lock,
  Package,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useToast } from "../ToastProvider";
import { apiRequest, getStoredToken } from "../../lib/api";
import type {
  AdminSecurityCheckResponse,
  AdminServerStatusResponse,
  LoadBalancerStrategy,
  ServerClusterConfig,
  ServerRuntimeMetrics,
} from "../../types/lottery";

interface AdminServerWorkspaceProps {
  canEdit: boolean;
}

type ServerSubTab = "databases" | "load_balancer" | "security" | "sql_tools";

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function AdminServerWorkspace({ canEdit }: AdminServerWorkspaceProps) {
  const { showToast } = useToast();
  const [cluster, setCluster] = useState<ServerClusterConfig | null>(null);
  const [runtime, setRuntime] = useState<ServerRuntimeMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ServerSubTab>("databases");

  // Global actions
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);

  // DB 1 & DB 2 Password Drafts + Test States
  const [db1PasswordInput, setDb1PasswordInput] = useState("");
  const [db2PasswordInput, setDb2PasswordInput] = useState("");
  const [testingDb1, setTestingDb1] = useState(false);
  const [testingDb2, setTestingDb2] = useState(false);
  const [syncingBlogSql, setSyncingBlogSql] = useState(false);

  // Dual PHP Bridge Drafts & Test States
  const [showBridge1, setShowBridge1] = useState(false);
  const [showBridge2, setShowBridge2] = useState(false);
  const [bridge1ApiKeyInput, setBridge1ApiKeyInput] = useState("");
  const [bridge1DbPasswordInput, setBridge1DbPasswordInput] = useState("");
  const [bridge2ApiKeyInput, setBridge2ApiKeyInput] = useState("");
  const [bridge2DbPasswordInput, setBridge2DbPasswordInput] = useState("");
  const [testingBridge1, setTestingBridge1] = useState(false);
  const [testingBridge2, setTestingBridge2] = useState(false);
  const [rotatingKeyTarget, setRotatingKeyTarget] = useState<"bridge_1" | "bridge_2" | "both" | null>(null);

  // Load Balancer
  const [testingRoute, setTestingRoute] = useState(false);
  const [routeResult, setRouteResult] = useState<string | null>(null);

  // Security Audit
  const [securityReport, setSecurityReport] = useState<AdminSecurityCheckResponse | null>(null);
  const [runningSecurity, setRunningSecurity] = useState(false);

  // Hosting Package Builder
  const [rebuildingPackage, setRebuildingPackage] = useState(false);

  // SQL Runner & Schema Modal
  const [bridgeSqlTarget, setBridgeSqlTarget] = useState<"bridge_1" | "bridge_2">("bridge_1");
  const [bridgeSqlAction, setBridgeSqlAction] = useState<"query" | "execute">("query");
  const [bridgeSqlText, setBridgeSqlText] = useState("SHOW TABLES");
  const [bridgeSqlParams, setBridgeSqlParams] = useState("[]");
  const [runningBridgeSql, setRunningBridgeSql] = useState(false);
  const [bridgeSqlOutput, setBridgeSqlOutput] = useState<string | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);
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

  const handleRunSecurityCheck = async () => {
    setRunningSecurity(true);
    setActiveTab("security");
    try {
      const res = await apiRequest<AdminSecurityCheckResponse>("/api/admin/server/security-check", {
        method: "POST",
      });
      setSecurityReport(res);
      showToast(
        `Security Check: ${res.score}% (${res.passedCount} passed, ${res.warnCount} warnings, ${res.failCount} issues)`,
        res.failCount > 0 ? "info" : "success"
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Security check failed.", "error");
    } finally {
      setRunningSecurity(false);
    }
  };

  const [downloadingPackage, setDownloadingPackage] = useState(false);

  const triggerAuthenticatedDownload = async (endpoint: string, fallbackFileName: string) => {
    const token = getStoredToken();
    const res = await fetch(endpoint, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new Error(errBody?.message || `Download failed (${res.status}).`);
    }
    const blob = await res.blob();
    const disp = res.headers.get("content-disposition") || "";
    const match = disp.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
    const fileName = match?.[1]?.replace(/["']/g, "").trim() || fallbackFileName;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadHostingPackage = async (clean = false) => {
    setDownloadingPackage(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await triggerAuthenticatedDownload(
        clean
          ? "/api/admin/server/download-hosting-package?clean=1"
          : "/api/admin/server/download-hosting-package",
        clean ? `lottery-winner-clean-install-${stamp}.zip` : `lottery-winner-hosting-${stamp}.zip`
      );
      showToast(
        clean
          ? "Clean install .ZIP downloaded (no live DB). Set startup file to app.cjs."
          : "Full Hosting .ZIP downloaded (includes dist/, prebuilt/, live DB & media). Startup file: app.cjs.",
        "success"
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not download hosting package.", "error");
    } finally {
      setDownloadingPackage(false);
    }
  };

  const handleDownloadSchemaFile = async () => {
    try {
      await triggerAuthenticatedDownload("/api/admin/schema-sql/download", "schema.sql");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not download schema.sql.", "error");
    }
  };

  const handleRebuildHostingPackage = async () => {
    setRebuildingPackage(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/admin/server/rebuild-package", {
        method: "POST",
      });
      showToast(res.message || "Production package rebuilt & synced.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Package rebuild failed.", "error");
    } finally {
      setRebuildingPackage(false);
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
          mysql: {
            ...cluster.mysql,
            ...(db1PasswordInput ? { password: db1PasswordInput } : {}),
          },
          php: {
            ...cluster.php,
            mode:
              cluster.php.bridge2EndpointUrl?.trim() && cluster.php.endpointUrl?.trim()
                ? "dual_bridge"
                : cluster.php.mode || "bridge_api",
            ...(db2PasswordInput ? { manualDbPassword: db2PasswordInput } : {}),
            ...(bridge1ApiKeyInput.trim() ? { bridgeApiKey: bridge1ApiKeyInput.trim() } : {}),
            ...(bridge1DbPasswordInput ? { bridgeDbPassword: bridge1DbPasswordInput } : {}),
            ...(bridge2ApiKeyInput.trim() ? { bridge2ApiKey: bridge2ApiKeyInput.trim() } : {}),
            ...(bridge2DbPasswordInput ? { bridge2DbPassword: bridge2DbPasswordInput } : {}),
          },
        },
      });
      setCluster(res.cluster);
      setRuntime(res.runtime);
      setDb1PasswordInput("");
      setDb2PasswordInput("");
      setBridge1ApiKeyInput("");
      setBridge1DbPasswordInput("");
      setBridge2ApiKeyInput("");
      setBridge2DbPasswordInput("");
      showToast(res.message || "Server, 2 Databases & Load Balancer configuration saved.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTestDb1 = async () => {
    if (!cluster) return;
    setTestingDb1(true);
    try {
      const res = await apiRequest<{
        connected: boolean;
        message: string;
        cluster: ServerClusterConfig;
      }>("/api/admin/server/mysql-test", {
        method: "POST",
        body: {
          host: cluster.mysql.host,
          port: cluster.mysql.port,
          database: cluster.mysql.database,
          username: cluster.mysql.username,
          ...(db1PasswordInput ? { password: db1PasswordInput } : {}),
        },
      });
      setCluster(res.cluster);
      if (db1PasswordInput) setDb1PasswordInput("");
      showToast(res.message, res.connected ? "success" : "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Database 1 test failed.", "error");
    } finally {
      setTestingDb1(false);
    }
  };

  const handleTestDb2 = async () => {
    if (!cluster) return;
    setTestingDb2(true);
    try {
      const res = await apiRequest<{
        connected: boolean;
        message: string;
        cluster: ServerClusterConfig;
      }>("/api/admin/server/php-manual-test", {
        method: "POST",
        body: {
          manualDbHost: cluster.php.manualDbHost || "localhost",
          manualDbPort: cluster.php.manualDbPort || 3306,
          manualDbName: cluster.php.manualDbName || "",
          manualDbUser: cluster.php.manualDbUser || "",
          ...(db2PasswordInput ? { manualDbPassword: db2PasswordInput } : {}),
          syncToPrimary: false,
        },
      });
      setCluster(res.cluster);
      if (db2PasswordInput) setDb2PasswordInput("");
      showToast(res.message, res.connected ? "success" : "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Database 2 test failed.", "error");
    } finally {
      setTestingDb2(false);
    }
  };

  const handleSyncDb1ToBridge1 = () => {
    if (!cluster) return;
    setCluster({
      ...cluster,
      php: {
        ...cluster.php,
        bridgeDbHost: cluster.mysql.host || "localhost",
        bridgeDbName: cluster.mysql.database || cluster.php.bridgeDbName,
        bridgeDbUser: cluster.mysql.username || cluster.php.bridgeDbUser,
      },
    });
    if (db1PasswordInput && !bridge1DbPasswordInput) {
      setBridge1DbPasswordInput(db1PasswordInput);
    }
    setShowBridge1(true);
    showToast("Copied DB 1 details into PHP Bridge 1 config. Click Save All to update.", "info");
  };

  const handleCopyDb1ToDb2 = () => {
    if (!cluster) return;
    setCluster({
      ...cluster,
      php: {
        ...cluster.php,
        manualDbHost: cluster.mysql.host || "localhost",
        manualDbPort: cluster.mysql.port || 3306,
        manualDbName: cluster.mysql.database || "",
        manualDbUser: cluster.mysql.username || "",
        bridge2DbHost: cluster.mysql.host || "localhost",
        bridge2DbName: cluster.mysql.database || "",
        bridge2DbUser: cluster.mysql.username || "",
      },
    });
    if (db1PasswordInput && !db2PasswordInput) {
      setDb2PasswordInput(db1PasswordInput);
    }
    showToast("Copied DB 1 fields to DB 2. Adjust DB Name/Host if using a second server.", "info");
  };

  const handleSyncBlogSql = async () => {
    setSyncingBlogSql(true);
    try {
      const res = await apiRequest<{
        syncedToMysql: boolean;
        message: string;
      }>("/api/admin/blog/sync-sql", { method: "POST" });
      showToast(res.message, res.syncedToMysql ? "success" : "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Blog SQL sync failed.", "error");
    } finally {
      setSyncingBlogSql(false);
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
          endpointUrl: isB2 ? cluster.php.bridge2EndpointUrl || "" : cluster.php.endpointUrl,
          bridgeHeaderName: isB2
            ? cluster.php.bridge2HeaderName || "X-Bridge-Key"
            : cluster.php.bridgeHeaderName || "X-Bridge-Key",
          ...(isB2
            ? bridge2ApiKeyInput.trim()
              ? { bridgeApiKey: bridge2ApiKeyInput.trim() }
              : {}
            : bridge1ApiKeyInput.trim()
              ? { bridgeApiKey: bridge1ApiKeyInput.trim() }
              : {}),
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

  const handleApplyBalancePreset = (strategy: LoadBalancerStrategy, w1: number, w2: number) => {
    if (!cluster) return;
    setCluster({
      ...cluster,
      loadBalancer: {
        ...cluster.loadBalancer,
        enabled: true,
        autoFailover: true,
        strategy,
      },
      nodes: cluster.nodes.map((node, idx) => ({
        ...node,
        enabled: true,
        weight: idx === 0 ? w1 : w2,
      })),
    });
    showToast(`Applied ${strategy.replace("_", " ")} (${w1}% / ${w2}%). Click Save All to persist.`, "info");
  };

  const handleWeightSlider = (w1: number) => {
    if (!cluster) return;
    const clamped = Math.max(0, Math.min(100, w1));
    const w2 = 100 - clamped;
    setCluster({
      ...cluster,
      loadBalancer: {
        ...cluster.loadBalancer,
        strategy: "weighted",
      },
      nodes: cluster.nodes.map((node, idx) => ({
        ...node,
        weight: idx === 0 ? clamped : w2,
      })),
    });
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

  const handleRunBridgeSql = async () => {
    if (!cluster) return;
    let parsedParams: unknown[] = [];
    if (bridgeSqlParams.trim()) {
      try {
        const parsed = JSON.parse(bridgeSqlParams);
        if (!Array.isArray(parsed)) {
          showToast('Params must be a JSON array, e.g. [] or [1, "active"].', "error");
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
          endpointUrl:
            bridgeSqlTarget === "bridge_2" ? cluster.php.bridge2EndpointUrl || "" : cluster.php.endpointUrl,
          bridgeHeaderName:
            bridgeSqlTarget === "bridge_2"
              ? cluster.php.bridge2HeaderName || "X-Bridge-Key"
              : cluster.php.bridgeHeaderName || "X-Bridge-Key",
          ...(bridgeSqlTarget === "bridge_2"
            ? bridge2ApiKeyInput.trim()
              ? { bridgeApiKey: bridge2ApiKeyInput.trim() }
              : {}
            : bridge1ApiKeyInput.trim()
              ? { bridgeApiKey: bridge1ApiKeyInput.trim() }
              : {}),
          action: bridgeSqlAction,
          sql: bridgeSqlText,
          params: parsedParams,
        },
      });
      const targetLabel = bridgeSqlTarget === "bridge_2" ? "Bridge 2" : "Bridge 1";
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
          ? `${targetLabel} ${bridgeSqlAction} OK (HTTP ${res.httpStatus}, ${res.latencyMs} ms)`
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
        showToast("Schema SQL is empty.", "error");
        return;
      }
      await navigator.clipboard.writeText(sqlToCopy);
      setCopiedSchema(true);
      showToast("schema.sql copied to clipboard.", "success");
      setTimeout(() => setCopiedSchema(false), 2500);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Copy failed.", "error");
    } finally {
      setSchemaLoading(false);
    }
  };

  const handleGenerateServerBridgeKey = async (target: "bridge_1" | "bridge_2" | "both") => {
    setRotatingKeyTarget(target);
    try {
      const res = await apiRequest<{
        message: string;
        cluster: ServerClusterConfig;
      }>("/api/admin/server/generate-bridge-key", {
        method: "POST",
        body: { bridgeId: target },
      });
      setCluster(res.cluster);
      if (target === "bridge_1" || target === "both") {
        setBridge1ApiKeyInput("");
        setShowBridge1(true);
      }
      if (target === "bridge_2" || target === "both") {
        setBridge2ApiKeyInput("");
        setShowBridge2(true);
      }
      showToast(res.message || "Bridge secret key rotated securely on server.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to rotate bridge key on server.", "error");
    } finally {
      setRotatingKeyTarget(null);
    }
  };

  if (loading || !cluster) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading Server, 2 Databases &amp; Security workspace...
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

  const statusTone = (st: string | undefined) => {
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

  const dbStatusLabel = (st: string | undefined) => {
    if (st === "connected") return "Connected";
    if (st === "unreachable") return "Unreachable";
    return "Not Tested";
  };

  const bridgeStatusLabel = (st: string | undefined) => {
    if (st === "external_connected") return "Bridge Online";
    if (st === "running") return "Running";
    if (st === "unreachable") return "Unreachable";
    return "Ready";
  };

  return (
    <form onSubmit={handleSaveConfig} className="space-y-5">
      {/* Top Action Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Server, 2 Databases &amp; Security
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span>
                Servers: <strong className="text-slate-800">{onlineNodes}/{cluster.nodes.length} Online</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                DB 1: <strong className="text-slate-800">{dbStatusLabel(cluster.mysql.lastStatus)}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                DB 2: <strong className="text-slate-800">{dbStatusLabel(cluster.php.manualDbLastStatus)}</strong>
              </span>
              {runtime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{runtime.nodeVersion}</span>
                  <span aria-hidden="true">·</span>
                  <span>Uptime {formatUptime(runtime.uptimeSeconds)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleRunHealthCheck()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking..." : "Health Check"}
            </button>

            <button
              type="button"
              disabled={runningSecurity}
              onClick={() => void handleRunSecurityCheck()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              {runningSecurity ? "Scanning..." : "Security Check"}
            </button>

            <button
              type="button"
              disabled={downloadingPackage}
              onClick={() => void handleDownloadHostingPackage()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Package className="w-3.5 h-3.5" />
              {downloadingPackage ? "Packing .ZIP..." : "Download Hosting .ZIP"}
            </button>

            <button
              type="submit"
              disabled={saving || !canEdit}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save All"}
            </button>
          </div>
        </div>

        {/* Clean 4-Tab Segmented Switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80">
          {(
            [
              { id: "databases", label: "2 Databases & Bridges", icon: Database },
              { id: "load_balancer", label: "Load Balancer", icon: GitFork },
              { id: "security", label: "Security Check", icon: ShieldCheck },
              { id: "sql_tools", label: "SQL Runner & Schema", icon: Terminal },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[140px] min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white text-slate-900 shadow-xs border border-slate-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: 2 DATABASES & BRIDGES */}
      {activeTab === "databases" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* DATABASE 1 (PRIMARY) */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Database 1 (Primary MySQL)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Main production database for live users, tickets &amp; blog
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusTone(
                    cluster.mysql.lastStatus
                  )}`}
                >
                  {dbStatusLabel(cluster.mysql.lastStatus)}
                  {cluster.mysql.lastLatencyMs ? ` · ${cluster.mysql.lastLatencyMs} ms` : ""}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                <div className="sm:col-span-8">
                  <label className="block font-semibold text-slate-700 mb-1">DB 1 Host</label>
                  <input
                    type="text"
                    value={cluster.mysql.host}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        mysql: { ...cluster.mysql, host: e.target.value },
                      })
                    }
                    placeholder="localhost or server1.domain.com"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">Port</label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={cluster.mysql.port}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        mysql: { ...cluster.mysql, port: Number(e.target.value) || 3306 },
                      })
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block font-semibold text-slate-700 mb-1">DB 1 Name</label>
                  <input
                    type="text"
                    value={cluster.mysql.database}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        mysql: { ...cluster.mysql, database: e.target.value },
                      })
                    }
                    placeholder="veloralb_lottery"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block font-semibold text-slate-700 mb-1">DB 1 Username</label>
                  <input
                    type="text"
                    value={cluster.mysql.username}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        mysql: { ...cluster.mysql, username: e.target.value },
                      })
                    }
                    placeholder="veloralb_billal"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="block font-semibold text-slate-700 mb-1">
                    DB 1 Password{" "}
                    {cluster.mysql.hasPassword && !db1PasswordInput && (
                      <span className="text-emerald-700 font-normal">(Saved)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={db1PasswordInput}
                    onChange={(e) => setDb1PasswordInput(e.target.value)}
                    placeholder={cluster.mysql.hasPassword ? "•••••••• (keep saved)" : "Enter DB 1 password"}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-4 flex items-end">
                  <label className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-semibold text-slate-700">SSL</span>
                    <input
                      type="checkbox"
                      checked={cluster.mysql.sslEnabled}
                      onChange={(e) =>
                        setCluster({
                          ...cluster,
                          mysql: { ...cluster.mysql, sslEnabled: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-[#0D1A36]"
                    />
                  </label>
                </div>
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 rounded-lg border border-slate-200 px-3 py-2 font-mono break-all">
                {cluster.mysql.lastMessage || "Click Test DB 1 to verify MySQL TCP port reachability."}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSyncDb1ToBridge1}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Copy to Bridge 1
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBridge1((v) => !v)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {showBridge1 ? "Hide Bridge 1" : "PHP Bridge 1"}
                  </button>
                  <button
                    type="button"
                    disabled={testingDb1}
                    onClick={() => void handleTestDb1()}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {testingDb1 ? "Testing..." : "Test DB 1"}
                  </button>
                </div>
              </div>

              {/* Collapsible PHP Bridge 1 */}
              {showBridge1 && (
                <div className="pt-3 border-t border-slate-200 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 flex items-center gap-2">
                      PHP Bridge 1 (cPanel API)
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusTone(
                          cluster.php.lastStatus
                        )}`}
                      >
                        {bridgeStatusLabel(cluster.php.lastStatus)}
                      </span>
                    </span>
                    <a
                      href="/api/admin/server/download-bridge-php?bridge=1"
                      download="bridge1.php"
                      className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download bridge1.php
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Bridge 1 URL</label>
                      <input
                        type="text"
                        value={cluster.php.endpointUrl}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, endpointUrl: e.target.value } })
                        }
                        placeholder="https://yourdomain.com/bridge1.php"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700">
                          Bridge 1 Secret Key{" "}
                          {cluster.php.hasBridgeApiKey && !bridge1ApiKeyInput && (
                            <span className="text-emerald-700 font-normal">
                              ({cluster.php.bridgeKeySource === "env" ? "Server Env Active" : "Stored on Server"})
                            </span>
                          )}
                        </label>
                        <button
                          type="button"
                          disabled={rotatingKeyTarget !== null || !canEdit}
                          onClick={() => void handleGenerateServerBridgeKey("bridge_1")}
                          className="text-xs font-semibold text-[#0D1A36] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          {rotatingKeyTarget === "bridge_1" ? "Rotating..." : "Rotate Key on Server"}
                        </button>
                      </div>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={bridge1ApiKeyInput}
                        onChange={(e) => setBridge1ApiKeyInput(e.target.value)}
                        placeholder={
                          cluster.php.hasBridgeApiKey
                            ? "•••••••••••• (keep server-side key or enter 24+ char override)"
                            : "Click Rotate Key on Server or enter 24+ char secret"
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">cPanel DB Host</label>
                      <input
                        type="text"
                        value={cluster.php.bridgeDbHost}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridgeDbHost: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">cPanel DB Name</label>
                      <input
                        type="text"
                        value={cluster.php.bridgeDbName}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridgeDbName: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">cPanel DB User</label>
                      <input
                        type="text"
                        value={cluster.php.bridgeDbUser}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridgeDbUser: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Allowed Origins</label>
                      <input
                        type="text"
                        value={cluster.php.bridgeAllowedOrigins || "*"}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridgeAllowedOrigins: e.target.value } })
                        }
                        placeholder="https://yourdomain.com"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono text-slate-500 truncate max-w-[260px]">
                      {cluster.php.lastMessage || "Ready to ping"}
                    </span>
                    <button
                      type="button"
                      disabled={testingBridge1}
                      onClick={() => void handleTestBridge(1)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {testingBridge1 ? "Pinging..." : "Ping Bridge 1"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* DATABASE 2 (SECONDARY / BACKUP) */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Database 2 (Secondary / Failover MySQL)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Second database for load splitting, mirror backup or failover
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusTone(
                    cluster.php.manualDbLastStatus
                  )}`}
                >
                  {dbStatusLabel(cluster.php.manualDbLastStatus)}
                  {cluster.php.manualDbLastLatencyMs ? ` · ${cluster.php.manualDbLastLatencyMs} ms` : ""}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                <div className="sm:col-span-8">
                  <label className="block font-semibold text-slate-700 mb-1">DB 2 Host</label>
                  <input
                    type="text"
                    value={cluster.php.manualDbHost || ""}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        php: { ...cluster.php, manualDbHost: e.target.value },
                      })
                    }
                    placeholder="server2.domain.com or IP"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-semibold text-slate-700 mb-1">Port</label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={cluster.php.manualDbPort || 3306}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        php: { ...cluster.php, manualDbPort: Number(e.target.value) || 3306 },
                      })
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block font-semibold text-slate-700 mb-1">DB 2 Name</label>
                  <input
                    type="text"
                    value={cluster.php.manualDbName || ""}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        php: { ...cluster.php, manualDbName: e.target.value },
                      })
                    }
                    placeholder="veloralb_shop_backup"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block font-semibold text-slate-700 mb-1">DB 2 Username</label>
                  <input
                    type="text"
                    value={cluster.php.manualDbUser || ""}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        php: { ...cluster.php, manualDbUser: e.target.value },
                      })
                    }
                    placeholder="veloralb_billal2"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="block font-semibold text-slate-700 mb-1">
                    DB 2 Password{" "}
                    {cluster.php.hasManualDbPassword && !db2PasswordInput && (
                      <span className="text-emerald-700 font-normal">(Saved)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={db2PasswordInput}
                    onChange={(e) => setDb2PasswordInput(e.target.value)}
                    placeholder={cluster.php.hasManualDbPassword ? "•••••••• (keep saved)" : "Enter DB 2 password"}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-4 flex items-end">
                  <a
                    href="/api/admin/server/download-db-config-php"
                    download="db-config.php"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    db-config.php
                  </a>
                </div>
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 rounded-lg border border-slate-200 px-3 py-2 font-mono break-all">
                {cluster.php.manualDbLastMessage || "Click Test DB 2 to verify Secondary MySQL connectivity."}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCopyDb1ToDb2}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Copy from DB 1
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBridge2((v) => !v)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {showBridge2 ? "Hide Bridge 2" : "PHP Bridge 2"}
                  </button>
                  <button
                    type="button"
                    disabled={testingDb2}
                    onClick={() => void handleTestDb2()}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {testingDb2 ? "Testing..." : "Test DB 2"}
                  </button>
                </div>
              </div>

              {/* Collapsible PHP Bridge 2 */}
              {showBridge2 && (
                <div className="pt-3 border-t border-slate-200 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 flex items-center gap-2">
                      PHP Bridge 2 (Secondary cPanel)
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusTone(
                          cluster.php.bridge2LastStatus
                        )}`}
                      >
                        {bridgeStatusLabel(cluster.php.bridge2LastStatus)}
                      </span>
                    </span>
                    <a
                      href="/api/admin/server/download-bridge-php?bridge=2"
                      download="bridge2.php"
                      className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download bridge2.php
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Bridge 2 URL</label>
                      <input
                        type="text"
                        value={cluster.php.bridge2EndpointUrl || ""}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridge2EndpointUrl: e.target.value } })
                        }
                        placeholder="https://server2.yourdomain.com/bridge2.php"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-700">
                          Bridge 2 Secret Key{" "}
                          {cluster.php.hasBridge2ApiKey && !bridge2ApiKeyInput && (
                            <span className="text-emerald-700 font-normal">
                              ({cluster.php.bridge2KeySource === "env" ? "Server Env Active" : "Stored on Server"})
                            </span>
                          )}
                        </label>
                        <button
                          type="button"
                          disabled={rotatingKeyTarget !== null || !canEdit}
                          onClick={() => void handleGenerateServerBridgeKey("bridge_2")}
                          className="text-xs font-semibold text-[#0D1A36] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          {rotatingKeyTarget === "bridge_2" ? "Rotating..." : "Rotate Key on Server"}
                        </button>
                      </div>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={bridge2ApiKeyInput}
                        onChange={(e) => setBridge2ApiKeyInput(e.target.value)}
                        placeholder={
                          cluster.php.hasBridge2ApiKey
                            ? "•••••••••••• (keep server-side key or enter 24+ char override)"
                            : "Click Rotate Key on Server or enter 24+ char secret"
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bridge 2 DB Host</label>
                      <input
                        type="text"
                        value={cluster.php.bridge2DbHost || "localhost"}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridge2DbHost: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bridge 2 DB Name</label>
                      <input
                        type="text"
                        value={cluster.php.bridge2DbName || ""}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridge2DbName: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bridge 2 DB User</label>
                      <input
                        type="text"
                        value={cluster.php.bridge2DbUser || ""}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridge2DbUser: e.target.value } })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Allowed Origins</label>
                      <input
                        type="text"
                        value={cluster.php.bridge2AllowedOrigins || "*"}
                        onChange={(e) =>
                          setCluster({ ...cluster, php: { ...cluster.php, bridge2AllowedOrigins: e.target.value } })
                        }
                        placeholder="https://yourdomain.com"
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono text-slate-500 truncate max-w-[260px]">
                      {cluster.php.bridge2LastMessage || "Ready to ping"}
                    </span>
                    <button
                      type="button"
                      disabled={testingBridge2}
                      onClick={() => void handleTestBridge(2)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {testingBridge2 ? "Pinging..." : "Ping Bridge 2"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Quick Schema & Active Bridge Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">Active SQL Bridge Target:</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    setCluster({ ...cluster, php: { ...cluster.php, activeBridge: "bridge_1" } })
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    (cluster.php.activeBridge || "bridge_1") === "bridge_1"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600"
                  }`}
                >
                  Bridge 1 (Primary)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCluster({ ...cluster, php: { ...cluster.php, activeBridge: "bridge_2" } })
                  }
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    cluster.php.activeBridge === "bridge_2"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600"
                  }`}
                >
                  Bridge 2 (Secondary)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingBlogSql}
                onClick={() => void handleSyncBlogSql()}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5 text-emerald-700" />
                {syncingBlogSql ? "Syncing SQL..." : "Sync Blog SQL Tables"}
              </button>
              <button
                type="button"
                onClick={() => void handleOpenSchema()}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                View schema.sql
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EASY LOAD BALANCER */}
      {activeTab === "load_balancer" && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  2-Server Load Balancing Controls
                </h3>
                <p className="text-xs text-slate-500">
                  Pick a quick preset or adjust the slider to balance traffic between Server 1 and Server 2
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cluster.loadBalancer.enabled}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        loadBalancer: { ...cluster.loadBalancer, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#0D1A36]"
                  />
                  Enabled
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cluster.loadBalancer.autoFailover}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        loadBalancer: { ...cluster.loadBalancer, autoFailover: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#0D1A36]"
                  />
                  Auto-Failover
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cluster.loadBalancer.stickySession}
                    onChange={(e) =>
                      setCluster({
                        ...cluster,
                        loadBalancer: { ...cluster.loadBalancer, stickySession: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#0D1A36]"
                  />
                  Sticky Session
                </label>
              </div>
            </div>

            {/* 1-Click Balance Mode Presets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => handleApplyBalancePreset("round_robin", 50, 50)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  cluster.loadBalancer.strategy === "round_robin"
                    ? "border-[#0D1A36] bg-slate-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-bold text-slate-900">50 / 50 Equal Split</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Alternates traffic evenly between Server 1 &amp; Server 2
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleApplyBalancePreset("weighted", 60, 40)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  cluster.loadBalancer.strategy === "weighted"
                    ? "border-[#0D1A36] bg-slate-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-bold text-slate-900">Weighted Split (60 / 40)</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Custom slider ratio between Server 1 and Server 2
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleApplyBalancePreset("failover", 100, 0)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  cluster.loadBalancer.strategy === "failover"
                    ? "border-[#0D1A36] bg-slate-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-bold text-slate-900">Primary + Auto-Backup</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  100% on Server 1; switches to Server 2 if Server 1 drops
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleApplyBalancePreset("least_connections", 50, 50)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  cluster.loadBalancer.strategy === "least_connections"
                    ? "border-[#0D1A36] bg-slate-50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-bold text-slate-900">Least Connections</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Routes to whichever healthy server is least busy
                </p>
              </button>
            </div>

            {/* Easy Traffic Slider + Visual Bar */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-semibold text-slate-800">
                  Traffic Split: Server 1 ({node1Pct}%) / Server 2 ({node2Pct}%)
                </span>
                <button
                  type="button"
                  disabled={testingRoute}
                  onClick={() => void handleTestRouting()}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Activity className="w-3.5 h-3.5" />
                  {testingRoute ? "Routing..." : "Test Load Balance"}
                </button>
              </div>

              <div className="h-3 rounded-full overflow-hidden bg-slate-200 flex">
                <div
                  className="bg-[#0D1A36] transition-all"
                  style={{ width: `${node1Pct}%` }}
                />
                <div
                  className="bg-emerald-600 transition-all"
                  style={{ width: `${node2Pct}%` }}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>Server 1 Weight: {cluster.nodes[0]?.weight ?? 50}%</span>
                  <span>Server 2 Weight: {cluster.nodes[1]?.weight ?? 50}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={cluster.nodes[0]?.weight ?? 50}
                  onChange={(e) => handleWeightSlider(Number(e.target.value))}
                  className="w-full accent-[#0D1A36] cursor-pointer"
                />
              </div>

              {routeResult && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 font-medium">
                  {routeResult}
                </div>
              )}
            </div>
          </section>

          {/* Server 1 & Server 2 Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {cluster.nodes.slice(0, 2).map((node, idx) => (
              <section
                key={node.id}
                className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Server {idx + 1} ({node.role === "primary" ? "Primary" : "Secondary"})
                    </h4>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Routed requests: {node.routedRequests}
                      {node.lastLatencyMs ? ` · ${node.lastLatencyMs} ms` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusTone(
                        node.lastStatus
                      )}`}
                    >
                      {node.lastStatus}
                    </span>
                    <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={node.enabled}
                        onChange={(e) => {
                          const next = [...cluster.nodes];
                          next[idx] = { ...node, enabled: e.target.checked };
                          setCluster({ ...cluster, nodes: next });
                        }}
                        className="w-4 h-4 accent-[#0D1A36]"
                      />
                      Active
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Server Name</label>
                    <input
                      type="text"
                      value={node.name}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, name: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Region</label>
                    <input
                      type="text"
                      value={node.region}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, region: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Host URL</label>
                    <input
                      type="text"
                      value={node.hostUrl}
                      onChange={(e) => {
                        const next = [...cluster.nodes];
                        next[idx] = { ...node, hostUrl: e.target.value };
                        setCluster({ ...cluster, nodes: next });
                      }}
                      placeholder={`https://server${idx + 1}.yourdomain.com`}
                      className="w-full min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>

                <p className="text-[11px] font-mono text-slate-500 break-all">
                  {node.lastCheckMessage}
                </p>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: 1-CLICK SECURITY CHECK */}
      {activeTab === "security" && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Server, 2-DB &amp; Bridge Security Audit
              </h3>
              <p className="text-xs text-slate-500">
                Verifies HTTPS transport, Bridge API keys, CORS restrictions, DB password strength, failover, and SQL tables
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={rotatingKeyTarget !== null || !canEdit}
                onClick={() => void handleGenerateServerBridgeKey("both")}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {rotatingKeyTarget === "both" ? "Generating on Server..." : "Generate Strong Bridge Keys (Server)"}
              </button>
              <button
                type="button"
                disabled={runningSecurity}
                onClick={() => void handleRunSecurityCheck()}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {runningSecurity ? "Scanning..." : "Run Security Check"}
              </button>
            </div>
          </div>

          {!securityReport ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center space-y-3">
              <Lock className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">No security scan run yet</p>
                <p className="text-xs text-slate-500">
                  Click Run Security Check to audit your 2 databases, PHP bridges, session secret, HTTPS, and schema tables.
                </p>
              </div>
              <button
                type="button"
                disabled={runningSecurity}
                onClick={() => void handleRunSecurityCheck()}
                className="min-h-[40px] px-5 py-2 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Run Security Check Now
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Security Score</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {securityReport.score}% ({securityReport.grade})
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                  <p className="text-xs text-emerald-700">Passed</p>
                  <p className="mt-1 text-xl font-bold text-emerald-800">
                    {securityReport.passedCount}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-xs text-amber-800">Warnings</p>
                  <p className="mt-1 text-xl font-bold text-amber-900">
                    {securityReport.warnCount}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-xs text-rose-700">Critical Issues</p>
                  <p className="mt-1 text-xl font-bold text-rose-800">
                    {securityReport.failCount}
                  </p>
                </div>
              </div>

              {/* Audit Checklist */}
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 overflow-hidden">
                {securityReport.checks.map((item) => {
                  const Icon =
                    item.status === "pass"
                      ? CheckCircle2
                      : item.status === "warn"
                        ? AlertTriangle
                        : XCircle;
                  const tone =
                    item.status === "pass"
                      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                      : item.status === "warn"
                        ? "text-amber-800 bg-amber-50 border-amber-200"
                        : "text-rose-700 bg-rose-50 border-rose-200";
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 sm:p-4 bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-slate-400">· {item.category}</span>
                        </div>
                        <p className="text-xs text-slate-700">{item.detail}</p>
                        {item.status !== "pass" && (
                          <p className="text-xs text-slate-500">
                            Fix: <span className="text-slate-800 font-medium">{item.recommendation}</span>
                          </p>
                        )}
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 self-start ${tone}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {item.status.toUpperCase()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: SQL RUNNER & SCHEMA */}
      {activeTab === "sql_tools" && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Live PHP Bridge SQL Runner
                </h3>
                <p className="text-xs text-slate-500">
                  Run read queries or CREATE/INSERT statements directly on Bridge 1 or Bridge 2
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "SHOW TABLES", sql: "SHOW TABLES" },
                  { label: "SELECT DATABASE()", sql: "SELECT DATABASE() AS db_name, NOW() AS server_time" },
                  { label: "COUNT blog_posts", sql: "SELECT COUNT(*) AS total_posts FROM blog_posts" },
                  { label: "COUNT users", sql: "SELECT COUNT(*) AS total_users FROM users" },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBridgeSqlAction("query");
                      setBridgeSqlText(preset.sql);
                      setBridgeSqlParams("[]");
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-mono text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">Target Bridge</label>
                <select
                  value={bridgeSqlTarget}
                  onChange={(e) =>
                    setBridgeSqlTarget(e.target.value === "bridge_2" ? "bridge_2" : "bridge_1")
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"
                >
                  <option value="bridge_1">Bridge 1 (Primary)</option>
                  <option value="bridge_2">Bridge 2 (Secondary)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">Action</label>
                <select
                  value={bridgeSqlAction}
                  onChange={(e) =>
                    setBridgeSqlAction(e.target.value === "execute" ? "execute" : "query")
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono"
                >
                  <option value="query">query (SELECT / SHOW)</option>
                  <option value="execute">execute (CREATE / INSERT / UPDATE)</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">SQL Statement</label>
                <input
                  type="text"
                  value={bridgeSqlText}
                  onChange={(e) => setBridgeSqlText(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Params JSON</label>
                <input
                  type="text"
                  value={bridgeSqlParams}
                  onChange={(e) => setBridgeSqlParams(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-500">
                Endpoint:{" "}
                {bridgeSqlTarget === "bridge_2"
                  ? cluster.php.bridge2EndpointUrl || "Bridge 2 URL not set"
                  : cluster.php.endpointUrl || "Bridge 1 URL not set"}
              </span>
              <button
                type="button"
                disabled={runningBridgeSql}
                onClick={() => void handleRunBridgeSql()}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Terminal className="w-3.5 h-3.5" />
                {runningBridgeSql ? "Running..." : "Run SQL"}
              </button>
            </div>

            {bridgeSqlOutput && (
              <pre className="rounded-lg bg-slate-950 text-emerald-300 p-3.5 text-xs font-mono overflow-auto max-h-60 leading-relaxed">
                {bridgeSqlOutput}
              </pre>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Ready-to-Upload Hosting Package (.zip)</h4>
              <p className="text-xs text-slate-500">
                Includes latest <span className="font-mono">dist/</span> + <span className="font-mono">prebuilt/</span> + live <span className="font-mono">data/</span> (DB &amp; media) so Production shows 100% identical data to Development. Keeps existing cPanel <span className="font-mono">.htaccess</span> safe. Startup file: <span className="font-mono font-semibold text-slate-700">app.cjs</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={rebuildingPackage}
                onClick={() => void handleRebuildHostingPackage()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rebuildingPackage ? "animate-spin" : ""}`} />
                {rebuildingPackage ? "Rebuilding..." : "Rebuild Bundle"}
              </button>
              <button
                type="button"
                disabled={downloadingPackage}
                onClick={() => void handleDownloadHostingPackage(true)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                Clean .ZIP (No Data)
              </button>
              <button
                type="button"
                disabled={downloadingPackage}
                onClick={() => void handleDownloadHostingPackage(false)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingPackage ? "Packing..." : "Download Hosting .ZIP"}
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Production MySQL Schema (schema.sql)</h4>
              <p className="text-xs text-slate-500">
                22 InnoDB UTF8MB4 tables including blog_posts and blog_comments
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleOpenSchema()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                View Schema
              </button>
              <button
                type="button"
                onClick={() => void handleCopySchemaSql()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSchema ? "Copied" : "Copy SQL"}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSchemaFile()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download schema.sql
              </button>
            </div>
          </section>

          {runtime && (
            <section className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
              <div>
                <p className="text-slate-500">Platform</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">
                  {runtime.platform} / {runtime.arch}
                </p>
              </div>
              <div>
                <p className="text-slate-500">CPU</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.cpuCores} vCPU</p>
              </div>
              <div>
                <p className="text-slate-500">Process RAM</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.rssMemoryMb} MB</p>
              </div>
              <div>
                <p className="text-slate-500">Load Avg (1m)</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.loadAvg1m}</p>
              </div>
              <div>
                <p className="text-slate-500">Live Sockets</p>
                <p className="mt-0.5 font-mono font-bold text-emerald-700">{runtime.activeWebSockets}</p>
              </div>
              <div>
                <p className="text-slate-500 flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  JSON Store
                </p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{runtime.dbFileSizeKb} KB</p>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Save Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500 tabular-nums">
          Last updated:{" "}
          <span className="font-mono text-slate-700">
            {new Date(cluster.updatedAt).toLocaleString()}
          </span>
        </p>
        <button
          type="submit"
          disabled={saving || !canEdit}
          className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-lg bg-[#0D1A36] hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Server, 2 DBs & Balance Config"}
        </button>
      </div>

      {/* Schema Modal */}
      {schemaOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 bg-[#0B152B] text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">MySQL Production Schema (schema.sql)</h3>
                <p className="text-xs text-slate-300">
                  22 Tables including blog_posts &amp; blog_comments (InnoDB / UTF8MB4)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySchemaSql()}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSchema ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSchema ? "Copied" : "Copy All SQL"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadSchemaFile()}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setSchemaOpen(false)}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed flex-1 select-all">
              {schemaLoading ? (
                <div className="py-12 text-center text-slate-400">Loading schema.sql...</div>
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
