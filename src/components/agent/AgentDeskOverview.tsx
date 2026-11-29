import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  History,
  KeyRound,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Power,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trophy,
  User as UserIcon,
  Users,
  Wallet,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";
import {
  GoldTrophyArt,
  GoldWalletArt,
  VipAvatarFrame,
} from "../user/ProfileVipVisuals";
import type {
  AgentHistoryItem,
  AgentPortalOverviewResponse,
  DistrictAgent,
  PaymentRecord,
  PublicUser,
  WithdrawalRecord,
} from "../../types/lottery";

export type AgentDeskTabTarget =
  | "overview"
  | "cash-in"
  | "cash-out"
  | "transfer"
  | "history"
  | "inbox"
  | "add-product"
  | "shop-orders"
  | "sub-agents"
  | "settings";

interface AgentDeskOverviewProps {
  agent: DistrictAgent;
  user: PublicUser;
  stats: AgentPortalOverviewResponse["stats"];
  cashInRequests: PaymentRecord[];
  cashOutRequests: WithdrawalRecord[];
  history: AgentHistoryItem[];
  currencySymbol: string;
  avatarSrc?: string;
  isMasterAgent: boolean;
  shopPendingBadge: number;
  shopOrdersPendingBadge: number;
  refreshing: boolean;
  togglingOnline: boolean;
  busyOrderId: string | null;
  transferPlayer: string;
  transferAmount: string;
  transferGateway: string;
  transferNote: string;
  transferBusy: boolean;
  onChangeTransferPlayer: (val: string) => void;
  onChangeTransferAmount: (val: string) => void;
  onChangeTransferGateway: (val: string) => void;
  onChangeTransferNote: (val: string) => void;
  onSubmitQuickTransfer: (e: React.FormEvent) => void;
  onProcessCashIn: (payment: PaymentRecord, action: "approve" | "reject") => void;
  onProcessCashOut: (wd: WithdrawalRecord, action: "approve" | "reject") => void;
  onRefresh: () => void;
  onToggleOnline: () => void;
  onSelectTab: (tab: AgentDeskTabTarget) => void;
  onLogout: () => void;
}

export function AgentDeskOverview({
  agent,
  user,
  stats,
  cashInRequests,
  cashOutRequests,
  history,
  currencySymbol: sym,
  avatarSrc,
  isMasterAgent,
  shopPendingBadge,
  shopOrdersPendingBadge,
  refreshing,
  togglingOnline,
  busyOrderId,
  transferPlayer,
  transferAmount,
  transferGateway,
  transferNote,
  transferBusy,
  onChangeTransferPlayer,
  onChangeTransferAmount,
  onChangeTransferGateway,
  onChangeTransferNote,
  onSubmitQuickTransfer,
  onProcessCashIn,
  onProcessCashOut,
  onRefresh,
  onToggleOnline,
  onSelectTab,
  onLogout,
}: AgentDeskOverviewProps) {
  const { showToast } = useToast();
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const [hideBalance, setHideBalance] = useState<boolean>(() => {
    try {
      return localStorage.getItem("lw_agent_hide_balance") === "1";
    } catch {
      return false;
    }
  });

  const toggleBalanceVisibility = () => {
    setHideBalance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lw_agent_hide_balance", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const maskedAmount = (value: number) =>
    hideBalance ? `${sym} ••••` : formatTaka(value, sym);

  const handleCopyUsername = async () => {
    try {
      await navigator.clipboard.writeText(`@${agent.username}`);
      showToast(`Copied @${agent.username}`, "success");
    } catch {
      showToast("Could not copy username.", "error");
    }
  };

  const pendingTotal = stats.pendingCashIn + stats.pendingCashOut;
  const shopOrdersCount = shopOrdersPendingBadge || stats.pendingShopOrders || 0;

  const flowTotals = useMemo(() => {
    const cashIn = stats.totalCashInVolume || 0;
    const cashOut = stats.totalCashOutVolume || 0;
    const commission = stats.totalCommissionEarned || 0;
    const maxVal = Math.max(1, cashIn, cashOut, commission);
    return {
      cashIn,
      cashOut,
      commission,
      cashInPct: Math.round((cashIn / maxVal) * 100),
      cashOutPct: Math.round((cashOut / maxVal) * 100),
      commissionPct: Math.round((commission / maxVal) * 100),
    };
  }, [stats.totalCashInVolume, stats.totalCashOutVolume, stats.totalCommissionEarned]);

  const readinessChecklist = useMemo(() => {
    const items = [
      { id: "online", label: "Desk status active", done: Boolean(agent.isOnline) },
      {
        id: "channels",
        label: "Payment gateways ready",
        done: Boolean(agent.channels && agent.channels.length > 0),
      },
      {
        id: "phone",
        label: "Desk contact number set",
        done: Boolean(agent.phone && agent.phone.trim().length >= 7),
      },
      { id: "verified", label: "Verified agent badge", done: Boolean(agent.isVerified) },
    ];
    const completed = items.filter((i) => i.done).length;
    return {
      items,
      completed,
      percent: Math.round((completed / items.length) * 100),
    };
  }, [agent.channels, agent.isOnline, agent.isVerified, agent.phone]);

  const SLIDES_COUNT = 6;

  const scrollToSlide = (index: number) => {
    const el = sliderRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(SLIDES_COUNT - 1, index));
    const child = el.children[clamped] as HTMLElement | undefined;
    if (child) {
      el.scrollTo({ left: child.offsetLeft, behavior: "smooth" });
      setActiveSlide(clamped);
    }
  };

  const handleSliderScroll = () => {
    const el = sliderRef.current;
    if (!el) return;
    const children = Array.from(el.children) as HTMLElement[];
    if (children.length === 0) return;
    const scrollCenter = el.scrollLeft + el.clientWidth * 0.25;
    let closest = 0;
    let minDiff = Infinity;
    children.forEach((child, idx) => {
      const diff = Math.abs(child.offsetLeft - scrollCenter);
      if (diff < minDiff) {
        minDiff = diff;
        closest = idx;
      }
    });
    setActiveSlide(closest);
  };

  const segmentedTabs: Array<{
    id: AgentDeskTabTarget;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Desk", icon: BarChart3 },
    { id: "cash-in", label: "Cash-In", icon: ArrowDownLeft },
    { id: "cash-out", label: "Cash-Out", icon: ArrowUpRight },
    { id: "history", label: "History", icon: History },
  ];

  const pendingCashInList = useMemo(
    () => cashInRequests.filter((p) => p.status === "pending").slice(0, 4),
    [cashInRequests]
  );

  const pendingCashOutList = useMemo(
    () => cashOutRequests.filter((w) => w.status === "pending").slice(0, 4),
    [cashOutRequests]
  );

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -my-6 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-12 min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#040B1F] via-[#081533] to-[#050C22] text-white overflow-x-clip">
      {/* Royal Golden & Sapphire Ambient Light Waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden"
      >
        <div className="absolute -top-24 -left-16 w-80 h-56 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute -top-20 -right-12 w-80 h-56 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="absolute top-14 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/45 to-transparent opacity-60" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto w-full space-y-4 sm:space-y-5">
        {/* 1. VIP AGENT IDENTITY HERO */}
        <section className="flex items-center gap-3.5 sm:gap-6 pt-1">
          <VipAvatarFrame
            avatarUrl={avatarSrc || agent.avatarUrl || user.avatarUrl}
            name={agent.fullName || user.fullName}
            onUploadClick={() => onSelectTab("settings")}
          />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                  {agent.fullName || user.fullName}
                </h2>
                {agent.isVerified && (
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-400 shrink-0"
                    aria-label="Verified agent"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Refresh agent desk"
                className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/15 text-amber-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUsername}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/75 bg-amber-400/10 hover:bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.16)] transition-colors cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono">@{agent.username}</span>
                <Copy className="w-3 h-3 text-amber-300/90" />
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                  agent.isOnline
                    ? "border-emerald-400/45 bg-emerald-400/15 text-emerald-300"
                    : "border-slate-400/35 bg-white/10 text-slate-300"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    agent.isOnline ? "bg-emerald-400 animate-pulse" : "bg-slate-400"
                  }`}
                />
                {isMasterAgent ? "Master Agent" : "Sub-Agent"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-200/90">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {agent.district}, {agent.division}
                </span>
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-amber-300 font-semibold">
                {stats.commissionRate}% Rate
              </span>
            </div>

            {/* 3-Column Desk Counters with Hairline Dividers */}
            <div className="grid grid-cols-3 divide-x divide-white/15 pt-1 max-w-xs sm:max-w-sm">
              <div className="pr-2 text-center">
                <div className="text-sm sm:text-base font-extrabold text-amber-300 font-mono tabular-nums leading-tight">
                  {pendingTotal}
                </div>
                <div className="text-[11px] text-slate-300/80 mt-0.5">Pending</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-sm sm:text-base font-extrabold text-white font-mono tabular-nums leading-tight">
                  {stats.totalOrders}
                </div>
                <div className="text-[11px] text-slate-300/80 mt-0.5">Orders</div>
              </div>
              <div className="pl-2 text-center">
                <div className="text-sm sm:text-base font-extrabold text-emerald-300 font-mono tabular-nums leading-tight">
                  {isMasterAgent ? stats.subAgentsCount : shopOrdersCount}
                </div>
                <div className="text-[11px] text-slate-300/80 mt-0.5">
                  {isMasterAgent ? "Sub-Agents" : "Shop Orders"}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. FOUR GLOSSY QUICK ACTION TILES */}
        <section className="grid grid-cols-4 gap-2 sm:gap-3">
          <button
            type="button"
            disabled={togglingOnline}
            onClick={onToggleOnline}
            className={`group rounded-2xl bg-gradient-to-b from-[#162B5C]/90 to-[#0B1738]/95 hover:from-[#1D3670] hover:to-[#10204C] border shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(0,0,0,0.28)] py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all disabled:opacity-50 ${
              agent.isOnline ? "border-emerald-400/50" : "border-blue-400/25"
            }`}
          >
            <Power
              className={`w-5 h-5 group-hover:scale-110 transition-transform ${
                agent.isOnline ? "text-emerald-400" : "text-slate-300"
              }`}
            />
            <span className="text-[11px] sm:text-xs font-semibold text-slate-100 whitespace-nowrap">
              {agent.isOnline ? "Online" : "Offline"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("cash-in")}
            className="group relative rounded-2xl bg-gradient-to-b from-[#162B5C]/90 to-[#0B1738]/95 hover:from-[#1D3670] hover:to-[#10204C] border border-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(0,0,0,0.28)] py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
          >
            <div className="relative">
              <ArrowDownLeft className="w-5 h-5 text-amber-400 group-hover:scale-110 transition-transform" />
              {stats.pendingCashIn > 0 && (
                <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-md ring-2 ring-[#0E1E46]">
                  {stats.pendingCashIn > 9 ? "9+" : stats.pendingCashIn}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-100 whitespace-nowrap">
              Cash-In
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("cash-out")}
            className="group relative rounded-2xl bg-gradient-to-b from-[#162B5C]/90 to-[#0B1738]/95 hover:from-[#1D3670] hover:to-[#10204C] border border-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(0,0,0,0.28)] py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
          >
            <div className="relative">
              <ArrowUpRight className="w-5 h-5 text-amber-400 group-hover:scale-110 transition-transform" />
              {stats.pendingCashOut > 0 && (
                <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#071128] text-[10px] font-extrabold flex items-center justify-center shadow-md ring-2 ring-[#0E1E46]">
                  {stats.pendingCashOut > 9 ? "9+" : stats.pendingCashOut}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-100 whitespace-nowrap">
              Cash-Out
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("inbox")}
            className="group relative rounded-2xl bg-gradient-to-b from-[#162B5C]/90 to-[#0B1738]/95 hover:from-[#1D3670] hover:to-[#10204C] border border-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(0,0,0,0.28)] py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5 text-sky-400 group-hover:scale-110 transition-transform" />
              {stats.unreadMessagesCount > 0 && (
                <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-md ring-2 ring-[#0E1E46]">
                  {stats.unreadMessagesCount > 9 ? "9+" : stats.unreadMessagesCount}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-100 whitespace-nowrap">
              Inbox
            </span>
          </button>
        </section>

        {/* 3. MAIN FLOAT BALANCE LUXURY GOLD CARD */}
        <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#17284E] via-[#0B1736] to-[#09122B] border border-amber-400/60 shadow-[0_12px_34px_rgba(0,0,0,0.45),0_0_24px_rgba(251,191,36,0.12)] p-4 sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -left-10 w-44 h-44 rounded-full bg-amber-400/20 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -right-8 w-52 h-36 rounded-full bg-amber-400/20 blur-2xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-5">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <GoldWalletArt className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 drop-shadow-[0_8px_18px_rgba(251,191,36,0.3)]" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-slate-200/90">
                  Agent Float Balance
                </p>
                <p className="mt-0.5 text-2xl sm:text-4xl font-extrabold tracking-tight text-amber-400 font-mono tabular-nums drop-shadow-[0_2px_10px_rgba(251,191,36,0.28)] truncate">
                  {maskedAmount(stats.floatBalance)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleBalanceVisibility}
              aria-label={hideBalance ? "Show balance" : "Hide balance"}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#09142E]/85 hover:bg-amber-400/15 border-2 border-amber-400/70 text-amber-400 flex items-center justify-center shrink-0 cursor-pointer shadow-[0_0_15px_rgba(251,191,36,0.22)] transition-transform active:scale-90"
            >
              {hideBalance ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          <div className="relative z-10 mt-3.5 pt-3 border-t border-white/15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-100">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Commission Earned ({stats.commissionRate}%)</span>
            </div>
            <span className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-emerald-400">
              {maskedAmount(stats.totalCommissionEarned)}
            </span>
          </div>
        </section>

        {/* 4. 2x2 FEATURE SHORTCUT CARDS */}
        <section className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onSelectTab("transfer")}
            className="group rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-amber-400/35 hover:border-amber-400/70 p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_6px_18px_rgba(0,0,0,0.3)] cursor-pointer active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <Wallet className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-white truncate">Direct Cash-In</p>
                <p className="text-[11px] sm:text-xs text-slate-300/85 font-mono tabular-nums truncate">
                  Instant transfer
                </p>
              </div>
            </div>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 group-hover:bg-amber-400 group-hover:text-[#071128] text-slate-200 flex items-center justify-center shrink-0 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("history")}
            className="group rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-amber-400/35 hover:border-amber-400/70 p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_6px_18px_rgba(0,0,0,0.3)] cursor-pointer active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <FileText className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-white truncate">Desk History</p>
                <p className="text-[11px] sm:text-xs text-slate-300/85 font-mono tabular-nums truncate">
                  {history.length} entries
                </p>
              </div>
            </div>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 group-hover:bg-amber-400 group-hover:text-[#071128] text-slate-200 flex items-center justify-center shrink-0 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab("shop-orders")}
            className="group rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-amber-400/35 hover:border-amber-400/70 p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_6px_18px_rgba(0,0,0,0.3)] cursor-pointer active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <Package className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-white truncate">Shop Orders</p>
                <p className="text-[11px] sm:text-xs text-amber-300 font-semibold font-mono tabular-nums truncate">
                  {shopOrdersCount} pending
                </p>
              </div>
            </div>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 group-hover:bg-amber-400 group-hover:text-[#071128] text-slate-200 flex items-center justify-center shrink-0 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab(isMasterAgent ? "sub-agents" : "settings")}
            className="group rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-amber-400/35 hover:border-amber-400/70 p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_6px_18px_rgba(0,0,0,0.3)] cursor-pointer active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              {isMasterAgent ? (
                <Users className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
              ) : (
                <Settings className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-white truncate">
                  {isMasterAgent ? "Sub-Agents" : "Desk Settings"}
                </p>
                <p className="text-[11px] sm:text-xs text-slate-300/85 font-mono tabular-nums truncate">
                  {isMasterAgent
                    ? `${stats.subAgentsCount} team`
                    : `${agent.channels.length} channels`}
                </p>
              </div>
            </div>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 group-hover:bg-amber-400 group-hover:text-[#071128] text-slate-200 flex items-center justify-center shrink-0 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        </section>

        {/* 5. GOLD SEGMENTED TAB BAR */}
        <nav
          aria-label="Agent Desk quick sections"
          className="rounded-full bg-[#0C193B]/95 border border-blue-400/25 p-1 flex items-center shadow-lg overflow-x-auto"
        >
          {segmentedTabs.map((item, idx) => {
            const Icon = item.icon;
            const active = item.id === "overview";
            const prevActive = idx > 0 && segmentedTabs[idx - 1].id === "overview";
            return (
              <React.Fragment key={item.id}>
                {idx > 0 && !active && !prevActive && (
                  <span aria-hidden="true" className="w-px h-5 bg-white/15 shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex-1 min-h-[40px] px-3 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                    active
                      ? "bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 text-[#071128] shadow-[0_4px_16px_rgba(251,191,36,0.38)]"
                      : "text-slate-200 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* 6. PROMO / ACTION BANNER ("Serve Players & Earn Commission!") */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F2661] via-[#122D6F] to-[#0B1E4E] border border-blue-400/35 p-3.5 sm:p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-8 top-0 w-32 h-32 rounded-full bg-amber-400/15 blur-2xl"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <GoldTrophyArt className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 drop-shadow-[0_4px_14px_rgba(251,191,36,0.4)]" />
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                  Serve Players &amp; Earn Commission!
                </h3>
                <p className="text-[11px] sm:text-xs text-blue-100/80 mt-0.5 truncate">
                  Earn {stats.commissionRate}% instant reward on every verified order
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab("cash-out")}
              className="shrink-0 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] font-extrabold text-xs sm:text-sm px-4 py-2.5 shadow-[0_4px_14px_rgba(251,191,36,0.38)] cursor-pointer active:scale-95 transition-transform whitespace-nowrap"
            >
              <span>OTP Cash-Out</span>
              <ChevronRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </section>

        {/* 7. HORIZONTAL SWIPEABLE SLIDER (MORE DESK TOOLS & INSIGHTS) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div>
              <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-300/90">
                More Desk Tools &amp; Insights
              </h3>
              <p className="text-[11px] text-slate-400">
                Swipe to explore OTP Desk, Shop Panel, Volume Stats, Activity &amp; Readiness
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlide - 1)}
                disabled={activeSlide === 0}
                aria-label="Previous slide"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-amber-400 hover:text-[#071128] disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide(activeSlide + 1)}
                disabled={activeSlide >= SLIDES_COUNT - 1}
                aria-label="Next slide"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-amber-400 hover:text-[#071128] disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={sliderRef}
            onScroll={handleSliderScroll}
            className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* SLIDE 1: OTP Cash-Out Desk */}
            <button
              type="button"
              onClick={() => onSelectTab("cash-out")}
              className="snap-start shrink-0 w-[86%] sm:w-[340px] group text-left rounded-2xl bg-gradient-to-br from-[#142552] via-[#0D1A3B] to-[#08122B] border border-amber-400/40 hover:border-amber-400 p-5 shadow-lg transition-all cursor-pointer flex flex-col justify-between gap-4 min-h-[192px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] font-bold text-amber-300 bg-amber-400/15 border border-amber-400/35 px-2.5 py-1 rounded-lg">
                  OTP VERIFIED
                </span>
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-white flex items-center justify-between gap-2">
                  <span>OTP Cash-Out Desk</span>
                  <ChevronRight className="w-5 h-5 text-amber-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Verify player 6-digit OTP to disburse cash-outs directly at the counter and earn{" "}
                  {stats.commissionRate}% commission instantly.
                </p>
              </div>
            </button>

            {/* SLIDE 2: Shop Panel & Merchant Products */}
            <button
              type="button"
              onClick={() => onSelectTab("add-product")}
              className="snap-start shrink-0 w-[86%] sm:w-[340px] group text-left rounded-2xl bg-gradient-to-br from-[#112A48] via-[#0B1C3A] to-[#08122B] border border-emerald-400/35 hover:border-emerald-400 p-5 shadow-lg transition-all cursor-pointer flex flex-col justify-between gap-4 min-h-[192px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] font-bold text-emerald-300 bg-emerald-400/15 border border-emerald-400/35 px-2.5 py-1 rounded-lg tabular-nums">
                  {shopPendingBadge} PENDING
                </span>
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-white flex items-center justify-between gap-2">
                  <span>Merchant Shop Panel</span>
                  <ChevronRight className="w-5 h-5 text-emerald-300 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Publish products, manage inventory, and fulfill customer shop orders directly from
                  your Agent Portal.
                </p>
              </div>
            </button>

            {/* SLIDE 3: Desk KPI Metrics */}
            <div className="snap-start shrink-0 w-[88%] sm:w-[360px] rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] border border-blue-400/30 p-5 shadow-lg flex flex-col justify-between gap-3 min-h-[192px]">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Performance Stats</h4>
                <span className="text-[11px] font-mono text-amber-300 font-semibold">
                  {stats.totalOrders} Orders
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-3">
                  <p className="text-[11px] text-slate-400">Cash-In Vol</p>
                  <p className="mt-0.5 text-sm font-bold text-white font-mono tabular-nums truncate">
                    {maskedAmount(stats.totalCashInVolume)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-3">
                  <p className="text-[11px] text-slate-400">Cash-Out Vol</p>
                  <p className="mt-0.5 text-sm font-bold text-sky-300 font-mono tabular-nums truncate">
                    {maskedAmount(stats.totalCashOutVolume)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-3">
                  <p className="text-[11px] text-slate-400">Pending Queue</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-300 font-mono tabular-nums">
                    In {stats.pendingCashIn} · Out {stats.pendingCashOut}
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.05] border border-white/10 p-3">
                  <p className="text-[11px] text-slate-400">Commission</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-400 font-mono tabular-nums truncate">
                    {maskedAmount(stats.totalCommissionEarned)}
                  </p>
                </div>
              </div>
            </div>

            {/* SLIDE 4: Desk Cash Flow */}
            <div className="snap-start shrink-0 w-[88%] sm:w-[360px] rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] border border-blue-400/30 p-5 shadow-lg space-y-3.5 min-h-[192px]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-white">Desk Volume Flow</h4>
                  <p className="text-[11px] text-slate-400">Lifetime processed breakdown</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab("history")}
                  className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  Full History
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Cash-In Volume</span>
                    <span className="font-mono font-bold text-white tabular-nums">
                      {maskedAmount(flowTotals.cashIn)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full"
                      style={{ width: `${flowTotals.cashIn > 0 ? Math.max(4, flowTotals.cashInPct) : 0}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Cash-Out Volume</span>
                    <span className="font-mono font-bold text-sky-300 tabular-nums">
                      {maskedAmount(flowTotals.cashOut)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 rounded-full"
                      style={{ width: `${flowTotals.cashOut > 0 ? Math.max(4, flowTotals.cashOutPct) : 0}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Commission Earned</span>
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      {maskedAmount(flowTotals.commission)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full"
                      style={{
                        width: `${flowTotals.commission > 0 ? Math.max(4, flowTotals.commissionPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SLIDE 5: Recent Desk Activity */}
            <div className="snap-start shrink-0 w-[88%] sm:w-[360px] rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] border border-blue-400/30 p-5 shadow-lg space-y-2.5 min-h-[192px]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-white">Recent Activity</h4>
                  <p className="text-[11px] text-slate-400">Latest counter &amp; wallet updates</p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab("history")}
                  className="text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  See All
                </button>
              </div>

              {history.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  No recent desk activity yet.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {history.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100 truncate">
                          {item.title}
                        </p>
                        <p className="text-[10px] font-mono text-slate-400 truncate">
                          {item.playerUsername ? `@${item.playerUsername} · ` : ""}
                          {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                          item.direction === "credit" ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {item.direction === "credit" ? "+" : "-"}
                        {maskedAmount(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SLIDE 6: Desk Readiness & Sign Out */}
            <div className="snap-start shrink-0 w-[88%] sm:w-[340px] rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] border border-amber-400/30 p-5 shadow-lg flex flex-col justify-between gap-3 min-h-[192px]">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white">Desk Readiness</h4>
                  <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                    {readinessChecklist.percent}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                    style={{ width: `${readinessChecklist.percent}%` }}
                  />
                </div>
                <ul className="space-y-1.5 text-xs">
                  {readinessChecklist.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className={item.done ? "text-slate-300" : "text-white font-medium"}>
                        {item.label}
                      </span>
                      {item.done ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectTab("settings")}
                          className="text-amber-300 font-semibold hover:underline cursor-pointer"
                        >
                          Set
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {/* Slider Pagination Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {Array.from({ length: SLIDES_COUNT }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`Go to desk slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  activeSlide === idx
                    ? "w-6 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
                    : "w-1.5 bg-white/25 hover:bg-white/50"
                }`}
              />
            ))}
          </div>
        </section>

        {/* 8. TWO-COLUMN LIVE ACTION DESK (PENDING REQUESTS + INSTANT PLAYER CASH-IN) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start pt-1">
          {/* Left: Pending Cash-In & Cash-Out Snapshot */}
          <div className="xl:col-span-7 rounded-2xl border border-blue-400/30 bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] overflow-hidden shadow-lg">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Pending Player Requests
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-300/80 mt-0.5">
                  Approve deposits and disburse cash-outs to earn instant commission
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTab("cash-in")}
                className="text-xs font-bold text-amber-300 hover:text-amber-200 hover:underline whitespace-nowrap cursor-pointer"
              >
                View All
              </button>
            </div>

            {pendingCashInList.length === 0 && pendingCashOutList.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-white">
                  All caught up — no pending requests
                </p>
                <p className="text-xs text-slate-300/80 max-w-sm mx-auto">
                  New player Cash-In and Cash-Out orders assigned to @{agent.username} will appear
                  here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {pendingCashInList.map((pay) => (
                  <div
                    key={pay.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-400/15 border border-emerald-400/35 font-bold text-emerald-300">
                          Cash-In
                        </span>
                        <span className="font-bold text-white">@{pay.username}</span>
                        <span className="text-white/30">·</span>
                        <span className="text-amber-300 font-semibold">{pay.gateway}</span>
                        <span className="text-white/30">·</span>
                        <span className="font-mono text-slate-300">{pay.trxId}</span>
                      </div>
                      <p className="mt-1.5 font-mono text-base font-extrabold text-amber-300 tabular-nums">
                        {formatTaka(pay.amount, sym)}
                        <span className="ml-2 text-xs font-normal text-slate-300/80">
                          from {pay.senderNumber}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyOrderId === pay.id}
                        onClick={() => onProcessCashIn(pay, "approve")}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140F] text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyOrderId === pay.id}
                        onClick={() => onProcessCashIn(pay, "reject")}
                        className="min-h-[38px] px-3 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}

                {pendingCashOutList.map((wd) => (
                  <div
                    key={wd.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                        <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/40 font-bold text-amber-300">
                          Cash-Out
                        </span>
                        <span className="font-bold text-white">@{wd.username}</span>
                        <span className="text-white/30">·</span>
                        <span className="text-sky-300 font-semibold">{wd.gateway}</span>
                        <span className="text-white/30">·</span>
                        <span className="font-mono text-slate-300">{wd.targetAccount}</span>
                      </div>
                      <p className="mt-1.5 font-mono text-base font-extrabold text-amber-300 tabular-nums">
                        {formatTaka(wd.amount, sym)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyOrderId === wd.id}
                        onClick={() => onProcessCashOut(wd, "approve")}
                        className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Mark Disbursed
                      </button>
                      <button
                        type="button"
                        disabled={busyOrderId === wd.id}
                        onClick={() => onProcessCashOut(wd, "reject")}
                        className="min-h-[38px] px-3 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Quick Direct Player Cash-In Form */}
          <form
            onSubmit={onSubmitQuickTransfer}
            className="xl:col-span-5 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] p-5 space-y-4 shadow-lg"
          >
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                Instant Player Cash-In
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-300/80 mt-0.5">
                Credit any player wallet from your Float Balance &amp; earn{" "}
                <span className="font-mono font-bold text-emerald-400">
                  {stats.commissionRate}%
                </span>{" "}
                commission immediately.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Player Username, Email or Phone
              </label>
              <input
                type="text"
                required
                value={transferPlayer}
                onChange={(e) => onChangeTransferPlayer(e.target.value)}
                placeholder="e.g. arif_99 or 01711223344"
                className="w-full min-h-[42px] rounded-xl border border-blue-400/30 bg-[#07112B] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  Amount ({sym})
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  step="1"
                  value={transferAmount}
                  onChange={(e) => onChangeTransferAmount(e.target.value)}
                  placeholder="500"
                  className="w-full min-h-[42px] rounded-xl border border-blue-400/30 bg-[#07112B] px-3.5 text-sm font-mono tabular-nums text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  Channel
                </label>
                <select
                  value={transferGateway}
                  onChange={(e) => onChangeTransferGateway(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-blue-400/30 bg-[#07112B] px-3 text-sm text-white focus:outline-none focus:border-amber-400"
                >
                  {agent.channels.map((ch) => (
                    <option key={ch} value={ch} className="bg-[#07112B] text-white">
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Reference Note (Optional)
              </label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => onChangeTransferNote(e.target.value)}
                placeholder="Cash received at counter / TrxID..."
                className="w-full min-h-[42px] rounded-xl border border-blue-400/30 bg-[#07112B] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={transferBusy}
              className="w-full min-h-[44px] rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-[0_4px_16px_rgba(251,191,36,0.35)]"
            >
              <Send className="w-4 h-4 stroke-[2.4]" />
              <span>{transferBusy ? "Processing Transfer..." : "Send Instant Cash-In"}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
