import {
  Briefcase,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Fingerprint,
  Globe,
  Laptop,
  Loader2,
  Mail,
  MapPin,
  MonitorSmartphone,
  Network,
  Phone,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";
import { UserAvatar } from "../UserAvatar";
import { apiRequest } from "../../lib/api";
import type { AgentApplication, AgentProgramConfig, DistrictAgent } from "../../types/lottery";

interface AdminAgentApplyWorkspaceProps {
  applications: AgentApplication[];
  allAgents: DistrictAgent[];
  agentProgram?: AgentProgramConfig;
  currencySymbol: string;
  onReload: () => Promise<void>;
  onConfirmAction: (opts: {
    title: string;
    message: string;
    tone?: "primary" | "danger";
    confirmLabel?: string;
    action: () => Promise<void>;
  }) => void;
}

const DEFAULT_AGENT_PROGRAM: AgentProgramConfig = {
  applicationsOpen: true,
  masterCommissionRate: 4.5,
  subAgentCommissionRate: 2.5,
  masterOverrideRate: 1.0,
  accountCreateBonusEnabled: true,
  accountCreateBonusAmount: 50,
  referralBonusEnabled: true,
  referralFixedBonus: 100,
  referralDepositPercent: 2.0,
  referralTicketPercent: 1.5,
  lifetimeIncomeEnabled: true,
  lifetimeIncomePercent: 1.5,
  lifetimeIncomeNote:
    "Agents earn lifetime recurring revenue share from every active player & sub-agent they onboard.",
  minCapitalRecommended: 10000,
  programHeadline: "Become an Official Agent & Earn Commission + Lifetime Income",
  programRules:
    "Keep your agent desk active with verified MFS numbers, process orders promptly, and maintain transparent player support.",
  updatedAt: "",
};

export function AdminAgentApplyWorkspace({
  applications,
  allAgents,
  agentProgram,
  currencySymbol,
  onReload,
  onConfirmAction,
}: AdminAgentApplyWorkspaceProps) {
  const { showToast } = useToast();
  const [sectionView, setSectionView] = useState<"applications" | "controls">("applications");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [tierFilter, setTierFilter] = useState<"all" | "agent" | "sub_agent">("all");
  const [refreshing, setRefreshing] = useState(false);

  // Program Controls State
  const effectiveProgram = agentProgram || DEFAULT_AGENT_PROGRAM;
  const [progForm, setProgForm] = useState<AgentProgramConfig>(effectiveProgram);
  const [savingProgram, setSavingProgram] = useState(false);

  useEffect(() => {
    if (agentProgram) {
      setProgForm(agentProgram);
    }
  }, [agentProgram]);

  // Approve Modal State
  const [approveTarget, setApproveTarget] = useState<AgentApplication | null>(null);
  const [approveTier, setApproveTier] = useState<"agent" | "sub_agent">("agent");
  const [approveRate, setApproveRate] = useState("4.5");
  const [approveParentId, setApproveParentId] = useState("");
  const [approveNote, setApproveNote] = useState("");
  const [submittingApprove, setSubmittingApprove] = useState(false);

  // Reject Modal State
  const [rejectTarget, setRejectTarget] = useState<AgentApplication | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingReject, setSubmittingReject] = useState(false);

  const masterAgents = useMemo(
    () => allAgents.filter((a) => (a.tier || "agent") === "agent" && (a.status || "active") === "active"),
    [allAgents]
  );

  const counts = useMemo(() => {
    const pending = applications.filter((a) => a.status === "pending").length;
    const approved = applications.filter((a) => a.status === "approved").length;
    const rejected = applications.filter((a) => a.status === "rejected").length;
    return { total: applications.length, pending, approved, rejected };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== "all" && app.status !== statusFilter) return false;
      if (tierFilter !== "all" && app.desiredTier !== tierFilter) return false;
      if (!q) return true;
      return (
        app.username.toLowerCase().includes(q) ||
        app.desiredUsername.toLowerCase().includes(q) ||
        app.fullName.toLowerCase().includes(q) ||
        app.businessName.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        app.contactEmail.toLowerCase().includes(q) ||
        app.district.toLowerCase().includes(q) ||
        app.division.toLowerCase().includes(q) ||
        app.ipAddress.toLowerCase().includes(q) ||
        (app.geoCity || "").toLowerCase().includes(q) ||
        (app.geoCountry || "").toLowerCase().includes(q) ||
        (app.geoIsp || "").toLowerCase().includes(q) ||
        (app.deviceFingerprint || "").toLowerCase().includes(q)
      );
    });
  }, [applications, query, statusFilter, tierFilter]);

  const handleCopy = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(`${label} copied.`, "success");
    } catch {
      showToast("Could not copy text.", "error");
    }
  };

  const openApproveModal = (app: AgentApplication) => {
    const tier = app.desiredTier || "agent";
    setApproveTarget(app);
    setApproveTier(tier);
    setApproveRate(
      String(
        tier === "sub_agent"
          ? effectiveProgram.subAgentCommissionRate
          : effectiveProgram.masterCommissionRate
      )
    );
    setApproveParentId(masterAgents[0]?.id || "");
    setApproveNote("");
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProgram(true);
    try {
      await apiRequest("/api/admin/agent-program", {
        method: "PUT",
        body: JSON.stringify(progForm),
      });
      showToast("Agent commission & income controls saved.", "success");
      await onReload();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save controls.", "error");
    } finally {
      setSavingProgram(false);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setSubmittingApprove(true);
    try {
      await apiRequest(`/api/admin/agent-applications/${approveTarget.id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          tier: approveTier,
          commissionRate: Number(approveRate),
          parentAgentId: approveTier === "sub_agent" ? approveParentId || null : null,
          adminNote: approveNote.trim(),
        }),
      });
      showToast(`Approved @${approveTarget.desiredUsername} as Official Agent.`, "success");
      setApproveTarget(null);
      await onReload();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to approve application.", "error");
    } finally {
      setSubmittingApprove(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setSubmittingReject(true);
    try {
      await apiRequest(`/api/admin/agent-applications/${rejectTarget.id}/reject`, {
        method: "POST",
        body: JSON.stringify({
          adminNote: rejectReason.trim() || "Application declined after review.",
        }),
      });
      showToast(`Application from @${rejectTarget.username} rejected.`, "success");
      setRejectTarget(null);
      setRejectReason("");
      await onReload();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to reject application.", "error");
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleDelete = (app: AgentApplication) => {
    onConfirmAction({
      title: "Delete Agent Application",
      message: `Delete the agent application record for @${app.username} (${app.fullName})?`,
      tone: "danger",
      confirmLabel: "Delete Record",
      action: async () => {
        await apiRequest(`/api/admin/agent-applications/${app.id}`, {
          method: "DELETE",
        });
        showToast("Application deleted.", "success");
        await onReload();
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Mode Switch + Live Rate Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSectionView("applications")}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              sectionView === "applications"
                ? "bg-slate-900 text-amber-300"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Applications ({counts.total})</span>
            {counts.pending > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[11px]">
                {counts.pending}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSectionView("controls")}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              sectionView === "controls"
                ? "bg-emerald-700 text-white"
                : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Commission &amp; Income Controls</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
          <span>
            Master: <strong className="text-emerald-700">{effectiveProgram.masterCommissionRate}%</strong>
          </span>
          <span>
            Sub: <strong className="text-sky-700">{effectiveProgram.subAgentCommissionRate}%</strong>
          </span>
          <span>
            Acct Create:{" "}
            <strong className="text-slate-900">
              {effectiveProgram.accountCreateBonusEnabled
                ? formatTaka(effectiveProgram.accountCreateBonusAmount, currencySymbol)
                : "Off"}
            </strong>
          </span>
          <span>
            Refer:{" "}
            <strong className="text-slate-900">
              {effectiveProgram.referralBonusEnabled
                ? `${formatTaka(effectiveProgram.referralFixedBonus, currencySymbol)} + ${effectiveProgram.referralDepositPercent}%`
                : "Off"}
            </strong>
          </span>
          <span>
            Lifetime:{" "}
            <strong className={effectiveProgram.lifetimeIncomeEnabled ? "text-emerald-700" : "text-rose-700"}>
              {effectiveProgram.lifetimeIncomeEnabled
                ? `Yes (${effectiveProgram.lifetimeIncomePercent}%)`
                : "No"}
            </strong>
          </span>
        </div>
      </section>

      {sectionView === "controls" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-5 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Agent Program Commission, Bonus &amp; Lifetime Income Controls
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                All settings configured here appear immediately in the User Panel and Agent Network pages.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={progForm.applicationsOpen}
                onChange={(e) =>
                  setProgForm((p) => ({ ...p, applicationsOpen: e.target.checked }))
                }
                className="w-4 h-4 accent-emerald-700"
              />
              <span>Accept New Agent Applications</span>
            </label>
          </div>

          <form onSubmit={handleSaveProgram} className="space-y-5">
            {/* 1. Transaction Commission Rates */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                1. Transaction Commission Rates (Deposits &amp; Withdrawals)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Master Agent Commission (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={50}
                    value={progForm.masterCommissionRate}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, masterCommissionRate: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sub-Agent Commission (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={50}
                    value={progForm.subAgentCommissionRate}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, subAgentCommissionRate: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Master Override on Sub-Agents (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={25}
                    value={progForm.masterOverrideRate}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, masterOverrideRate: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* 2. Account Creation Bonus */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  2. Account Creation Bonus (Per Player / Sub-Agent Created)
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={progForm.accountCreateBonusEnabled}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, accountCreateBonusEnabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Enable Account Creation Bonus</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bonus Per New Account Created ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={progForm.accountCreateBonusAmount}
                    onChange={(e) =>
                      setProgForm((p) => ({
                        ...p,
                        accountCreateBonusAmount: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Recommended Starting Float Capital ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={progForm.minCapitalRecommended}
                    onChange={(e) =>
                      setProgForm((p) => ({
                        ...p,
                        minCapitalRecommended: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* 3. Referral Income */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  3. Agent Referral Commission &amp; Bonus
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={progForm.referralBonusEnabled}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, referralBonusEnabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Enable Agent Referral Rewards</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fixed Bonus Per Referral ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={progForm.referralFixedBonus}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, referralFixedBonus: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Referral Deposit Share (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    value={progForm.referralDepositPercent}
                    onChange={(e) =>
                      setProgForm((p) => ({
                        ...p,
                        referralDepositPercent: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Referral Ticket Play Share (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    value={progForm.referralTicketPercent}
                    onChange={(e) =>
                      setProgForm((p) => ({
                        ...p,
                        referralTicketPercent: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* 4. Lifetime Income */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                  4. Lifetime Income Availability &amp; Revenue Share
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={progForm.lifetimeIncomeEnabled}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, lifetimeIncomeEnabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Lifetime Income Available (Yes)</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lifetime Recurring Share (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.1"
                    value={progForm.lifetimeIncomePercent}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, lifetimeIncomePercent: Number(e.target.value) }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lifetime Income Description (Shown to Users)
                  </label>
                  <input
                    type="text"
                    value={progForm.lifetimeIncomeNote}
                    onChange={(e) =>
                      setProgForm((p) => ({ ...p, lifetimeIncomeNote: e.target.value }))
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* 5. Headline & Rules */}
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Program Headline
                </label>
                <input
                  type="text"
                  value={progForm.programHeadline}
                  onChange={(e) =>
                    setProgForm((p) => ({ ...p, programHeadline: e.target.value }))
                  }
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Program Terms &amp; Notes
                </label>
                <textarea
                  rows={2}
                  value={progForm.programRules}
                  onChange={(e) =>
                    setProgForm((p) => ({ ...p, programRules: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProgram}
                className="min-h-[44px] px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {savingProgram ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{savingProgram ? "Saving Controls..." : "Save Program Controls"}</span>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
      {/* KPI Overview */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Applications</p>
          <p className="mt-1 text-2xl font-black font-mono text-slate-900 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-semibold text-amber-800">Pending Review</p>
          <p className="mt-1 text-2xl font-black font-mono text-amber-800 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-xs font-semibold text-emerald-800">Approved Agents</p>
          <p className="mt-1 text-2xl font-black font-mono text-emerald-800 tabular-nums">
            {counts.approved}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
          <p className="text-xs font-semibold text-rose-800">Rejected</p>
          <p className="mt-1 text-2xl font-black font-mono text-rose-800 tabular-nums">
            {counts.rejected}
          </p>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "pending", "approved", "rejected"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                statusFilter === st
                  ? "bg-slate-900 text-amber-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st} {st === "pending" && counts.pending > 0 ? `(${counts.pending})` : ""}
            </button>
          ))}

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as "all" | "agent" | "sub_agent")}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700"
          >
            <option value="all">All Tiers</option>
            <option value="agent">Master Agent</option>
            <option value="sub_agent">Sub-Agent</option>
          </select>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, @user, IP, city, district, fingerprint..."
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs focus:bg-white focus:border-amber-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              setRefreshing(true);
              try {
                await onReload();
              } finally {
                setRefreshing(false);
              }
            }}
            className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {/* Applications List */}
      {filtered.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No Agent Applications Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            When players apply through the User Panel&apos;s Official Agent Program section, their full
            application details, IP intelligence, geolocation, GPS coordinates, and device telemetry appear here.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filtered.map((app) => {
            const hasGps = app.gpsLat !== null && app.gpsLon !== null;
            const hasGeoCoords = app.geoLat !== null && app.geoLon !== null;
            const mapLat = hasGps ? app.gpsLat : app.geoLat;
            const mapLon = hasGps ? app.gpsLon : app.geoLon;
            const ipChanged =
              Boolean(app.registeredIp) &&
              app.registeredIp !== app.ipAddress &&
              app.registeredIp !== "unknown";

            return (
              <article
                key={app.id}
                className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
              >
                {/* Header Bar */}
                <div className="p-4 sm:p-5 bg-slate-50/90 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <UserAvatar
                      src={app.userAvatarUrl}
                      name={app.fullName || app.username}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900 truncate">
                          {app.fullName}
                        </h3>
                        <span className="font-mono text-xs font-bold text-emerald-700">
                          @{app.desiredUsername}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          (Account: @{app.username})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">
                          {app.desiredTier === "sub_agent" ? "Requested: Sub-Agent" : "Requested: Master Agent"}
                        </span>
                        <span>·</span>
                        <span>{app.businessName}</span>
                        <span>·</span>
                        <span className="font-mono text-slate-500">
                          Submitted {new Date(app.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status + Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wide border ${
                        app.status === "approved"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : app.status === "rejected"
                            ? "border-rose-300 bg-rose-50 text-rose-800"
                            : "border-amber-300 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {app.status}
                    </span>

                    {app.status !== "approved" && (
                      <button
                        type="button"
                        onClick={() => openApproveModal(app)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve &amp; Activate</span>
                      </button>
                    )}

                    {app.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTarget(app);
                          setRejectReason("");
                        }}
                        className="min-h-[38px] px-3.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(app)}
                      aria-label="Delete application"
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-600 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 4-Column Comprehensive Intelligence Grid */}
                <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* PANEL 1: Applicant & Account Metrics */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      Applicant &amp; Account History
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <dt className="text-slate-400">User ID</dt>
                        <dd className="font-mono font-semibold text-slate-800 truncate">{app.userId}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Account Joined</dt>
                        <dd className="font-mono text-slate-800">
                          {new Date(app.userCreatedAt).toLocaleDateString()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Account Email</dt>
                        <dd className="font-semibold text-slate-800 truncate">{app.userEmail}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Account Phone</dt>
                        <dd className="font-mono text-slate-800">{app.userPhone || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Wallet Balance</dt>
                        <dd className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatTaka(app.userBalance, currencySymbol)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Total Deposited / Withdrawn</dt>
                        <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatTaka(app.userTotalDeposited, currencySymbol)} /{" "}
                          {formatTaka(app.userTotalWithdrawn, currencySymbol)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Wins / Referrals</dt>
                        <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                          {app.userWinsCount} wins · {app.userReferralCount} refs
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* PANEL 2: Application & Business Profile */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-sky-700" />
                      Application &amp; Business Details
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <dt className="text-slate-400 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> Mobile / WhatsApp
                        </dt>
                        <dd className="font-mono font-bold text-slate-900">
                          {app.phone} {app.whatsapp && app.whatsapp !== app.phone ? `/ WA: ${app.whatsapp}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400 flex items-center gap-1">
                          <Mail className="w-3 h-3" /> Contact Email
                        </dt>
                        <dd className="font-semibold text-slate-800 truncate">{app.contactEmail}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Division &amp; District</dt>
                        <dd className="font-bold text-slate-900">
                          {app.district}, {app.division}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Channels</dt>
                        <dd className="font-bold text-emerald-700">{app.channels.join(", ")}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-slate-400">Full Shop / Street Address</dt>
                        <dd className="font-semibold text-slate-900">{app.address}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Est. Daily Volume</dt>
                        <dd className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatTaka(app.estimatedDailyVolume, currencySymbol)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Initial Float Capital</dt>
                        <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                          {formatTaka(app.initialCapital, currencySymbol)}
                        </dd>
                      </div>
                    </dl>
                    {app.experienceNote && (
                      <div className="pt-1.5 border-t border-slate-200">
                        <p className="text-[11px] text-slate-400 font-semibold">Applicant Note:</p>
                        <p className="text-xs text-slate-800 mt-0.5 leading-relaxed">
                          {app.experienceNote}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* PANEL 3: IP, Network & Geolocation Intelligence */}
                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-amber-700" />
                        IP Address &amp; Location Intelligence
                      </h4>
                      {mapLat !== null && mapLon !== null && (
                        <a
                          href={`https://www.google.com/maps?q=${mapLat},${mapLon}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>View on Map</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <dt className="text-slate-500 flex items-center gap-1">
                          <Network className="w-3 h-3" /> Submitted IP
                        </dt>
                        <dd className="font-mono font-extrabold text-slate-900 flex items-center gap-1">
                          <span className="truncate">{app.ipAddress}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy("IP Address", app.ipAddress)}
                            className="text-slate-400 hover:text-slate-800 cursor-pointer"
                            title="Copy IP"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">X-Forwarded-For</dt>
                        <dd className="font-mono text-slate-700 truncate">{app.forwardedFor || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Registered IP</dt>
                        <dd className="font-mono text-slate-800">{app.registeredIp || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Last Login IP</dt>
                        <dd className="font-mono text-slate-800">{app.lastLoginIp || "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">IP Country / Region</dt>
                        <dd className="font-semibold text-slate-900">
                          {[app.geoCity, app.geoRegion, app.geoCountry].filter(Boolean).join(", ") || "Unknown"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">ISP / Carrier</dt>
                        <dd className="font-semibold text-slate-800 truncate">{app.geoIsp || "Unknown"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">IP Coordinates</dt>
                        <dd className="font-mono text-slate-800">
                          {hasGeoCoords ? `${app.geoLat}, ${app.geoLon}` : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Browser GPS Coordinates</dt>
                        <dd className="font-mono font-bold text-emerald-700">
                          {hasGps
                            ? `${app.gpsLat}, ${app.gpsLon} (±${app.gpsAccuracy ?? 0}m)`
                            : "Not shared"}
                        </dd>
                      </div>
                    </dl>

                    {ipChanged && (
                      <div className="rounded-lg border border-amber-300 bg-amber-100/70 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>
                          Notice: Application IP ({app.ipAddress}) differs from Registration IP (
                          {app.registeredIp}).
                        </span>
                      </div>
                    )}
                  </div>

                  {/* PANEL 4: Device, Browser & Fingerprint Telemetry */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <MonitorSmartphone className="w-4 h-4 text-purple-700" />
                      Device, Browser &amp; Fingerprint Telemetry
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <dt className="text-slate-400 flex items-center gap-1">
                          {app.deviceType === "Mobile" ? (
                            <Smartphone className="w-3 h-3" />
                          ) : (
                            <Laptop className="w-3 h-3" />
                          )}{" "}
                          Device &amp; OS
                        </dt>
                        <dd className="font-bold text-slate-900">
                          {app.deviceType} · {app.os}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Browser</dt>
                        <dd className="font-bold text-slate-900">{app.browser}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Screen Resolution</dt>
                        <dd className="font-mono text-slate-800">{app.screenResolution}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Language / Client TZ</dt>
                        <dd className="font-mono text-slate-800 truncate">
                          {app.language} · {app.clientTimezone}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400 flex items-center gap-1">
                          <Fingerprint className="w-3 h-3" /> Hardware Fingerprint
                        </dt>
                        <dd className="font-mono font-semibold text-slate-900 truncate">
                          {app.deviceFingerprint || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Persistent Device Token</dt>
                        <dd className="font-mono text-slate-700 truncate">
                          {app.deviceToken || "—"}
                        </dd>
                      </div>
                    </dl>
                    <div className="pt-1 border-t border-slate-200">
                      <p className="text-[11px] text-slate-400">Raw User-Agent:</p>
                      <p className="font-mono text-[11px] text-slate-700 break-all mt-0.5">
                        {app.userAgent}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Review Footer if already reviewed */}
                {(app.reviewedBy || app.adminNote) && (
                  <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        <strong>Admin Note:</strong> {app.adminNote || "Reviewed"}
                      </span>
                      {app.approvedAgentId && (
                        <span className="font-mono text-emerald-700 font-bold">
                          · Agent ID: {app.approvedAgentId} ({app.approvedCommissionRate}%)
                        </span>
                      )}
                    </div>
                    {app.reviewedBy && (
                      <span className="font-mono text-slate-500">
                        By @{app.reviewedBy} ·{" "}
                        {app.reviewedAt ? new Date(app.reviewedAt).toLocaleString() : ""}
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* APPROVE MODAL */}
      {approveTarget && (
        <div
          onClick={() => setApproveTarget(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Approve Agent Application
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Activate @{approveTarget.desiredUsername} ({approveTarget.fullName}) as an Official Agent.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApproveSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Assigned Agent Tier
                </label>
                <select
                  value={approveTier}
                  onChange={(e) => {
                    const nextTier = e.target.value === "sub_agent" ? "sub_agent" : "agent";
                    setApproveTier(nextTier);
                    setApproveRate(nextTier === "sub_agent" ? "2.5" : "4.5");
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
                >
                  <option value="agent">Master Agent (District Desk)</option>
                  <option value="sub_agent">Sub-Agent (Local Desk)</option>
                </select>
              </div>

              {approveTier === "sub_agent" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Parent Master Agent (Optional)
                  </label>
                  <select
                    value={approveParentId}
                    onChange={(e) => setApproveParentId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    <option value="">Independent Sub-Agent (No Parent)</option>
                    {masterAgents.map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.fullName} (@{ag.username}) · {ag.district}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Commission Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={50}
                  required
                  value={approveRate}
                  onChange={(e) => setApproveRate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Admin Approval Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={approveNote}
                  onChange={(e) => setApproveNote(e.target.value)}
                  placeholder="Welcome to the official district agent network."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingApprove}
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {submittingApprove ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Confirm Approval</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectTarget && (
        <div
          onClick={() => setRejectTarget(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Reject Agent Application
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Decline application from @{rejectTarget.username} ({rejectTarget.fullName}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rejection Reason (Shown to Applicant)
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g., Insufficient float capital or unverified district shop address."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReject}
                  className="min-h-[40px] px-5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {submittingReject ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>Confirm Reject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
