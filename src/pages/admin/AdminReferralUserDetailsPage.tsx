import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Gift,
  RefreshCw,
  Search,
  Shield,
  Ticket,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import { UserAvatar } from "../../components/UserAvatar";
import { apiRequest } from "../../lib/api";
import type {
  AdminReferralUserDetailsResponse,
  ReferralCommissionRecord,
  ReferralCommissionTrigger,
} from "../../types/lottery";

interface AdminReferralUserDetailsPageProps {
  userId: string;
  currencySymbol?: string;
  onBack: () => void;
  onSelectUser: (nextUserId: string) => void;
}

type DetailTab = "friends" | "earned" | "generated" | "audit";

function triggerLabel(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "Signup Bonus";
  if (trigger === "deposit") return "Deposit Commission";
  return "Ticket Purchase";
}

function triggerToneClass(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "bg-amber-50 text-amber-800 border-amber-200";
  if (trigger === "deposit") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  return "bg-sky-50 text-sky-800 border-sky-200";
}

export function AdminReferralUserDetailsPage({
  userId,
  currencySymbol = "৳",
  onBack,
  onSelectUser,
}: AdminReferralUserDetailsPageProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminReferralUserDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DetailTab>("friends");
  const [search, setSearch] = useState("");
  const [triggerFilter, setTriggerFilter] = useState<"all" | ReferralCommissionTrigger>("all");
  const [copiedCode, setCopiedCode] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminReferralUserDetailsResponse>(
        `/api/admin/referrals/user/${encodeURIComponent(userId)}`
      );
      setData(res);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to load user referral history.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast, userId]);

  useEffect(() => {
    setSearch("");
    setTriggerFilter("all");
    void loadDetails();
  }, [loadDetails]);

  const sym = data?.currencySymbol || currencySymbol || "৳";

  const filteredFriends = useMemo(() => {
    const list = data?.invitedFriends || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (f) =>
        f.fullName.toLowerCase().includes(q) ||
        f.username.toLowerCase().includes(q) ||
        f.status.toLowerCase().includes(q)
    );
  }, [data?.invitedFriends, search]);

  const filterCommissions = useCallback(
    (items: ReferralCommissionRecord[]) => {
      const q = search.trim().toLowerCase();
      return items.filter((rec) => {
        if (triggerFilter !== "all" && rec.trigger !== triggerFilter) return false;
        if (!q) return true;
        return (
          rec.referrerUsername.toLowerCase().includes(q) ||
          rec.referredUsername.toLowerCase().includes(q) ||
          rec.note.toLowerCase().includes(q) ||
          rec.id.toLowerCase().includes(q) ||
          (rec.referenceId || "").toLowerCase().includes(q)
        );
      });
    },
    [search, triggerFilter]
  );

  const filteredEarned = useMemo(
    () => filterCommissions(data?.commissionsEarned || []),
    [data?.commissionsEarned, filterCommissions]
  );

  const filteredGenerated = useMemo(
    () => filterCommissions(data?.commissionsGenerated || []),
    [data?.commissionsGenerated, filterCommissions]
  );

  const filteredAudit = useMemo(() => {
    const list = data?.walletAudit || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.referenceId || "").toLowerCase().includes(q)
    );
  }, [data?.walletAudit, search]);

  const handleCopyCode = async () => {
    const code = data?.user.referralCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast("Referral code copied.", "success");
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      showToast("Could not copy referral code.", "error");
    }
  };

  const handleExportUserCsv = () => {
    if (!data) return;
    const rows = data.commissionsEarned;
    if (rows.length === 0) {
      showToast("No earned commission history to export for this user.", "info");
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
      "ReferenceID",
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
          r.referenceId || "",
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
    a.download = `referral-history-${data.user.username}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("User referral history exported as CSV.", "success");
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 pb-12">
      {/* Sticky Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back</span>
            </button>

            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider leading-none hidden sm:block">
                Admin Referrals / Full User History
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {data ? `@${data.user.username} — Referral History` : "User Referral Details"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDetails()}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportUserCsv}
              disabled={!data || data.commissionsEarned.length === 0}
              className="min-h-[40px] px-3 rounded-xl bg-[#0B1221] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-5">
        {loading && !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading full referral history and audit trail...
          </div>
        ) : !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">Could not load this user&apos;s referral history.</p>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[42px] px-5 rounded-xl bg-[#0B1221] text-white text-xs font-semibold cursor-pointer"
            >
              Return to Referrals
            </button>
          </div>
        ) : (
          <>
            {/* User Profile Card */}
            <section className="rounded-2xl bg-[#0B1221] text-white border border-slate-800 p-4 sm:p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <UserAvatar
                    src={data.user.avatarUrl}
                    name={data.user.fullName || data.user.username}
                    size="lg"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                        {data.user.fullName}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          data.user.status === "active"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                            : "bg-rose-500/20 text-rose-300 border border-rose-400/30"
                        }`}
                      >
                        {data.user.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300 font-mono">
                      <span>@{data.user.username}</span>
                      <span className="text-slate-600">·</span>
                      <span className="truncate">{data.user.email}</span>
                      {data.user.phone && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>{data.user.phone}</span>
                        </>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      Joined {new Date(data.user.joinedAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-amber-300 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Code: {data.user.referralCode || "—"}</span>
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-300" />
                    )}
                  </button>

                  {data.user.referredByUserId && data.user.referredByUsername && (
                    <button
                      type="button"
                      onClick={() => onSelectUser(data.user.referredByUserId!)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Invited by @{data.user.referredByUsername}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Account Financial & Security Snapshot Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-white/10 text-xs">
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
                  <div className="text-slate-400">Wallet Balance</div>
                  <div className="mt-0.5 text-sm sm:text-base font-bold text-amber-300 font-mono tabular-nums">
                    {formatTaka(data.user.balance, sym)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
                  <div className="text-slate-400">Total Deposited</div>
                  <div className="mt-0.5 text-sm sm:text-base font-bold text-white font-mono tabular-nums">
                    {formatTaka(data.user.totalDeposited, sym)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
                  <div className="text-slate-400">Tickets Bought</div>
                  <div className="mt-0.5 text-sm sm:text-base font-bold text-white font-mono tabular-nums">
                    {data.user.ticketsBought}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
                  <div className="flex items-center gap-1 text-slate-400">
                    <Shield className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span>Signup / Last IP</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-200 truncate">
                    {data.user.registeredIp || "—"} / {data.user.lastLoginIp || "—"}
                  </div>
                </div>
              </div>
            </section>

            {/* 4-Card Referral KPI Grid */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Invited Friends</span>
                  <Users className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
                  {data.stats.totalInvited}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {data.stats.activeInvited} active players
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Total Referral Earned</span>
                  <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
                </div>
                <div className="mt-2 text-xl sm:text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                  {formatTaka(data.stats.totalEarned, sym)}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {data.stats.totalEventsCount} payout events
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Deposit Bonus Earned</span>
                  <Gift className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
                  {formatTaka(data.stats.depositEarned, sym)}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {data.stats.depositEventsCount} deposit events
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Signup &amp; Ticket Bonus</span>
                  <Ticket className="w-4 h-4 text-sky-600 shrink-0" />
                </div>
                <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-950 font-mono tabular-nums">
                  {formatTaka(data.stats.signupEarned + data.stats.ticketEarned, sym)}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
                  Signup {formatTaka(data.stats.signupEarned, sym)} · Ticket{" "}
                  {formatTaka(data.stats.ticketEarned, sym)}
                </div>
              </div>
            </section>

            {/* Full History Workspace */}
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              {/* Scrollable Mobile Tabs */}
              <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 flex flex-col gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setTab("friends")}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === "friends"
                        ? "bg-[#0B1221] text-white"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Invited Friends ({data.invitedFriends.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("earned")}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === "earned"
                        ? "bg-[#0B1221] text-white"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Commissions Earned ({data.commissionsEarned.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("generated")}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === "generated"
                        ? "bg-[#0B1221] text-white"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Generated for Referrer ({data.commissionsGenerated.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("audit")}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === "audit"
                        ? "bg-[#0B1221] text-white"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Wallet Audit ({data.walletAudit.length})
                  </button>
                </div>

                {/* Search + Filter Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        tab === "friends"
                          ? "Search invited friend by name or @username..."
                          : "Search by @username, reference ID, or note..."
                      }
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  {(tab === "earned" || tab === "generated") && (
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 self-start sm:self-auto overflow-x-auto max-w-full">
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
                  )}
                </div>
              </div>

              {/* TAB 1: Invited Friends */}
              {tab === "friends" && (
                <div>
                  {filteredFriends.length === 0 ? (
                    <div className="p-10 text-center space-y-1.5">
                      <Users className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-sm font-semibold text-slate-800">
                        No invited friends found
                      </div>
                      <p className="text-xs text-slate-500">
                        {data.invitedFriends.length === 0
                          ? "This user has not invited any players yet."
                          : "Try clearing your search query."}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {filteredFriends.map((friend) => (
                          <button
                            key={friend.id}
                            type="button"
                            onClick={() => onSelectUser(friend.id)}
                            className="w-full text-left p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors space-y-3 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  src={friend.avatarUrl}
                                  name={friend.fullName || friend.username}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm text-slate-900 truncate">
                                    {friend.fullName}
                                  </div>
                                  <div className="text-xs font-mono text-slate-500">
                                    @{friend.username} ·{" "}
                                    <span
                                      className={
                                        friend.status === "active"
                                          ? "text-emerald-700 font-semibold"
                                          : "text-rose-600 font-semibold"
                                      }
                                    >
                                      {friend.status}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <span className="text-xs font-semibold text-indigo-700 inline-flex items-center gap-1 shrink-0">
                                Inspect <ArrowUpRight className="w-3.5 h-3.5" />
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-xs">
                              <div>
                                <div className="text-[11px] text-slate-500">Deposited</div>
                                <div className="font-mono font-bold text-slate-900 tabular-nums">
                                  {formatTaka(friend.totalDeposited, sym)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-500">Tickets</div>
                                <div className="font-mono font-bold text-slate-900 tabular-nums">
                                  {friend.ticketsBought}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="text-[11px] text-slate-500">Generated</div>
                                <div className="font-mono font-bold text-emerald-700 tabular-nums">
                                  +{formatTaka(friend.commissionGenerated, sym)}
                                </div>
                              </div>
                            </div>

                            <div className="text-[11px] font-mono text-slate-400">
                              Joined {new Date(friend.joinedAt).toLocaleString()}
                            </div>
                          </button>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Player</th>
                              <th className="px-4 py-3">Joined</th>
                              <th className="px-4 py-3 text-right">Deposited</th>
                              <th className="px-4 py-3 text-right">Tickets</th>
                              <th className="px-4 py-3 text-right">Commission Generated</th>
                              <th className="px-4 py-3 text-right">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredFriends.map((friend) => (
                              <tr
                                key={friend.id}
                                onClick={() => onSelectUser(friend.id)}
                                className="hover:bg-slate-50 cursor-pointer transition-colors"
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2.5">
                                    <UserAvatar
                                      src={friend.avatarUrl}
                                      name={friend.fullName || friend.username}
                                      size="sm"
                                    />
                                    <div>
                                      <div className="font-semibold text-slate-900">
                                        {friend.fullName}
                                      </div>
                                      <div className="text-xs font-mono text-slate-500">
                                        @{friend.username} ·{" "}
                                        <span
                                          className={
                                            friend.status === "active"
                                              ? "text-emerald-700 font-medium"
                                              : "text-rose-600 font-medium"
                                          }
                                        >
                                          {friend.status}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                                  {new Date(friend.joinedAt).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                                  {formatTaka(friend.totalDeposited, sym)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                                  {friend.ticketsBought}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-emerald-700">
                                  +{formatTaka(friend.commissionGenerated, sym)}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                                    View <ArrowUpRight className="w-3.5 h-3.5" />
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

              {/* TAB 2 & 3: Commissions Earned / Generated */}
              {(tab === "earned" || tab === "generated") && (
                <div>
                  {(() => {
                    const list = tab === "earned" ? filteredEarned : filteredGenerated;
                    if (list.length === 0) {
                      return (
                        <div className="p-10 text-center space-y-1.5">
                          <Gift className="w-8 h-8 text-slate-300 mx-auto" />
                          <div className="text-sm font-semibold text-slate-800">
                            No matching commission records
                          </div>
                          <p className="text-xs text-slate-500">
                            {tab === "earned"
                              ? "Commission payouts earned by this user appear here."
                              : "Commissions generated by this user for their referrer appear here."}
                          </p>
                        </div>
                      );
                    }

                    return (
                      <>
                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-slate-100">
                          {list.map((rec) => {
                            const counterpartId =
                              tab === "earned" ? rec.referredUserId : rec.referrerUserId;
                            const counterpartUsername =
                              tab === "earned" ? rec.referredUsername : rec.referrerUsername;
                            return (
                              <div key={rec.id} className="p-4 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${triggerToneClass(
                                        rec.trigger
                                      )}`}
                                    >
                                      {triggerLabel(rec.trigger)}
                                      {rec.ratePercent > 0 ? ` · ${rec.ratePercent}%` : ""}
                                    </span>
                                  </div>
                                  <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                                    +{formatTaka(rec.commissionAmount, sym)}
                                  </span>
                                </div>

                                <p className="text-xs text-slate-700 leading-relaxed">{rec.note}</p>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => onSelectUser(counterpartId)}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>
                                      {tab === "earned" ? "From:" : "To:"} @{counterpartUsername}
                                    </span>
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>

                                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                    {rec.baseAmount > 0
                                      ? `Base ${formatTaka(rec.baseAmount, sym)} · `
                                      : ""}
                                    {new Date(rec.createdAt).toLocaleString()}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                              <tr>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Trigger</th>
                                <th className="px-4 py-3">
                                  {tab === "earned" ? "Invited Player" : "Referrer"}
                                </th>
                                <th className="px-4 py-3">Details / Ref</th>
                                <th className="px-4 py-3 text-right">Base Amount</th>
                                <th className="px-4 py-3 text-right">Commission</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {list.map((rec) => {
                                const counterpartId =
                                  tab === "earned" ? rec.referredUserId : rec.referrerUserId;
                                const counterpartUsername =
                                  tab === "earned" ? rec.referredUsername : rec.referrerUsername;
                                return (
                                  <tr key={rec.id} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                                      {new Date(rec.createdAt).toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <span
                                        className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${triggerToneClass(
                                          rec.trigger
                                        )}`}
                                      >
                                        {triggerLabel(rec.trigger)}
                                        {rec.ratePercent > 0 ? ` · ${rec.ratePercent}%` : ""}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => onSelectUser(counterpartId)}
                                        className="font-mono text-xs font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        @{counterpartUsername}
                                        <ArrowUpRight className="w-3 h-3" />
                                      </button>
                                    </td>
                                    <td className="px-4 py-3 text-xs text-slate-600 max-w-md">
                                      <div>{rec.note}</div>
                                      {rec.referenceId && (
                                        <div className="font-mono text-[11px] text-slate-400">
                                          Ref: {rec.referenceId}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                                      {rec.baseAmount > 0 ? formatTaka(rec.baseAmount, sym) : "—"}
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                      +{formatTaka(rec.commissionAmount, sym)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* TAB 4: Wallet Audit */}
              {tab === "audit" && (
                <div>
                  {filteredAudit.length === 0 ? (
                    <div className="p-10 text-center space-y-1.5">
                      <Wallet className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-sm font-semibold text-slate-800">
                        No referral wallet transactions found
                      </div>
                      <p className="text-xs text-slate-500">
                        Wallet credits from signup bonuses and referral commissions appear here.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {filteredAudit.map((txn) => (
                          <div key={txn.id} className="p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">
                                {txn.category === "referral_signup_bonus"
                                  ? "Referral Welcome Bonus"
                                  : "Referral Commission"}
                              </span>
                              <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                                +{formatTaka(txn.amount, sym)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">{txn.description}</p>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                              <span>Bal After: {formatTaka(txn.balanceAfter, sym)}</span>
                              <span>{new Date(txn.createdAt).toLocaleString()}</span>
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
                              <th className="px-4 py-3">Category</th>
                              <th className="px-4 py-3">Description / Reference</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-4 py-3 text-right">Balance After</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredAudit.map((txn) => (
                              <tr key={txn.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                                  {new Date(txn.createdAt).toLocaleString()}
                                </td>
                                <td className="px-4 py-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                                  {txn.category === "referral_signup_bonus"
                                    ? "Welcome Bonus"
                                    : "Commission Credit"}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600 max-w-md">
                                  <div>{txn.description}</div>
                                  <div className="font-mono text-[11px] text-slate-400">
                                    ID: {txn.id}
                                    {txn.referenceId ? ` · Ref: ${txn.referenceId}` : ""}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                  +{formatTaka(txn.amount, sym)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                  {formatTaka(txn.balanceAfter, sym)}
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
          </>
        )}
      </main>
    </div>
  );
}
