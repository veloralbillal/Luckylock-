import {
  ArrowUpRight,
  Download,
  Gift,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../lib/api";
import type {
  AdminReferralsResponse,
  ReferralCommissionTrigger,
  ReferralProgramConfig,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";
import { UserAvatar } from "../UserAvatar";

interface AdminReferralsWorkspaceProps {
  currencySymbol: string;
  onConfigUpdated?: () => void;
  onOpenUserDetails?: (userId: string) => void;
}

type AdminReferralSubTab = "rules" | "leaderboard" | "ledger";

function triggerLabel(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "Signup Bonus";
  if (trigger === "deposit") return "Deposit Commission";
  return "Ticket Purchase";
}

function triggerClass(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "text-amber-700";
  if (trigger === "deposit") return "text-emerald-700";
  return "text-sky-700";
}

function triggerBadgeClass(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "bg-amber-50 text-amber-800 border-amber-200";
  if (trigger === "deposit") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  return "bg-sky-50 text-sky-800 border-sky-200";
}

export function AdminReferralsWorkspace({
  currencySymbol,
  onConfigUpdated,
  onOpenUserDetails,
}: AdminReferralsWorkspaceProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminReferralsResponse | null>(null);
  const [draft, setDraft] = useState<ReferralProgramConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [subTab, setSubTab] = useState<AdminReferralSubTab>("rules");
  const [search, setSearch] = useState("");
  const [referrerSearch, setReferrerSearch] = useState("");
  const [triggerFilter, setTriggerFilter] = useState<"all" | ReferralCommissionTrigger>("all");

  const loadAdminReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminReferralsResponse>("/api/admin/referrals");
      setData(res);
      setDraft(res.config);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to load referral analytics.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAdminReferrals();
  }, [loadAdminReferrals]);

  const sym = data?.currencySymbol || currencySymbol || "৳";

  const filteredTopReferrers = useMemo(() => {
    const list = data?.topReferrers || [];
    const q = referrerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (entry) =>
        entry.fullName.toLowerCase().includes(q) ||
        entry.username.toLowerCase().includes(q) ||
        entry.referralCode.toLowerCase().includes(q)
    );
  }, [data?.topReferrers, referrerSearch]);

  const filteredCommissions = useMemo(() => {
    const list = data?.commissions || [];
    const q = search.trim().toLowerCase();
    return list.filter((rec) => {
      if (triggerFilter !== "all" && rec.trigger !== triggerFilter) return false;
      if (!q) return true;
      return (
        rec.referrerUsername.toLowerCase().includes(q) ||
        rec.referredUsername.toLowerCase().includes(q) ||
        rec.note.toLowerCase().includes(q) ||
        rec.id.toLowerCase().includes(q)
      );
    });
  }, [data?.commissions, search, triggerFilter]);

  const handleSaveRules = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ config: ReferralProgramConfig; message?: string }>(
        "/api/admin/referrals/config",
        {
          method: "PUT",
          body: draft,
        }
      );
      setDraft(res.config);
      setData((prev) => (prev ? { ...prev, config: res.config } : prev));
      showToast(res.message || "Referral commission rules saved.", "success");
      onConfigUpdated?.();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not save referral rules.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const rows = data?.commissions || [];
    if (rows.length === 0) {
      showToast("No commission records to export yet.", "info");
      return;
    }
    const headers = [
      "ID",
      "Date",
      "Trigger",
      "Referrer",
      "InvitedPlayer",
      "BaseAmount",
      "RatePercent",
      "CommissionAmount",
      "Note",
    ];
    const escapeCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [
      headers.join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.createdAt,
          r.trigger,
          r.referrerUsername,
          r.referredUsername,
          r.baseAmount,
          r.ratePercent,
          r.commissionAmount,
          r.note,
        ]
          .map(escapeCell)
          .join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `referral-commissions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Referral commission ledger exported as CSV.", "success");
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center text-sm text-slate-500">
        Loading Referral &amp; Commission Control Center...
      </div>
    );
  }

  if (!data || !draft) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-sm text-slate-600">Could not load Referral Control Center.</p>
        <button
          type="button"
          onClick={() => void loadAdminReferrals()}
          className="min-h-[44px] px-5 rounded-xl bg-[#0B1221] text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { summary, topReferrers } = data;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Executive Dark Navy Header */}
      <section className="rounded-2xl bg-[#0B1221] text-white border border-slate-800 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-wider text-amber-400">
                Growth &amp; Affiliate Engine
              </span>
              <span>·</span>
              <span className={draft.enabled ? "text-emerald-400 font-medium" : "text-rose-400 font-medium"}>
                {draft.enabled ? "Program Active" : "Program Paused"}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">
                {draft.blockSameIpSelfReferral ? "Anti-Self-Referral Shield On" : "Self-Referral Shield Off"}
              </span>
              <span className="hidden sm:inline">·</span>
              <span
                className={`hidden sm:inline font-medium ${
                  draft.requireDepositForCommission ? "text-amber-300" : "text-sky-300"
                }`}
              >
                {draft.requireDepositForCommission
                  ? "Deposit Required for Commission"
                  : "Instant Signup Commission"}
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              Referral &amp; Commission Control Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Configure signup bonuses, deposit &amp; ticket commission rates, and tap any referrer
              or player to view their full referral history page.
            </p>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminReferrals()}
              className="min-h-[42px] px-3 sm:px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[42px] px-3 sm:px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveRules()}
              className="min-h-[42px] px-3 sm:px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>{saving ? "Saving..." : "Save"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Responsive 2x2 Mobile / 4-Column Desktop KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 sm:p-5 bg-white rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span className="truncate">Total Commission Paid</span>
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {formatTaka(summary.totalCommissionPaid, sym)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            {summary.totalEventsCount} payout events
          </div>
        </div>

        <div className="p-3.5 sm:p-5 bg-white rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span className="truncate">Referred Players</span>
            <Users className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {summary.totalReferredUsers}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            {summary.activeReferrersCount} active referrers
          </div>
        </div>

        <div className="p-3.5 sm:p-5 bg-white rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span className="truncate">Deposit Commissions</span>
            <Gift className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {formatTaka(summary.depositCommissionsPaid, sym)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            Rate: {draft.depositCommissionPercent}% · Min {formatTaka(draft.minDepositForCommission, sym)}
          </div>
        </div>

        <div className="p-3.5 sm:p-5 bg-white rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span className="truncate">Signup &amp; Ticket Paid</span>
            <Trophy className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {formatTaka(summary.signupCommissionsPaid + summary.ticketCommissionsPaid, sym)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            Signup {formatTaka(summary.signupCommissionsPaid, sym)} · Ticket{" "}
            {formatTaka(summary.ticketCommissionsPaid, sym)}
          </div>
        </div>
      </section>

      {/* Main Segmented Tab Workspace */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSubTab("rules")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === "rules"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Rules &amp; Policy
            </button>
            <button
              type="button"
              onClick={() => setSubTab("leaderboard")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === "leaderboard"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Top Referrers ({topReferrers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("ledger")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === "ledger"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Payout Ledger ({data.commissions.length})
            </button>
          </div>

          <span className="text-[11px] sm:text-xs text-slate-500 font-mono">
            Updated: {new Date(draft.updatedAt).toLocaleString()}
          </span>
        </div>

        {subTab === "rules" && (
          <form onSubmit={handleSaveRules} className="p-4 sm:p-6 space-y-5 sm:space-y-6">
            {/* Master Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
              <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-slate-200 hover:border-slate-300 cursor-pointer">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Enable Referral Program
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Allows users to share referral links and earn signup, deposit, and ticket
                    purchase commissions.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                  className="mt-1 h-5 w-5 accent-[#0B1221] cursor-pointer shrink-0"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${
                  draft.requireDepositForCommission
                    ? "border-amber-300 bg-amber-50/60"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Wallet className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Require Deposit Before Commission</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    If enabled, referrers receive <strong>no</strong> referral bonus or ticket
                    commission until the referred user makes an approved qualifying deposit.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.requireDepositForCommission}
                  onChange={(e) =>
                    setDraft({ ...draft, requireDepositForCommission: e.target.checked })
                  }
                  className="mt-1 h-5 w-5 accent-[#0B1221] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-4 rounded-xl border border-slate-200 hover:border-slate-300 cursor-pointer">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Block Same-IP / Same-Device Self-Referral</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Prevents players from registering fake accounts from the same IP or device
                    fingerprint to farm referral bonuses.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.blockSameIpSelfReferral}
                  onChange={(e) =>
                    setDraft({ ...draft, blockSameIpSelfReferral: e.target.checked })
                  }
                  className="mt-1 h-5 w-5 accent-[#0B1221] cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Numeric Commission Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Signup Bonus for Referrer ({sym})
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={draft.signupBonusForReferrer}
                  onChange={(e) =>
                    setDraft({ ...draft, signupBonusForReferrer: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  {draft.requireDepositForCommission
                    ? "Unlocked and credited only after the invited user completes a qualifying deposit."
                    : "Credited to the referrer immediately when an invited friend signs up."}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Extra Signup Bonus for Invited Friend ({sym})
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={draft.signupBonusForInvitee}
                  onChange={(e) =>
                    setDraft({ ...draft, signupBonusForInvitee: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  Added on top of the standard welcome bonus for invited players.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Deposit Commission Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={draft.depositCommissionPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, depositCommissionPercent: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  Paid automatically when an invited user&apos;s deposit is approved.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Ticket Purchase Commission Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={draft.ticketCommissionPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, ticketCommissionPercent: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  {draft.requireDepositForCommission
                    ? "Paid when an invited player buys lottery tickets after making a qualifying deposit."
                    : "Paid automatically whenever an invited player buys lottery tickets."}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Minimum Qualifying Deposit ({sym})
                </label>
                <input
                  type="number"
                  min={0}
                  step="10"
                  value={draft.minDepositForCommission}
                  onChange={(e) =>
                    setDraft({ ...draft, minDepositForCommission: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  Deposits below this threshold will not trigger deposit commission.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Max Commission Cap Per Event ({sym})
                </label>
                <input
                  type="number"
                  min={0}
                  step="50"
                  value={draft.maxCommissionPerEvent}
                  onChange={(e) =>
                    setDraft({ ...draft, maxCommissionPerEvent: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500">
                  Protects treasury from oversized single-transaction payouts (0 = uncapped).
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Changes apply immediately to all new signups, approved deposits, and ticket
                purchases.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#0B1221] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4 text-amber-400" />
                {saving ? "Saving Rules..." : "Save Referral Rules"}
              </button>
            </div>
          </form>
        )}

        {subTab === "leaderboard" && (
          <div>
            <div className="px-3.5 sm:px-5 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={referrerSearch}
                  onChange={(e) => setReferrerSearch(e.target.value)}
                  placeholder="Search referrer by name, @username, or code..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <span className="text-xs text-slate-500">
                Tap any user to open their full referral history page
              </span>
            </div>

            {filteredTopReferrers.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Trophy className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-800">
                  {topReferrers.length === 0
                    ? "No active referrers yet"
                    : "No matching referrers found"}
                </div>
                <p className="text-xs text-slate-500">
                  {topReferrers.length === 0
                    ? "Once players invite friends via their referral code or `?ref=CODE` URL, top performers will rank here."
                    : "Try clearing or adjusting your search query."}
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredTopReferrers.map((entry, idx) => (
                    <button
                      key={entry.userId}
                      type="button"
                      onClick={() => onOpenUserDetails?.(entry.userId)}
                      className="w-full text-left p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors space-y-3 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                            #{idx + 1}
                          </span>
                          <UserAvatar
                            src={entry.avatarUrl}
                            name={entry.fullName || entry.username}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 truncate">
                              {entry.fullName}
                            </div>
                            <div className="text-xs text-slate-500 font-mono truncate">
                              @{entry.username} · {entry.referralCode}
                            </div>
                          </div>
                        </div>

                        <span className="text-xs font-semibold text-indigo-700 inline-flex items-center gap-0.5 shrink-0">
                          History <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-xs">
                        <div>
                          <div className="text-[11px] text-slate-500">Invited</div>
                          <div className="font-mono font-bold text-slate-900 tabular-nums">
                            {entry.referralCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Dep / Tkt</div>
                          <div className="font-mono font-semibold text-slate-700 tabular-nums">
                            {entry.depositCommissionsCount} / {entry.ticketCommissionsCount}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-slate-500">Total Earned</div>
                          <div className="font-mono font-bold text-emerald-700 tabular-nums">
                            {formatTaka(entry.referralEarnings, sym)}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3 w-14">Rank</th>
                        <th className="px-4 py-3">Referrer</th>
                        <th className="px-4 py-3">Referral Code</th>
                        <th className="px-4 py-3 text-right">Invited Users</th>
                        <th className="px-4 py-3 text-right">Deposit Events</th>
                        <th className="px-4 py-3 text-right">Ticket Events</th>
                        <th className="px-4 py-3 text-right">Total Earned</th>
                        <th className="px-4 py-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTopReferrers.map((entry, idx) => (
                        <tr
                          key={entry.userId}
                          onClick={() => onOpenUserDetails?.(entry.userId)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 font-mono font-bold text-slate-700">
                            #{idx + 1}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                src={entry.avatarUrl}
                                name={entry.fullName || entry.username}
                                size="sm"
                              />
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {entry.fullName}
                                </div>
                                <div className="text-xs text-slate-500 font-mono">
                                  @{entry.username}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800">
                            {entry.referralCode}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 tabular-nums">
                            {entry.referralCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                            {entry.depositCommissionsCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                            {entry.ticketCommissionsCount}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                            {formatTaka(entry.referralEarnings, sym)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                              Full History <ArrowUpRight className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {subTab === "ledger" && (
          <div>
            <div className="px-3.5 sm:px-5 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search referrer, invited player, or note..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="inline-flex rounded-xl bg-slate-200/70 p-1 self-start sm:self-auto overflow-x-auto max-w-full">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "signup", label: "Signup" },
                    { id: "deposit", label: "Deposit" },
                    { id: "ticket_purchase", label: "Ticket" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTriggerFilter(item.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      triggerFilter === item.id
                        ? "bg-white text-slate-950 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCommissions.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No matching commission payout records found.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredCommissions.map((rec) => (
                    <div key={rec.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${triggerBadgeClass(
                            rec.trigger
                          )}`}
                        >
                          {triggerLabel(rec.trigger)}
                          {rec.ratePercent > 0 ? ` · ${rec.ratePercent}%` : ""}
                        </span>
                        <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                          +{formatTaka(rec.commissionAmount, sym)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">{rec.note}</p>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenUserDetails?.(rec.referrerUserId)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono font-semibold text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Referrer: @{rec.referrerUsername}</span>
                          <ArrowUpRight className="w-3 h-3 text-indigo-700" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenUserDetails?.(rec.referredUserId)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Invited: @{rec.referredUsername}</span>
                          <ArrowUpRight className="w-3 h-3 text-indigo-700" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>
                          {rec.baseAmount > 0 ? `Base: ${formatTaka(rec.baseAmount, sym)}` : "Signup Event"}
                        </span>
                        <span>{new Date(rec.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Trigger</th>
                        <th className="px-4 py-3">Referrer</th>
                        <th className="px-4 py-3">Invited Player</th>
                        <th className="px-4 py-3 text-right">Base Amount</th>
                        <th className="px-4 py-3 text-right">Commission Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCommissions.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                            {new Date(rec.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`text-xs font-bold ${triggerClass(rec.trigger)}`}>
                              {triggerLabel(rec.trigger)}
                            </span>
                            {rec.ratePercent > 0 && (
                              <span className="text-xs text-slate-400 font-mono">
                                {" "}
                                · {rec.ratePercent}%
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => onOpenUserDetails?.(rec.referrerUserId)}
                              className="font-mono text-xs font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              @{rec.referrerUsername}
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => onOpenUserDetails?.(rec.referredUserId)}
                              className="font-mono text-xs font-medium text-slate-700 hover:text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              @{rec.referredUsername}
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {rec.baseAmount > 0 ? formatTaka(rec.baseAmount, sym) : "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                            +{formatTaka(rec.commissionAmount, sym)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
