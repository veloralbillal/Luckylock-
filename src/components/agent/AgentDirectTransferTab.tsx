import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Coins,
  History,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
  User,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import React from "react";
import { formatTaka } from "../LotteryVisuals";
import { UserAvatar } from "../UserAvatar";
import type { AgentDeskTabTarget } from "./AgentDeskOverview";
import type {
  AgentHistoryItem,
  AgentPlayerLookupResult,
} from "../../types/lottery";

function DirectCashInArt({ className = "w-24 h-24" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="directAura" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#FACC15" stopOpacity="0.44" />
          <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="directWalletGrad" x1="28" y1="36" x2="112" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="52%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="directPedestal" x1="26" y1="100" x2="114" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#172554" />
          <stop offset="100%" stopColor="#090F29" />
        </linearGradient>
      </defs>

      <circle cx="70" cy="64" r="56" fill="url(#directAura)" />

      {/* Pedestal rings */}
      <ellipse cx="70" cy="116" rx="44" ry="11" fill="url(#directPedestal)" stroke="#60A5FA" strokeOpacity="0.45" strokeWidth="1.4" />
      <ellipse cx="70" cy="108" rx="34" ry="8.5" fill="#0B173D" stroke="#FBBF24" strokeOpacity="0.7" strokeWidth="1.6" />
      <ellipse cx="70" cy="102" rx="22" ry="5.5" fill="#FBBF24" fillOpacity="0.24" />

      {/* Gold Wallet / Vault */}
      <rect x="34" y="42" width="72" height="50" rx="12" fill="url(#directWalletGrad)" stroke="#FEF08A" strokeWidth="1.8" />
      <path d="M40 42L92 31C96.5 30 100 33 100 37.5V42H40Z" fill="#FDE047" stroke="#FEF9C3" strokeWidth="1.2" />
      <rect x="78" y="57" width="32" height="20" rx="7" fill="#0B173B" stroke="#FDE047" strokeWidth="1.6" />
      <circle cx="88" cy="67" r="3.6" fill="#FACC15" />

      {/* Fast Transfer Coin */}
      <circle cx="54" cy="30" r="11" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.6" />
      <path d="M54 24.5V35.5M49.5 29.5H58.5" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />

      {/* Sparkles */}
      <circle cx="32" cy="34" r="2" fill="#FEF08A" />
      <circle cx="108" cy="38" r="1.8" fill="#7DD3FC" />
      <circle cx="104" cy="96" r="1.6" fill="#FDE047" />
    </svg>
  );
}

interface AgentDirectTransferTabProps {
  currencySymbol: string;
  floatBalance: number;
  commissionRate: number;
  approvedCashInCount: number;
  totalCashInVolume: number;
  agentChannels: string[];
  paymentChannelsFallback: string[];
  transferPlayer: string;
  transferAmount: string;
  transferGateway: string;
  transferNote: string;
  transferBusy: boolean;
  lookupBusy: boolean;
  lookupError: string | null;
  lookedUpPlayer: AgentPlayerLookupResult | null;
  recentDirectTransfers: AgentHistoryItem[];
  onChangeTransferPlayer: (val: string) => void;
  onChangeTransferAmount: (val: string) => void;
  onChangeTransferGateway: (val: string) => void;
  onChangeTransferNote: (val: string) => void;
  onLookupPlayerForTransfer: (explicitQuery?: string) => void;
  onClearPlayer: () => void;
  onSubmitQuickTransfer: (e: React.FormEvent) => void;
  onSelectTab: (tab: AgentDeskTabTarget) => void;
  formatDateTime: (iso?: string | null) => string;
}

export function AgentDirectTransferTab({
  currencySymbol: sym,
  floatBalance,
  commissionRate,
  approvedCashInCount,
  totalCashInVolume,
  agentChannels,
  paymentChannelsFallback,
  transferPlayer,
  transferAmount,
  transferGateway,
  transferNote,
  transferBusy,
  lookupBusy,
  lookupError,
  lookedUpPlayer,
  recentDirectTransfers,
  onChangeTransferPlayer,
  onChangeTransferAmount,
  onChangeTransferGateway,
  onChangeTransferNote,
  onLookupPlayerForTransfer,
  onClearPlayer,
  onSubmitQuickTransfer,
  onSelectTab,
  formatDateTime,
}: AgentDirectTransferTabProps) {
  const segmentedTabs: Array<{
    id: AgentDeskTabTarget;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Desk", icon: BarChart3 },
    { id: "cash-in", label: "Cash-In", icon: ArrowDownLeft },
    { id: "transfer", label: "Direct", icon: Send },
    { id: "cash-out", label: "Cash-Out", icon: ArrowUpRight },
    { id: "inbox", label: "Inbox", icon: MessageSquare },
    { id: "history", label: "History", icon: History },
  ];

  const channelOptions = agentChannels.length > 0 ? agentChannels : paymentChannelsFallback;
  const parsedAmount = Math.max(0, Number(transferAmount) || 0);
  const estCommission = Math.round(parsedAmount * (commissionRate / 100) * 100) / 100;
  const netFloatDeduction = Math.max(0, Math.round((parsedAmount - estCommission) * 100) / 100);
  const exceedsFloat = parsedAmount > floatBalance;
  const canSubmit =
    !transferBusy &&
    transferPlayer.trim().length > 0 &&
    parsedAmount >= 10 &&
    !exceedsFloat;

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -my-6 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 pb-12 min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#040B1F] via-[#081533] to-[#050C22] text-white overflow-x-clip">
      {/* Royal Sapphire & Gold Ambient Light Waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden"
      >
        <div className="absolute -top-24 -left-16 w-80 h-56 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute -top-20 -right-12 w-80 h-56 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="absolute top-14 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/45 to-transparent opacity-60" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto w-full space-y-4 sm:space-y-5">
        {/* Same Gold Segmented Header Bar */}
        <nav
          aria-label="Agent Desk quick sections"
          className="rounded-full bg-[#0C193B]/95 border border-blue-400/25 p-1 flex items-center shadow-lg overflow-x-auto"
        >
          {segmentedTabs.map((item, idx) => {
            const Icon = item.icon;
            const active = item.id === "transfer";
            const prevActive = idx > 0 && segmentedTabs[idx - 1].id === "transfer";
            return (
              <React.Fragment key={item.id}>
                {idx > 0 && !active && !prevActive && (
                  <span aria-hidden="true" className="w-px h-5 bg-white/15 shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex-1 min-w-fit min-h-[40px] px-3 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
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

        {/* 2x2 Vibrant Royal Glass KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <div className="rounded-[20px] border border-amber-400/65 bg-gradient-to-br from-[#17284E] via-[#0B1736] to-[#09122B] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Agent Float</p>
              <Wallet className="w-4 h-4 text-[#FACC15] shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-[#FACC15] tabular-nums truncate">
              {formatTaka(floatBalance, sym)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Available for instant send</p>
          </div>

          <div className="rounded-[20px] border border-emerald-400/50 bg-gradient-to-br from-[#064E3B]/80 via-[#092842]/95 to-[#081533] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Agent Commission</p>
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-emerald-300 tabular-nums">
              +{commissionRate}%
            </p>
            <p className="mt-1 text-[11px] text-emerald-100/75">Auto-credited instantly</p>
          </div>

          <div className="rounded-[20px] border border-sky-400/50 bg-gradient-to-br from-[#0B3770]/85 via-[#09214D]/95 to-[#071230] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Cash-In Volume</p>
              <Coins className="w-4 h-4 text-sky-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums truncate">
              {formatTaka(totalCashInVolume, sym)}
            </p>
            <p className="mt-1 text-[11px] text-sky-100/75">{approvedCashInCount} completed orders</p>
          </div>

          <div className="rounded-[20px] border border-violet-400/50 bg-gradient-to-br from-[#351773]/85 via-[#181759]/95 to-[#091233] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Direct Sends</p>
              <Send className="w-4 h-4 text-violet-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums">
              {recentDirectTransfers.length}
            </p>
            <p className="mt-1 text-[11px] text-indigo-100/75">Counter wallet credits</p>
          </div>
        </section>

        {/* Hero Desk Banner */}
        <section className="relative overflow-hidden rounded-[22px] border border-amber-400/50 bg-gradient-to-r from-[#0E1E54]/95 via-[#13296B]/95 to-[#0B1742]/95 px-4 sm:px-6 py-4 sm:py-5 shadow-[0_12px_36px_rgba(250,204,21,0.12)]">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <div className="shrink-0">
              <DirectCashInArt className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-[0_0_22px_rgba(250,204,21,0.32)]" />
            </div>
            <div
              aria-hidden="true"
              className="hidden sm:block w-px self-stretch bg-gradient-to-b from-transparent via-amber-400/45 to-transparent"
            />
            <div className="min-w-0 flex-1 text-center sm:text-left space-y-1.5">
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight leading-snug text-white">
                Instant Direct Player{" "}
                <span className="text-[#FACC15]">Cash-In Desk</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-2xl">
                Verify player username or phone to check their live balance, then transfer directly from your Agent Float. Player wallet and your{" "}
                <span className="text-[#FACC15] font-semibold font-mono">{commissionRate}%</span>{" "}
                commission update instantaneously.
              </p>
              <div className="pt-1 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Zero Delay · Instant Float Settlement</span>
              </div>
            </div>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* LEFT: Step 1 · Verify Player Account */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_14px_34px_rgba(5,9,41,0.45)] p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="w-1 h-8 rounded-full bg-gradient-to-b from-amber-400 to-indigo-600 shrink-0 mt-0.5"
                />
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B1740]">
                    Step 1 · Verify Player Account
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Search player username, email, or phone before sending float balance.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onLookupPlayerForTransfer();
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={transferPlayer}
                    onChange={(e) => onChangeTransferPlayer(e.target.value)}
                    placeholder="e.g. arif_99 or 01711..."
                    className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupBusy || !transferPlayer.trim()}
                  className="h-11 px-4 rounded-xl bg-gradient-to-r from-[#2738B8] to-[#5B21B6] hover:from-[#1D2D9E] hover:to-[#4C1D95] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-md transition-all disabled:opacity-50"
                >
                  <Search className="w-4 h-4" />
                  {lookupBusy ? "Checking..." : "Fetch User"}
                </button>
              </form>

              {lookupError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookedUpPlayer ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        src={lookedUpPlayer.avatarUrl}
                        name={lookedUpPlayer.fullName}
                        size="md"
                        className="w-11 h-11 border border-emerald-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {lookedUpPlayer.fullName}
                        </p>
                        <p className="text-xs font-mono text-slate-600 truncate">
                          @{lookedUpPlayer.username}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {lookedUpPlayer.phone || "No phone"}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold capitalize shrink-0 ${
                        lookedUpPlayer.status === "active"
                          ? "text-emerald-700"
                          : "text-rose-600"
                      }`}
                    >
                      {lookedUpPlayer.status}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white border border-emerald-200/80 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">Live Wallet Balance</p>
                      <p className="mt-0.5 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
                        {formatTaka(lookedUpPlayer.balance, sym)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLookupPlayerForTransfer(lookedUpPlayer.username)}
                        disabled={lookupBusy}
                        title="Refresh Player Balance"
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 ${lookupBusy ? "animate-spin" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={onClearPlayer}
                        title="Clear Selection"
                        className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:text-rose-600 text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 p-5 text-center space-y-1.5">
                  <UserCheck className="w-6 h-6 text-indigo-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-800">
                    Verify player profile before sending
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Enter username (for example{" "}
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTransferPlayer("arif_99");
                        onLookupPlayerForTransfer("arif_99");
                      }}
                      className="font-mono font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      arif_99
                    </button>
                    ) to preview full name and balance.
                  </p>
                </div>
              )}
            </div>

            {/* Recent Direct Transfers Mini-Log */}
            <div className="rounded-[22px] border border-blue-400/25 bg-[#0C193B]/90 p-4 space-y-3 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Recent Direct Cash-Ins
                </h4>
                <button
                  type="button"
                  onClick={() => onSelectTab("history")}
                  className="text-[11px] font-semibold text-sky-300 hover:text-white cursor-pointer"
                >
                  View Full History
                </button>
              </div>
              {recentDirectTransfers.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  No direct float transfers logged yet in this portal session.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {recentDirectTransfers.slice(0, 3).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {item.playerUsername ? `@${item.playerUsername}` : item.title}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono truncate tabular-nums">
                          {item.gateway || "Desk"} · {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-300 tabular-nums shrink-0">
                        {formatTaka(item.amount, sym)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Step 2 · Amount & Authorization */}
          <form
            onSubmit={onSubmitQuickTransfer}
            className="lg:col-span-7 rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_14px_34px_rgba(5,9,41,0.45)] p-4 sm:p-6 space-y-5"
          >
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="w-1 h-8 rounded-full bg-gradient-to-b from-amber-400 to-indigo-600 shrink-0 mt-0.5"
              />
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#0B1740]">
                  Step 2 · Amount &amp; Instant Wallet Credit
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send funds directly from your Agent Float ({formatTaka(floatBalance, sym)}) to the player&apos;s main wallet.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Cash-In Amount ({sym})
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-slate-400">
                    {sym}
                  </span>
                  <input
                    type="number"
                    required
                    min={10}
                    max={200000}
                    step="1"
                    value={transferAmount}
                    onChange={(e) => onChangeTransferAmount(e.target.value)}
                    placeholder="1000"
                    className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-9 pr-3 font-mono text-base font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[500, 1000, 2000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={floatBalance < preset}
                      onClick={() => onChangeTransferAmount(String(preset))}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-xs font-mono font-bold text-slate-700 cursor-pointer disabled:opacity-40"
                    >
                      {sym}
                      {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Collection Channel
                </label>
                <select
                  value={transferGateway}
                  onChange={(e) => onChangeTransferGateway(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                >
                  {channelOptions.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  Channel where the player paid cash or mobile money.
                </p>
              </div>
            </div>

            {/* Live Transfer Math Strip */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-4 py-3.5 grid grid-cols-3 divide-x divide-indigo-200/80 text-center text-xs">
              <div className="pr-2">
                <p className="text-slate-500 font-medium">Player Receives</p>
                <p className="font-mono text-sm sm:text-base font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                  +{formatTaka(parsedAmount, sym)}
                </p>
              </div>
              <div className="px-2">
                <p className="text-slate-500 font-medium">Commission (+{commissionRate}%)</p>
                <p className="font-mono text-sm sm:text-base font-extrabold text-indigo-700 mt-0.5 tabular-nums">
                  +{formatTaka(estCommission, sym)}
                </p>
              </div>
              <div className="pl-2">
                <p className="text-slate-500 font-medium">Net Float Used</p>
                <p className="font-mono text-sm sm:text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  -{formatTaka(netFloatDeduction, sym)}
                </p>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Counter Note / Reference (Optional)
              </label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => onChangeTransferNote(e.target.value)}
                placeholder="e.g. Counter cash received · Ref #1024"
                className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
            </div>

            {exceedsFloat && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>
                  Amount exceeds your available Agent Float ({formatTaka(floatBalance, sym)}).
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_22px_rgba(251,191,36,0.35)] disabled:opacity-45 disabled:cursor-not-allowed transition-all"
            >
              {transferBusy ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Crediting Player Wallet...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 stroke-[2.4]" />
                  <span>
                    {lookedUpPlayer
                      ? `Confirm Cash-In ${formatTaka(parsedAmount, sym)} to @${lookedUpPlayer.username}`
                      : `Credit Player Wallet ${parsedAmount >= 10 ? formatTaka(parsedAmount, sym) : ""}`}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
