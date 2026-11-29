import {
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Hourglass,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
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
import type {
  AgentPlayerLookupResult,
  WithdrawalRecord,
} from "../../types/lottery";

function OtpShieldPedestalArt({ className = "w-28 h-28" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="otpAura" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.48" />
          <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="otpShieldFill" x1="42" y1="20" x2="98" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="otpRingCyan" x1="22" y1="96" x2="118" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient id="otpBaseFill" x1="26" y1="100" x2="114" y2="130" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      <circle cx="70" cy="64" r="56" fill="url(#otpAura)" />

      {/* Pedestal rings */}
      <ellipse cx="70" cy="118" rx="46" ry="13" fill="url(#otpBaseFill)" stroke="#7C3AED" strokeOpacity="0.7" strokeWidth="1.6" />
      <ellipse cx="70" cy="111" rx="38" ry="10.5" fill="#0B1437" stroke="#38BDF8" strokeOpacity="0.8" strokeWidth="1.6" />
      <ellipse cx="70" cy="103" rx="28" ry="7.8" fill="#064E3B" stroke="url(#otpRingCyan)" strokeWidth="2" />
      <ellipse cx="70" cy="102" rx="18" ry="4.8" fill="#34D399" fillOpacity="0.45" />

      {/* Upward holographic beam */}
      <path
        d="M46 100L54 64H86L94 100H46Z"
        fill="#34D399"
        fillOpacity="0.12"
      />

      {/* Glowing Shield */}
      <path
        d="M70 20L100 32.5V56.5C100 75 87.2 89.2 70 95C52.8 89.2 40 75 40 56.5V32.5L70 20Z"
        fill="url(#otpShieldFill)"
        stroke="#A7F3D0"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M70 25.5L94.5 35.8V56C94.5 71.4 84 83.2 70 88.4C56 83.2 45.5 71.4 45.5 56V35.8L70 25.5Z"
        fill="#059669"
        fillOpacity="0.35"
        stroke="#ECFDF5"
        strokeOpacity="0.35"
        strokeWidth="1"
      />

      {/* Crisp White Checkmark */}
      <path
        d="M56.5 56.5L65.5 65.5L84.5 46.5"
        stroke="#FFFFFF"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sparkles */}
      <circle cx="44" cy="84" r="1.8" fill="#6EE7B7" />
      <circle cx="98" cy="82" r="1.5" fill="#67E8F9" />
      <circle cx="88" cy="24" r="1.8" fill="#A7F3D0" />
    </svg>
  );
}

interface AgentCashOutTabProps {
  currencySymbol: string;
  floatBalance: number;
  commissionRate: number;
  approvedCashOutCount: number;
  totalCashOutVolume: number;
  cashOutCounts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
    pendingValue: number;
  };
  agentChannels: string[];
  paymentChannelsFallback: string[];
  lookupInput: string;
  lookupBusy: boolean;
  lookupError: string | null;
  lookedUpPlayer: AgentPlayerLookupResult | null;
  otpCashOutAmount: string;
  otpCashOutGateway: string;
  otpCashOutCode: string;
  otpCashOutNote: string;
  sendingOtp: boolean;
  otpCountdownSec: number;
  executingOtpCashOut: boolean;
  parsedOtpAmount: number;
  estOtpCommission: number;
  estAgentCredit: number;
  otpDigitsCount: number;
  canSubmitOtpCashOut: boolean;
  lastOtpReceipt: {
    withdrawalId: string;
    playerUsername: string;
    amount: number;
    commission: number;
    playerNewBalance: number;
    agentNewBalance: number;
  } | null;
  cashOutFilter: "all" | "pending" | "approved" | "rejected";
  cashOutQuery: string;
  filteredCashOut: WithdrawalRecord[];
  actionNotes: Record<string, string>;
  busyOrderId: string | null;
  copiedId: string | null;
  onChangeLookupInput: (val: string) => void;
  onLookupPlayer: (explicitQuery?: string) => void;
  onClearPlayer: () => void;
  onChangeOtpAmount: (val: string) => void;
  onChangeOtpGateway: (val: string) => void;
  onChangeOtpCode: (val: string) => void;
  onChangeOtpNote: (val: string) => void;
  onRequestOtp: () => void;
  onExecuteOtpCashOut: (e: React.FormEvent) => void;
  onChangeFilter: (filter: "all" | "pending" | "approved" | "rejected") => void;
  onChangeQuery: (query: string) => void;
  onChangeActionNote: (id: string, note: string) => void;
  onCopyAccount: (id: string, account: string) => void;
  onProcessCashOut: (wd: WithdrawalRecord, action: "approve" | "reject") => void;
  formatDateTime: (iso?: string | null) => string;
}

export function AgentCashOutTab({
  currencySymbol: sym,
  floatBalance,
  commissionRate,
  approvedCashOutCount,
  totalCashOutVolume,
  cashOutCounts,
  agentChannels,
  paymentChannelsFallback,
  lookupInput,
  lookupBusy,
  lookupError,
  lookedUpPlayer,
  otpCashOutAmount,
  otpCashOutGateway,
  otpCashOutCode,
  otpCashOutNote,
  sendingOtp,
  otpCountdownSec,
  executingOtpCashOut,
  parsedOtpAmount,
  estOtpCommission,
  estAgentCredit,
  otpDigitsCount,
  canSubmitOtpCashOut,
  lastOtpReceipt,
  cashOutFilter,
  cashOutQuery,
  filteredCashOut,
  actionNotes,
  busyOrderId,
  copiedId,
  onChangeLookupInput,
  onLookupPlayer,
  onClearPlayer,
  onChangeOtpAmount,
  onChangeOtpGateway,
  onChangeOtpCode,
  onChangeOtpNote,
  onRequestOtp,
  onExecuteOtpCashOut,
  onChangeFilter,
  onChangeQuery,
  onChangeActionNote,
  onCopyAccount,
  onProcessCashOut,
  formatDateTime,
}: AgentCashOutTabProps) {
  const channelOptions = agentChannels.length > 0 ? agentChannels : paymentChannelsFallback;

  const filterOptions = [
    { id: "all", label: "All", count: cashOutCounts.all },
    { id: "pending", label: "Pending", count: cashOutCounts.pending },
    { id: "approved", label: "Approved", count: cashOutCounts.approved },
    { id: "rejected", label: "Rejected", count: cashOutCounts.rejected },
  ] as const;

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:-mx-8 -my-6 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 pb-12 min-h-[calc(100vh-4rem)] bg-gradient-to-b from-[#050929] via-[#0B1248] to-[#050826] text-white overflow-x-clip">
      {/* Cosmic Blue & Violet Ambient Aurora */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-96 overflow-hidden"
      >
        <div className="absolute -top-24 -left-20 w-80 h-64 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="absolute -top-20 -right-16 w-80 h-64 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="absolute top-32 left-1/3 w-96 h-48 rounded-full bg-indigo-500/15 blur-3xl" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto w-full space-y-4 sm:space-y-5">
        {/* 1. 2x2 VIBRANT NEON-GLASS KPI CARDS */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4">
          {/* Card 1: Your Agent Balance (Emerald/Teal Neon) */}
          <div className="rounded-[22px] border border-emerald-400/75 bg-gradient-to-br from-[#065240]/90 via-[#072B47]/95 to-[#06183D]/95 shadow-[0_0_24px_rgba(16,185,129,0.24)] p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#062E2C] border border-emerald-400/65 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(16,185,129,0.28)]">
                <Wallet className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 truncate">
                  Your Agent Balance
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-[#FACC15] tabular-nums truncate">
                  {formatTaka(floatBalance, sym)}
                </p>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center gap-1.5 text-[11px] sm:text-xs text-emerald-100/90">
              <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">OTP Cash-Outs credit here</span>
            </div>
          </div>

          {/* Card 2: Pending Queue (Royal Purple Neon) */}
          <div className="rounded-[22px] border border-violet-400/75 bg-gradient-to-br from-[#431886]/90 via-[#22156F]/95 to-[#0E134A]/95 shadow-[0_0_24px_rgba(139,92,246,0.25)] p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-violet-700/40 border border-violet-300/65 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(167,139,250,0.3)]">
                <Hourglass className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 truncate">
                  Pending Queue
                </p>
                <p className="mt-0.5 font-mono text-xl sm:text-2xl font-extrabold text-[#FACC15] tabular-nums">
                  {cashOutCounts.pending}
                </p>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-center sm:justify-start gap-1.5 text-[11px] sm:text-xs text-indigo-100/90 tabular-nums">
              <span>Value</span>
              <span className="font-mono font-extrabold text-[#FACC15]">
                {formatTaka(cashOutCounts.pendingValue, sym)}
              </span>
            </div>
          </div>

          {/* Card 3: Completed Cash-Outs (Electric Blue Neon) */}
          <div className="rounded-[22px] border border-sky-400/75 bg-gradient-to-br from-[#0369A1]/85 via-[#093280]/95 to-[#08174A]/95 shadow-[0_0_24px_rgba(56,189,248,0.24)] p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-sky-500/25 border border-cyan-300/65 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(56,189,248,0.3)]">
                <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 truncate">
                  Completed Cash-Outs
                </p>
                <p className="mt-0.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                  {approvedCashOutCount}
                </p>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center gap-1.5 text-[11px] sm:text-xs text-sky-100/90">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">+{commissionRate}% agent commission</span>
            </div>
          </div>

          {/* Card 4: Cash-Out Volume (Amber/Gold Neon) */}
          <div className="rounded-[22px] border border-amber-400/75 bg-gradient-to-br from-[#7A540E]/90 via-[#422819]/95 to-[#151540]/95 shadow-[0_0_24px_rgba(250,204,21,0.22)] p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-500/25 border border-amber-300/65 flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(250,204,21,0.28)]">
                <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-white/95 truncate">
                  Cash-Out Volume
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-[#FACC15] tabular-nums truncate">
                  {formatTaka(totalCashOutVolume, sym)}
                </p>
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center gap-1.5 text-[11px] sm:text-xs text-amber-100/90">
              <Coins className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
              <span className="truncate">Total disbursed</span>
            </div>
          </div>
        </section>

        {/* 2. HERO BANNER: OTP-VERIFIED DIRECT PLAYER CASH-OUT DESK */}
        <section className="relative overflow-hidden rounded-[24px] border border-cyan-400/65 bg-gradient-to-r from-[#1A0D68]/95 via-[#0E166A]/95 to-[#09216B]/95 shadow-[0_0_38px_rgba(56,189,248,0.25),inset_0_0_20px_rgba(99,102,241,0.2)] p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <div className="shrink-0">
              <OtpShieldPedestalArt className="w-28 h-28 sm:w-32 sm:h-32 drop-shadow-[0_10px_24px_rgba(16,185,129,0.35)]" />
            </div>

            <div className="hidden sm:block w-px self-stretch bg-white/15 shrink-0" />

            <div className="min-w-0 flex-1 text-center sm:text-left space-y-2">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug">
                <span className="text-white">OTP-Verified Direct Player </span>
                <span className="text-[#FACC15]">Cash-Out Desk</span>
              </h2>
              <p className="text-xs sm:text-[13px] text-indigo-100/85 leading-relaxed">
                Search player by username to check live balance. A valid 6-digit Player OTP is
                strictly required — deducted amount + commission credits directly to your Agent
                account.
              </p>
              <div className="pt-0.5 inline-flex items-center gap-2 text-xs font-extrabold text-emerald-400">
                <Lock className="w-4 h-4 shrink-0" />
                <span>OTP Mandatory</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. STEP 1 & STEP 2 CRISP WHITE WORKSPACE CARDS */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* STEP 1 · SEARCH PLAYER ACCOUNT */}
          <div className="xl:col-span-5 rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_14px_34px_rgba(2,6,23,0.42)] p-4 sm:p-5 space-y-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="w-1 h-5 rounded-full bg-violet-600 shrink-0" />
                <h3 className="text-xs sm:text-sm font-extrabold text-[#141A4E] uppercase tracking-wide">
                  Step 1 · Search Player Account
                </h3>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Enter player username to inspect their verified name &amp; available balance.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onLookupPlayer();
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => onChangeLookupInput(e.target.value)}
                  placeholder="Enter username..."
                  className="w-full min-h-[44px] rounded-xl border border-indigo-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-600 shadow-2xs"
                />
              </div>
              <button
                type="submit"
                disabled={lookupBusy}
                className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#1A1D75] to-[#461A96] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all disabled:opacity-50 shadow-[0_4px_14px_rgba(70,26,150,0.3)]"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookupBusy ? "Searching..." : "Check Player"}</span>
              </button>
            </form>

            {lookupError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 font-medium">
                {lookupError}
              </div>
            )}

            {lookedUpPlayer ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      src={lookedUpPlayer.avatarUrl}
                      name={lookedUpPlayer.fullName}
                      size="md"
                      className="w-12 h-12 border border-emerald-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-slate-900 truncate">
                        {lookedUpPlayer.fullName}
                      </p>
                      <p className="text-xs font-mono text-slate-600 truncate">
                        @{lookedUpPlayer.username}
                      </p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        {lookedUpPlayer.phone || "No phone"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold capitalize shrink-0 ${
                      lookedUpPlayer.status === "active"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-rose-100 text-rose-600"
                    }`}
                  >
                    {lookedUpPlayer.status}
                  </span>
                </div>

                <div className="rounded-xl bg-white border border-emerald-200/80 px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">
                      Player Available Balance
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatTaka(lookedUpPlayer.balance, sym)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLookupPlayer(lookedUpPlayer.username)}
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
              <div className="rounded-2xl border border-dashed border-indigo-200 bg-white/80 p-5 text-center space-y-1.5">
                <UserCheck className="w-7 h-7 text-indigo-400 mx-auto" />
                <p className="text-xs font-bold text-slate-800">No player selected yet</p>
                <p className="text-xs text-slate-500">
                  Search by username (e.g.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLookupInput("arif_99");
                      onLookupPlayer("arif_99");
                    }}
                    className="font-mono font-bold text-violet-700 hover:underline cursor-pointer"
                  >
                    arif_99
                  </button>
                  ) to view their live name &amp; balance.
                </p>
              </div>
            )}

            {lastOtpReceipt && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Cash-Out Completed
                  </span>
                  <span className="font-mono text-[11px] text-emerald-700">
                    {lastOtpReceipt.withdrawalId}
                  </span>
                </div>
                <p className="text-emerald-800">
                  Deducted{" "}
                  <span className="font-mono font-bold">
                    {formatTaka(lastOtpReceipt.amount, sym)}
                  </span>{" "}
                  from @{lastOtpReceipt.playerUsername} (Remaining:{" "}
                  <span className="font-mono font-semibold">
                    {formatTaka(lastOtpReceipt.playerNewBalance, sym)}
                  </span>
                  ).
                </p>
                <p className="text-emerald-800">
                  Added to your Agent Account (+
                  <span className="font-mono font-semibold">
                    {formatTaka(lastOtpReceipt.commission, sym)}
                  </span>{" "}
                  commission). New Agent Balance:{" "}
                  <span className="font-mono font-bold">
                    {formatTaka(lastOtpReceipt.agentNewBalance, sym)}
                  </span>
                  .
                </p>
              </div>
            )}
          </div>

          {/* STEP 2 · AMOUNT & PLAYER OTP VERIFICATION */}
          <form
            onSubmit={onExecuteOtpCashOut}
            className="xl:col-span-7 rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_14px_34px_rgba(2,6,23,0.42)] p-4 sm:p-5 space-y-4"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="w-1 h-5 rounded-full bg-violet-600 shrink-0" />
                <h3 className="text-xs sm:text-sm font-extrabold text-[#141A4E] uppercase tracking-wide">
                  Step 2 · Amount &amp; Player OTP Verification
                </h3>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Cash-Out cannot proceed without the player&apos;s valid 6-digit OTP.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cash-Out Amount ({sym})
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  step="1"
                  disabled={!lookedUpPlayer}
                  value={otpCashOutAmount}
                  onChange={(e) => onChangeOtpAmount(e.target.value)}
                  placeholder="Enter amount to cash out"
                  className="w-full min-h-[42px] rounded-xl border border-indigo-200 bg-white px-3.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600 disabled:bg-slate-100 disabled:text-slate-400"
                />
                {lookedUpPlayer && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {[100, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={lookedUpPlayer.balance < preset}
                        onClick={() => onChangeOtpAmount(String(preset))}
                        className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-[11px] font-mono font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
                      >
                        {sym}
                        {preset}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={lookedUpPlayer.balance < 10}
                      onClick={() =>
                        onChangeOtpAmount(String(Math.floor(lookedUpPlayer.balance)))
                      }
                      className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800 cursor-pointer disabled:opacity-40"
                    >
                      Max ({formatTaka(Math.floor(lookedUpPlayer.balance), sym)})
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payout Channel
                </label>
                <select
                  value={otpCashOutGateway}
                  onChange={(e) => onChangeOtpGateway(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-indigo-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
                >
                  {channelOptions.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Transfer Breakdown */}
            <div className="grid grid-cols-3 divide-x divide-indigo-100 rounded-xl border border-indigo-200/80 bg-white text-center shadow-2xs">
              <div className="p-3">
                <p className="text-[11px] text-slate-500">User Deduction</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-rose-600 tabular-nums">
                  -{formatTaka(parsedOtpAmount, sym)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">
                  Commission ({commissionRate}%)
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                  +{formatTaka(estOtpCommission, sym)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">Added to Agent</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#141A4E] tabular-nums">
                  +{formatTaka(estAgentCredit, sym)}
                </p>
              </div>
            </div>

            {/* OTP Request & Mandatory 6-Digit Entry */}
            <div className="rounded-xl border border-indigo-200/80 bg-white p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-violet-600" />
                    6-Digit Player Verification OTP (Required)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Send a 5-min OTP to player&apos;s notifications/email, or enter their live 30s
                    OTP from Profile → OTP Security.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    sendingOtp ||
                    !lookedUpPlayer ||
                    parsedOtpAmount < 10 ||
                    parsedOtpAmount > (lookedUpPlayer?.balance ?? 0)
                  }
                  onClick={onRequestOtp}
                  className="min-h-[38px] px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-45"
                >
                  {sendingOtp
                    ? "Sending OTP..."
                    : otpCountdownSec > 0
                    ? `Resend OTP (${Math.floor(otpCountdownSec / 60)}:${String(
                        otpCountdownSec % 60
                      ).padStart(2, "0")})`
                    : "Send OTP to Player"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  disabled={!lookedUpPlayer}
                  value={otpCashOutCode}
                  onChange={(e) => onChangeOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit User OTP"
                  className="w-full min-h-[44px] rounded-xl border border-indigo-200 bg-slate-50/70 px-3.5 text-base font-mono font-bold tracking-[0.25em] text-slate-900 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal focus:outline-none focus:bg-white focus:border-violet-600 disabled:opacity-50"
                />
                <input
                  type="text"
                  disabled={!lookedUpPlayer}
                  value={otpCashOutNote}
                  onChange={(e) => onChangeOtpNote(e.target.value)}
                  placeholder="Optional counter note / ref..."
                  className="w-full min-h-[44px] rounded-xl border border-indigo-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:border-violet-600 disabled:opacity-50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSubmitOtpCashOut}
              className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#1A1D75] via-[#341A8B] to-[#5B21B6] hover:brightness-110 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-[0_6px_20px_rgba(76,29,149,0.35)]"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              {executingOtpCashOut
                ? "Verifying OTP & Processing Cash-Out..."
                : otpDigitsCount < 6
                ? "Enter 6-Digit User OTP to Enable Cash-Out"
                : `Confirm Cash-Out (${formatTaka(parsedOtpAmount, sym)})`}
            </button>
          </form>
        </div>

        {/* 4. ASSIGNED PLAYER CASH-OUT QUEUE */}
        <section className="rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_14px_34px_rgba(2,6,23,0.42)] overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-indigo-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="w-1 h-5 rounded-full bg-violet-600 shrink-0" />
                <h3 className="text-xs sm:text-sm font-extrabold text-[#141A4E] uppercase tracking-wide">
                  Assigned Cash-Out Requests Queue
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Standard cash-out requests submitted by players to your Agent Desk
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-indigo-100/70 rounded-full">
                {filterOptions.map((st) => {
                  const active = cashOutFilter === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onChangeFilter(st.id)}
                      className={`min-h-[32px] px-3 text-xs font-bold rounded-full transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                        active
                          ? "bg-[#1A1D75] text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <span>{st.label}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active ? "text-amber-300" : "text-slate-400"
                        }`}
                      >
                        {st.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={cashOutQuery}
                  onChange={(e) => onChangeQuery(e.target.value)}
                  placeholder="Search @username, account..."
                  className="w-full min-h-[38px] rounded-xl border border-indigo-200 bg-white pl-9 pr-3 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
                />
              </div>
            </div>
          </div>

          {filteredCashOut.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <ArrowUpRight className="w-8 h-8 text-indigo-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                No Cash-Out records match your filter
              </p>
              <p className="text-xs text-slate-500">
                Use the OTP-Verified Cash-Out Desk above for instant counter cash-outs.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-indigo-100">
              {filteredCashOut.map((wd) => {
                const estCommission =
                  Math.round(wd.amount * (commissionRate / 100) * 100) / 100;
                const isPending = wd.status === "pending";
                const isOtpDirect =
                  wd.id.startsWith("wd_otp_") || (wd.adminNote || "").includes("OTP");
                return (
                  <div
                    key={wd.id}
                    className="p-4 sm:p-5 hover:bg-indigo-50/40 transition-colors space-y-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            wd.status === "approved"
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                              : isPending
                              ? "bg-amber-50 border-amber-200 text-amber-700"
                              : "bg-rose-50 border-rose-200 text-rose-700"
                          }`}
                        >
                          {isOtpDirect ? (
                            <ShieldCheck className="w-5 h-5" />
                          ) : (
                            <ArrowUpRight className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="font-bold text-slate-900 text-sm">
                              @{wd.username}
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="font-semibold text-indigo-800">{wd.gateway}</span>
                            {isOtpDirect && (
                              <>
                                <span className="text-slate-300">|</span>
                                <span className="font-semibold text-emerald-700">OTP Verified</span>
                              </>
                            )}
                            <span className="text-slate-300">|</span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold capitalize ${
                                wd.status === "approved"
                                  ? "text-emerald-700"
                                  : isPending
                                  ? "text-amber-600"
                                  : "text-rose-600"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  wd.status === "approved"
                                    ? "bg-emerald-500"
                                    : isPending
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                                }`}
                              />
                              {wd.status}
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="font-mono text-slate-500 tabular-nums">
                              {formatDateTime(wd.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <button
                              type="button"
                              onClick={() => onCopyAccount(wd.id, wd.targetAccount)}
                              className="inline-flex items-center gap-1.5 font-mono text-slate-800 hover:text-violet-700 cursor-pointer"
                            >
                              <span className="text-slate-400 font-sans">Account:</span>
                              <span className="font-semibold">{wd.targetAccount}</span>
                              {copiedId === wd.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </button>
                            {wd.adminNote && <span className="text-slate-500">{wd.adminNote}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="text-left lg:text-right shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-indigo-100">
                        <p className="font-mono text-xl font-extrabold text-[#141A4E] tabular-nums">
                          {formatTaka(wd.amount, sym)}
                        </p>
                        <p className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                          +{formatTaka(estCommission, sym)} commission
                        </p>
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-3 border-t border-indigo-100">
                        <input
                          type="text"
                          value={actionNotes[wd.id] || ""}
                          onChange={(e) => onChangeActionNote(wd.id, e.target.value)}
                          placeholder="Payout TrxID or decline reason..."
                          className="flex-1 min-h-[40px] rounded-xl border border-indigo-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyOrderId === wd.id}
                            onClick={() => onProcessCashOut(wd, "approve")}
                            className="flex-1 sm:flex-none min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#1A1D75] to-[#461A96] hover:brightness-110 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                            <span>Mark Disbursed</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyOrderId === wd.id}
                            onClick={() => onProcessCashOut(wd, "reject")}
                            className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Decline &amp; Refund</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
