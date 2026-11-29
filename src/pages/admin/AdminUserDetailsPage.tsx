import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  CreditCard,
  Gift,
  Globe,
  KeyRound,
  MessageSquare,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import { UserAvatar } from "../../components/UserAvatar";
import { apiRequest } from "../../lib/api";
import type { AdminUserDetailsResponse, PublicUser, UserRole, UserStatus } from "../../types/lottery";

interface AdminUserDetailsPageProps {
  currentAdmin: PublicUser;
  userId: string;
  currencySymbol?: string;
  onBack: () => void;
  onSelectUser: (nextUserId: string) => void;
  onOpenInboxChat?: (userId: string) => void;
  onOpenReferralDetails?: (userId: string) => void;
  onRefreshParent?: () => void;
}

type DetailTab = "overview" | "logs" | "transactions" | "activity";

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function AdminUserDetailsPage({
  currentAdmin,
  userId,
  currencySymbol = "৳",
  onBack,
  onSelectUser,
  onOpenInboxChat,
  onOpenReferralDetails,
  onRefreshParent,
}: AdminUserDetailsPageProps) {
  const { showToast } = useToast();
  const isAdmin = currentAdmin.role === "admin";

  const [data, setData] = useState<AdminUserDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [search, setSearch] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  // Editable Profile & DOB state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [status, setStatus] = useState<UserStatus>("active");
  const [suspendedReason, setSuspendedReason] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Custom Referral Code state
  const [customReferralCode, setCustomReferralCode] = useState("");
  const [savingReferral, setSavingReferral] = useState(false);

  // Balance & Spin Credits state
  const [balanceMode, setBalanceMode] = useState<"credit" | "debit">("credit");
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const [savingBalance, setSavingBalance] = useState(false);

  const [spinCreditsInput, setSpinCreditsInput] = useState("0");
  const [savingSpins, setSavingSpins] = useState(false);
  const [resettingPin, setResettingPin] = useState(false);

  const [txnDirectionFilter, setTxnDirectionFilter] = useState<"all" | "credit" | "debit">("all");

  const syncDraftsFromUser = useCallback((u: AdminUserDetailsResponse["user"]) => {
    setFullName(u.fullName || "");
    setEmail(u.email || "");
    setPhone(u.phone || "");
    setDateOfBirth(u.dateOfBirth || "");
    setRole(u.role);
    setStatus(u.status);
    setSuspendedReason(u.suspendedReason || "");
    setCustomReferralCode(u.referralCode || "");
    setSpinCreditsInput(String(u.spinCredits ?? 0));
  }, []);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminUserDetailsResponse>(
        `/api/admin/users/${encodeURIComponent(userId)}/details`
      );
      setData(res);
      syncDraftsFromUser(res.user);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load user details.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, syncDraftsFromUser, userId]);

  useEffect(() => {
    setSearch("");
    setTab("overview");
    setBalanceAmount("");
    setBalanceReason("");
    void loadDetails();
  }, [loadDetails]);

  const sym = data?.currencySymbol || currencySymbol || "৳";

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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !isAdmin) return;
    setSavingProfile(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth.trim() || null,
        status,
      };
      if (["user", "moderator", "admin"].includes(role)) {
        payload.role = role;
      }
      if (status === "blocked") {
        payload.suspendedReason = suspendedReason.trim() || "Suspended by administrator";
      }

      await apiRequest(`/api/admin/users/${encodeURIComponent(data.user.id)}`, {
        method: "PATCH",
        body: payload,
      });
      showToast("User profile, DOB & status updated.", "success");
      await loadDetails();
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveCustomReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !isAdmin) return;
    const clean = customReferralCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(clean)) {
      showToast(
        "Referral code must be 3–24 characters using letters (A–Z), numbers (0–9), _ or -.",
        "error"
      );
      return;
    }
    setSavingReferral(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(data.user.id)}`, {
        method: "PATCH",
        body: { referralCode: clean },
      });
      showToast(`Custom referral code set to ${clean}.`, "success");
      await loadDetails();
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save referral code.", "error");
    } finally {
      setSavingReferral(false);
    }
  };

  const handleGenerateRandomCode = () => {
    if (!data) return;
    const base = data.user.username.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "LW";
    const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    setCustomReferralCode(`${base}${suffix}`);
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !isAdmin) return;
    const num = Number(balanceAmount);
    if (!Number.isFinite(num) || num <= 0) {
      showToast("Enter a valid positive amount.", "error");
      return;
    }
    const delta = balanceMode === "credit" ? num : -num;
    setSavingBalance(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(data.user.id)}`, {
        method: "PATCH",
        body: {
          balanceAdjustment: delta,
          reason:
            balanceReason.trim() ||
            (balanceMode === "credit" ? "Admin wallet credit" : "Admin wallet debit"),
        },
      });
      showToast(
        `Wallet ${balanceMode === "credit" ? "credited" : "debited"} by ${formatTaka(num, sym)}.`,
        "success"
      );
      setBalanceAmount("");
      setBalanceReason("");
      await loadDetails();
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to adjust balance.", "error");
    } finally {
      setSavingBalance(false);
    }
  };

  const handleSaveSpinCredits = async () => {
    if (!data || !isAdmin) return;
    const parsed = Number(spinCreditsInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast("Enter a valid non-negative number of spin credits.", "error");
      return;
    }
    setSavingSpins(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(data.user.id)}`, {
        method: "PATCH",
        body: { spinCredits: Math.floor(parsed) },
      });
      showToast("Spin credits updated.", "success");
      await loadDetails();
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update spin credits.", "error");
    } finally {
      setSavingSpins(false);
    }
  };

  const handleResetPinLock = async () => {
    if (!data || !isAdmin) return;
    setResettingPin(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(data.user.id)}`, {
        method: "PATCH",
        body: { resetPinLock: true },
      });
      showToast("Security PIN lock has been cleared for this user.", "success");
      await loadDetails();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to reset PIN.", "error");
    } finally {
      setResettingPin(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions || [];
    const q = search.trim().toLowerCase();
    return list.filter((t) => {
      if (txnDirectionFilter !== "all" && t.direction !== txnDirectionFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.referenceId || "").toLowerCase().includes(q) ||
        (t.gateway || "").toLowerCase().includes(q)
      );
    });
  }, [data?.transactions, search, txnDirectionFilter]);

  const filteredAuditLogs = useMemo(() => {
    const list = data?.auditLogs || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.ipAddress.toLowerCase().includes(q) ||
        l.actorUsername.toLowerCase().includes(q) ||
        JSON.stringify(l.details).toLowerCase().includes(q)
    );
  }, [data?.auditLogs, search]);

  const latestLogin = data?.loginLogs?.[0] || null;
  const isSelf = data ? data.user.id === currentAdmin.id : false;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 pb-14">
      {/* Sticky Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 sm:px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Back to Users</span>
              <span className="sm:hidden">Back</span>
            </button>

            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                Admin / Users / {data ? `@${data.user.username}` : "Profile"}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {data ? `${data.user.fullName} (@${data.user.username})` : "User Account Details"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {data && onOpenInboxChat && (
              <button
                type="button"
                onClick={() => onOpenInboxChat(data.user.id)}
                aria-label="Open Inbox Chat"
                className="min-h-[44px] min-w-[44px] sm:min-w-0 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Inbox Chat</span>
              </button>
            )}
            {data && onOpenReferralDetails && (
              <button
                type="button"
                onClick={() => onOpenReferralDetails(data.user.id)}
                aria-label="Open Referral History"
                className="min-h-[44px] min-w-[44px] sm:min-w-0 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Gift className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600" />
                <span className="hidden sm:inline">Referral History</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDetails()}
              aria-label="Refresh user details"
              className="min-h-[44px] min-w-[44px] sm:min-w-0 px-3.5 rounded-xl bg-[#0B1221] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 space-y-5">
        {loading && !data ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-52 rounded-2xl bg-slate-900/90" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 h-80 rounded-2xl border border-slate-200 bg-white" />
              <div className="lg:col-span-5 h-80 rounded-2xl border border-slate-200 bg-white" />
            </div>
          </div>
        ) : !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-600">
              Could not find or load this user account.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-5 rounded-xl bg-[#0B1221] text-white text-xs font-semibold cursor-pointer"
            >
              Return to Users List
            </button>
          </div>
        ) : (
          <>
            {/* Dark Navy User Identity & Last Log Snapshot */}
            <section className="rounded-2xl bg-[#0B1221] text-white border border-slate-800 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4 min-w-0">
                  <UserAvatar
                    src={data.user.avatarUrl}
                    name={data.user.fullName || data.user.username}
                    size="lg"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h2 className="text-xl sm:text-2xl font-bold text-white truncate">
                        {data.user.fullName}
                      </h2>
                      <span className="text-xs font-mono text-amber-300 font-semibold">
                        @{data.user.username}
                      </span>
                    </div>

                    {/* Clean unboxed metadata with typographic separators */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
                      <span
                        className={`font-semibold ${
                          data.user.status === "active" ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {data.user.status === "active" ? "Active Account" : "Suspended / Blocked"}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="capitalize text-slate-200 font-medium">
                        Role: {data.user.role.replace("_", " ")}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-mono text-slate-300 truncate">{data.user.email}</span>
                      {data.user.phone && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="font-mono text-slate-300">{data.user.phone}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 font-mono">
                      <span>ID: {data.user.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        DOB: {data.user.dateOfBirth ? data.user.dateOfBirth : "Not provided"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Joined: {formatDateTime(data.user.createdAt)}</span>
                      {data.user.registrationMethod === "one_click" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">1-Click Signup</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Referral Code & Inviter Action */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-amber-300 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>Ref Code: {data.user.referralCode || "—"}</span>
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
                      className="min-h-[44px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>Referred by @{data.user.referredByUsername}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Last Log + Financial Snapshot Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 pt-4 border-t border-white/10">
                <div className="min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 sm:px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">Wallet Balance</div>
                  <div className="mt-0.5 font-mono text-base sm:text-lg font-bold text-amber-300 tabular-nums truncate">
                    {formatTaka(data.user.balance, sym)}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                    Spins: {data.user.spinCredits} · Wins: {data.user.winsCount}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 sm:px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400">Deposits / Withdrawals</div>
                  <div className="mt-0.5 font-mono text-sm sm:text-base font-bold text-white tabular-nums truncate">
                    +{formatTaka(data.user.totalDeposited, sym)}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                    Withdrawn: {formatTaka(data.user.totalWithdrawn, sym)}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 sm:px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">Last Log (Login)</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold text-white tabular-nums truncate">
                    {formatDateTime(data.user.lastLoginAt || latestLogin?.createdAt)}
                  </div>
                  <div className="text-[11px] text-emerald-300 font-mono truncate">
                    {formatRelativeTime(data.user.lastLoginAt || latestLogin?.createdAt) || "Recorded"} ·{" "}
                    {data.stats.loginCount} log(s)
                  </div>
                </div>

                <div className="min-w-0 rounded-xl bg-white/5 border border-white/10 px-3 sm:px-3.5 py-2.5">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Globe className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="truncate">Last IP / Signup IP</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold text-slate-100 truncate">
                    {data.user.lastLoginIp || "—"}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono truncate">
                    Signup: {data.user.registeredIp || "—"}
                  </div>
                </div>
              </div>
            </section>

            {/* Agent District Info Banner (if user is an agent/sub_agent) */}
            {data.agentProfile && (
              <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-indigo-950">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="font-bold">
                    Registered {data.agentProfile.tier === "sub_agent" ? "Sub-Agent" : "District Agent"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {data.agentProfile.district}, {data.agentProfile.division}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    Orders: {data.agentProfile.totalOrders} · Commission:{" "}
                    {data.agentProfile.commissionRate ?? 0}%
                  </span>
                </div>
                <span className="font-mono font-semibold text-indigo-800">
                  Earned: {formatTaka(data.agentProfile.commissionEarned || 0, sym)}
                </span>
              </section>
            )}

            {/* Sub-Navigation Tabs */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="w-full sm:w-auto flex items-center gap-1 rounded-xl bg-slate-200/75 p-1 overflow-x-auto max-w-full">
                {(
                  [
                    { id: "overview", label: "Profile, DOB, Referral & Balance" },
                    {
                      id: "logs",
                      label: `Last Logs & Audit (${data.loginLogs.length + data.auditLogs.length})`,
                    },
                    {
                      id: "transactions",
                      label: `Transactions (${data.transactions.length})`,
                    },
                    {
                      id: "activity",
                      label: `Tickets, Shop & Referrals (${data.tickets.length + data.shopOrders.length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === item.id
                        ? "bg-white text-slate-950 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {(tab === "logs" || tab === "transactions") && (
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter logs or transactions..."
                    className="w-full min-h-[44px] pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}
            </div>

            {/* TAB 1: Overview & Admin Management Controls */}
            {tab === "overview" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                {/* Left Column: Profile, DOB, Role, Status */}
                <div className="lg:col-span-7 space-y-5 sm:space-y-6">
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5"
                  >
                    <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <UserCog className="w-4 h-4 text-amber-600" />
                          Account Profile, Date of Birth &amp; Access
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Inspect and update user personal details, DOB, role, and account suspension status.
                        </p>
                      </div>
                      {!isAdmin && (
                        <span className="text-xs font-medium text-slate-500">
                          Read-only (Admin required)
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={fullName}
                          disabled={!isAdmin}
                          onChange={(e) => setFullName(e.target.value)}
                          required
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Username (Immutable)
                        </label>
                        <input
                          type="text"
                          value={`@${data.user.username}`}
                          disabled
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-mono text-slate-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={email}
                          disabled={!isAdmin}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Phone Number
                        </label>
                        <input
                          type="text"
                          value={phone}
                          disabled={!isAdmin}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+8801..."
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          Date of Birth (DOB)
                        </label>
                        <input
                          type="date"
                          value={dateOfBirth}
                          disabled={!isAdmin}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Role
                          </label>
                          <select
                            value={role}
                            disabled={!isAdmin || isSelf || role === "agent" || role === "sub_agent"}
                            onChange={(e) => setRole(e.target.value as UserRole)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold bg-white text-slate-900 disabled:bg-slate-50"
                          >
                            <option value="user">user</option>
                            <option value="moderator">moderator</option>
                            <option value="admin">admin</option>
                            {(role === "agent" || role === "sub_agent") && (
                              <option value={role}>{role}</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Status
                          </label>
                          <select
                            value={status}
                            disabled={!isAdmin || isSelf}
                            onChange={(e) => setStatus(e.target.value as UserStatus)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold bg-white text-slate-900 disabled:bg-slate-50"
                          >
                            <option value="active">active</option>
                            <option value="blocked">blocked</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {status === "blocked" && (
                      <div>
                        <label className="block text-xs font-semibold text-rose-700 mb-1">
                          Suspension Reason
                        </label>
                        <input
                          type="text"
                          value={suspendedReason}
                          disabled={!isAdmin}
                          onChange={(e) => setSuspendedReason(e.target.value)}
                          placeholder="Reason for suspending this account..."
                          className="w-full min-h-[40px] rounded-xl border border-rose-200 bg-rose-50/40 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-rose-400"
                        />
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                          PIN Lock:{" "}
                          <strong className="text-slate-900">
                            {data.user.pinLockEnabled ? "Enabled" : "Not Set"}
                          </strong>
                        </span>
                        {isAdmin && data.user.pinLockEnabled && (
                          <button
                            type="button"
                            onClick={() => void handleResetPinLock()}
                            disabled={resettingPin}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {resettingPin ? "Clearing..." : "Reset User PIN"}
                          </button>
                        )}
                      </div>

                      {isAdmin && (
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingProfile ? "Saving..." : "Save Profile & DOB"}
                        </button>
                      )}
                    </div>
                  </form>

                  {/* Last Log & Device Telemetry Card */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Activity className="w-4 h-4 text-emerald-600" />
                          Last Log &amp; Security Fingerprint
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Latest sign-in session, IP trail, device user-agent, and activity summary.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab("logs")}
                        className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        View All Logs ({data.loginLogs.length})
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Last Login Timestamp</div>
                        <div className="mt-1 font-mono font-bold text-slate-900 tabular-nums">
                          {formatDateTime(data.user.lastLoginAt || latestLogin?.createdAt)}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Last Login IP / Method</div>
                        <div className="mt-1 font-mono font-bold text-slate-900">
                          {data.user.lastLoginIp || "—"} · {latestLogin?.method || "password"}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Registered IP &amp; Privacy Consent</div>
                        <div className="mt-1 font-mono text-slate-800 truncate">
                          {data.user.registeredIp || "—"} ·{" "}
                          {data.user.privacyAcceptedAt
                            ? formatDateTime(data.user.privacyAcceptedAt)
                            : "Standard"}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Device Fingerprint</div>
                        <div className="mt-1 font-mono text-slate-800 truncate">
                          {data.user.deviceFingerprint || "Not captured"}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="text-slate-500 mb-1">Last User-Agent / Device Browser</div>
                      <div className="font-mono text-slate-700 break-all leading-relaxed">
                        {data.user.lastLoginUserAgent ||
                          latestLogin?.userAgent ||
                          "No device user-agent recorded yet"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Custom Referral Code + Balance Adjustment + Spin Credits */}
                <div className="lg:col-span-5 space-y-5 sm:space-y-6">
                  {/* Custom Referral Code Manager */}
                  <form
                    onSubmit={handleSaveCustomReferralCode}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4"
                  >
                    <div className="pb-3 border-b border-slate-100">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-600" />
                        Custom Referral Code
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Assign a custom branded or VIP referral code for this user (3–24 chars, A–Z, 0–9, _ or -).
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={customReferralCode}
                          disabled={!isAdmin}
                          maxLength={24}
                          onChange={(e) =>
                            setCustomReferralCode(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "")
                            )
                          }
                          placeholder="e.g. VIPBILLAL"
                          className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm font-bold text-slate-900 tracking-wider uppercase focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={handleGenerateRandomCode}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Auto
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                        <div>
                          <span className="text-slate-500">Invited Players</span>
                          <div className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums">
                            {data.stats.invitedFriendsCount}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">Referral Earnings</span>
                          <div className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums">
                            {formatTaka(data.user.referralEarnings || 0, sym)}
                          </div>
                        </div>
                      </div>

                      {isAdmin && (
                        <button
                          type="submit"
                          disabled={savingReferral}
                          className="w-full min-h-[44px] rounded-xl bg-[#0B1221] hover:bg-slate-800 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Save className="w-3.5 h-3.5 text-amber-400" />
                          {savingReferral ? "Updating..." : "Save Custom Referral Code"}
                        </button>
                      )}
                    </div>
                  </form>

                  {/* Balance Credit / Debit Control */}
                  <form
                    onSubmit={handleAdjustBalance}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Wallet className="w-4 h-4 text-emerald-600" />
                          Wallet Balance Control
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Current balance:{" "}
                          <strong className="font-mono text-slate-900 tabular-nums">
                            {formatTaka(data.user.balance, sym)}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setBalanceMode("credit")}
                        className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          balanceMode === "credit"
                            ? "bg-emerald-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        + Add Balance
                      </button>
                      <button
                        type="button"
                        onClick={() => setBalanceMode("debit")}
                        className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          balanceMode === "debit"
                            ? "bg-rose-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        - Deduct Balance
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Amount ({sym})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        disabled={!isAdmin}
                        value={balanceAmount}
                        onChange={(e) => setBalanceAmount(e.target.value)}
                        placeholder="e.g. 500"
                        required
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Transaction Note / Reason
                      </label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={balanceReason}
                        onChange={(e) => setBalanceReason(e.target.value)}
                        placeholder="e.g. Bonus reward / Manual correction"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                      />
                    </div>

                    {isAdmin && (
                      <button
                        type="submit"
                        disabled={savingBalance}
                        className={`w-full min-h-[44px] rounded-xl font-bold text-xs text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                          balanceMode === "credit"
                            ? "bg-emerald-600 hover:bg-emerald-700"
                            : "bg-rose-600 hover:bg-rose-700"
                        }`}
                      >
                        {savingBalance
                          ? "Applying..."
                          : balanceMode === "credit"
                          ? "Credit User Wallet"
                          : "Debit User Wallet"}
                      </button>
                    )}
                  </form>

                  {/* Spin Credits & Quick Stats Card */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        Spin Credits &amp; Activity Totals
                      </h3>
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Lucky Wheel Spin Credits
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={!isAdmin}
                          value={spinCreditsInput}
                          onChange={(e) => setSpinCreditsInput(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-50"
                        />
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleSaveSpinCredits()}
                          disabled={savingSpins}
                          className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {savingSpins ? "Saving..." : "Update Spins"}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Tickets Bought / Won</div>
                        <div className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums">
                          {data.stats.ticketsCount} / {data.stats.ticketsWonCount} won
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Total Prizes Won</div>
                        <div className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums">
                          {formatTaka(data.stats.totalPrizeWon, sym)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Shop Orders</div>
                        <div className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums">
                          {data.stats.shopOrdersCount} ({formatTaka(data.stats.totalShopSpend, sym)})
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-slate-500">Approved Cash-In / Out</div>
                        <div className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums truncate">
                          {data.payments.filter((p) => p.status === "approved").length} /{" "}
                          {data.withdrawals.filter((w) => w.status === "approved").length}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Last Logs, Audit Trail & Security Events */}
            {tab === "logs" && (
              <div className="space-y-6">
                {/* Login Session Logs */}
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-600" />
                        Login &amp; Session History
                      </h3>
                      <p className="text-xs text-slate-500">
                        Chronological sign-in and registration logs for @{data.user.username}.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {data.loginLogs.length} entries
                    </span>
                  </div>

                  {/* Mobile Login History List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {data.loginLogs.map((log) => (
                      <div key={log.id} className="p-4 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900 capitalize">
                            {log.method.replace("_", " ")}
                          </span>
                          <span className="font-mono text-indigo-700">{log.ip}</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-600 break-all">
                          {log.userAgent}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Login History Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Timestamp</th>
                          <th className="px-4 py-3 font-semibold">Method</th>
                          <th className="px-4 py-3 font-semibold">IP Address</th>
                          <th className="px-4 py-3 font-semibold">Browser / Device</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.loginLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 capitalize whitespace-nowrap">
                              {log.method.replace("_", " ")}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-indigo-700 whitespace-nowrap">
                              {log.ip}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 max-w-md truncate">
                              {log.userAgent}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Security Room Events */}
                {data.securityEvents.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                        Security Events Involving @{data.user.username}
                      </h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {data.securityEvents.map((ev) => (
                        <div key={ev.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5">
                            <div className="font-mono font-bold text-slate-900">
                              {ev.type} ·{" "}
                              <span
                                className={
                                  ev.severity === "critical"
                                    ? "text-rose-600"
                                    : ev.severity === "warning"
                                    ? "text-amber-600"
                                    : "text-slate-600"
                                }
                              >
                                {ev.severity}
                              </span>
                            </div>
                            <p className="text-slate-600">{ev.message}</p>
                          </div>
                          <div className="font-mono text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                            {ev.ip} · {formatDateTime(ev.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Audit Logs */}
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        System &amp; Admin Audit Logs
                      </h3>
                      <p className="text-xs text-slate-500">
                        Actions performed by or targeting this user account.
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {filteredAuditLogs.length} entries
                    </span>
                  </div>

                  {filteredAuditLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No matching audit log entries recorded for this user.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Audit Logs */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {filteredAuditLogs.map((log) => (
                          <div key={log.id} className="p-4 space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900 truncate">
                                {log.action}
                              </span>
                              <span className="font-mono text-slate-600 shrink-0">
                                @{log.actorUsername}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatDateTime(log.createdAt)} · {log.ipAddress}
                            </div>
                            <div className="font-mono text-[11px] text-slate-600 break-all">
                              {JSON.stringify(log.details)}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Audit Logs */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Timestamp</th>
                              <th className="px-4 py-3 font-semibold">Action</th>
                              <th className="px-4 py-3 font-semibold">Actor</th>
                              <th className="px-4 py-3 font-semibold">IP</th>
                              <th className="px-4 py-3 font-semibold">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredAuditLogs.map((log) => (
                              <tr key={log.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDateTime(log.createdAt)}
                                </td>
                                <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                  {log.action}
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                                  @{log.actorUsername}
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                                  {log.ipAddress}
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-600 max-w-md truncate">
                                  {JSON.stringify(log.details)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              </div>
            )}

            {/* TAB 3: Wallet Ledger, Deposits & Withdrawals */}
            {tab === "transactions" && (
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Wallet Ledger</h3>
                      <p className="text-xs text-slate-500">
                        Complete credit and debit history for @{data.user.username}.
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                      {(["all", "credit", "debit"] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => setTxnDirectionFilter(dir)}
                          className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            txnDirectionFilter === dir
                              ? "bg-white text-slate-950 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {dir}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredTransactions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No wallet transactions match your filter.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Wallet Ledger List */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {filteredTransactions.map((t) => (
                          <div key={t.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                            <div className="min-w-0 space-y-1">
                              <div className="font-mono font-semibold text-slate-800 uppercase">
                                {t.category.replace(/_/g, " ")}
                              </div>
                              <div className="text-slate-700">{t.description}</div>
                              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {formatDateTime(t.createdAt)}
                                {t.gateway ? ` · Via ${t.gateway}` : ""}
                              </div>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5">
                              <div
                                className={`font-mono font-bold tabular-nums ${
                                  t.direction === "credit" ? "text-emerald-700" : "text-rose-700"
                                }`}
                              >
                                {t.direction === "credit" ? "+" : "-"}
                                {formatTaka(t.amount, sym)}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                                Bal: {formatTaka(t.balanceAfter, sym)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Wallet Ledger Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Date</th>
                              <th className="px-4 py-3 font-semibold">Category</th>
                              <th className="px-4 py-3 font-semibold">Description</th>
                              <th className="px-4 py-3 font-semibold text-right">Amount</th>
                              <th className="px-4 py-3 font-semibold text-right">Balance After</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredTransactions.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDateTime(t.createdAt)}
                                </td>
                                <td className="px-4 py-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {t.category.replace(/_/g, " ")}
                                </td>
                                <td className="px-4 py-3 text-slate-700 max-w-md">
                                  <div>{t.description}</div>
                                  {t.gateway && (
                                    <div className="font-mono text-[11px] text-slate-400">
                                      Via {t.gateway}
                                      {t.referenceId ? ` · Ref ${t.referenceId}` : ""}
                                    </div>
                                  )}
                                </td>
                                <td
                                  className={`px-4 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                    t.direction === "credit" ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {t.direction === "credit" ? "+" : "-"}
                                  {formatTaka(t.amount, sym)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                  {formatTaka(t.balanceAfter, sym)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                {/* Deposits & Withdrawals Side-by-Side */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-600" />
                        Deposits / Cash-In ({data.payments.length})
                      </h3>
                    </div>
                    {data.payments.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No deposit orders submitted.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {data.payments.map((p) => (
                          <div key={p.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">
                                {p.gateway} · <span className="font-mono">{p.trxId}</span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 truncate">
                                From {p.senderNumber || "—"} · {formatDateTime(p.createdAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {formatTaka(p.amount, sym)}
                              </div>
                              <div
                                className={`font-semibold uppercase text-[11px] ${
                                  p.status === "approved"
                                    ? "text-emerald-700"
                                    : p.status === "pending"
                                    ? "text-amber-600"
                                    : "text-rose-600"
                                }`}
                              >
                                {p.status}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-indigo-600" />
                        Withdrawals / Cash-Out ({data.withdrawals.length})
                      </h3>
                    </div>
                    {data.withdrawals.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No withdrawal requests submitted.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {data.withdrawals.map((w) => (
                          <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">
                                {w.gateway} · <span className="font-mono">{w.targetAccount}</span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 truncate">
                                Fee {formatTaka(w.fee, sym)} · {formatDateTime(w.createdAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {formatTaka(w.amount, sym)}
                              </div>
                              <div
                                className={`font-semibold uppercase text-[11px] ${
                                  w.status === "approved"
                                    ? "text-emerald-700"
                                    : w.status === "pending"
                                    ? "text-amber-600"
                                    : "text-rose-600"
                                }`}
                              >
                                {w.status}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}

            {/* TAB 4: Lottery Tickets, Shop Orders & Invited Referrals */}
            {tab === "activity" && (
              <div className="space-y-6">
                {/* Tickets */}
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-amber-600" />
                      Lottery Tickets ({data.tickets.length})
                    </h3>
                  </div>
                  {data.tickets.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No lottery tickets purchased by this user.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Tickets List */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {data.tickets.map((t) => (
                          <div key={t.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                            <div className="min-w-0 space-y-0.5">
                              <div className="font-mono font-bold text-slate-900">
                                {t.ticketNumber}
                              </div>
                              <div className="font-medium text-slate-700 truncate">
                                {t.lotteryName}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {formatDateTime(t.purchasedAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5">
                              <div className="font-mono font-semibold text-slate-800 tabular-nums">
                                {formatTaka(t.entryFee, sym)}
                              </div>
                              <div className="font-mono font-semibold tabular-nums">
                                {t.status === "won" ? (
                                  <span className="text-emerald-700">
                                    WON +{formatTaka(t.prizeAmount, sym)}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 uppercase">{t.status}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Tickets Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Ticket #</th>
                              <th className="px-4 py-3 font-semibold">Campaign</th>
                              <th className="px-4 py-3 font-semibold">Purchased</th>
                              <th className="px-4 py-3 font-semibold text-right">Entry Fee</th>
                              <th className="px-4 py-3 font-semibold text-right">Status / Prize</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.tickets.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                                  {t.ticketNumber}
                                </td>
                                <td className="px-4 py-3 text-slate-800 font-medium">
                                  {t.lotteryName}
                                </td>
                                <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDateTime(t.purchasedAt)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                                  {formatTaka(t.entryFee, sym)}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                                  {t.status === "won" ? (
                                    <span className="text-emerald-700">
                                      WON +{formatTaka(t.prizeAmount, sym)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-600 uppercase">{t.status}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Shop Orders */}
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-purple-600" />
                        Shop Orders ({data.shopOrders.length})
                      </h3>
                    </div>
                    {data.shopOrders.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No shop orders placed yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {data.shopOrders.map((o) => (
                          <div key={o.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {o.itemTitle} × {o.quantity || 1}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {o.paymentMethod || "wallet"} · {formatDateTime(o.createdAt)}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-slate-900 tabular-nums">
                                {formatTaka(o.amount, sym)}
                              </div>
                              <div className="text-[11px] text-slate-500 uppercase">
                                {o.fulfillmentStatus || o.paymentStatus}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Invited Friends */}
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-sky-600" />
                        Invited Referrals ({data.invitedFriends.length})
                      </h3>
                    </div>
                    {data.invitedFriends.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        This user has not referred any players yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {data.invitedFriends.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => onSelectUser(f.id)}
                            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar src={f.avatarUrl} name={f.fullName || f.username} size="sm" />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {f.fullName}
                                </div>
                                <div className="font-mono text-[11px] text-slate-500">
                                  @{f.username} · {f.ticketsBought} tickets
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-emerald-700 tabular-nums">
                                +{formatTaka(f.commissionGenerated, sym)}
                              </div>
                              <div className="text-[11px] text-indigo-700 font-semibold inline-flex items-center gap-0.5">
                                Inspect <ArrowUpRight className="w-3 h-3" />
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
