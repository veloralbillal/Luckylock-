import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Download,
  FileText,
  History,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import React from "react";
import { formatTaka } from "../LotteryVisuals";
import type { AgentDeskTabTarget } from "./AgentDeskOverview";
import type { AgentHistoryItem } from "../../types/lottery";

export type AgentHistoryFilter =
  | "all"
  | "cash_in"
  | "cash_out"
  | "direct_transfer"
  | "commission";

function HistoryLedgerArt({ className = "w-24 h-24" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="historyAura" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#818CF8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ledgerCover" x1="30" y1="24" x2="110" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      <circle cx="70" cy="64" r="56" fill="url(#historyAura)" />

      {/* Ledger Book Base */}
      <rect x="36" y="26" width="68" height="88" rx="8" fill="url(#ledgerCover)" stroke="#93C5FD" strokeWidth="1.8" />
      <path d="M50 26V114" stroke="#1E1B4B" strokeWidth="2.5" />
      <rect x="58" y="42" width="36" height="6" rx="2" fill="#FEF08A" />
      <rect x="58" y="58" width="28" height="5" rx="1.5" fill="#E2E8F0" fillOpacity="0.8" />
      <rect x="58" y="72" width="32" height="5" rx="1.5" fill="#E2E8F0" fillOpacity="0.8" />
      <rect x="58" y="86" width="22" height="5" rx="1.5" fill="#34D399" fillOpacity="0.9" />

      {/* Floating Check & Coin */}
      <circle cx="102" cy="40" r="12" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.6" />
      <path d="M97 40L100 43L108 35" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      <circle cx="30" cy="94" r="10" fill="#34D399" stroke="#ECFDF5" strokeWidth="1.5" />
      <path d="M30 89V99M25 94H35" stroke="#064E3B" strokeWidth="2" strokeLinecap="round" />

      {/* Sparkles */}
      <circle cx="106" cy="92" r="2" fill="#38BDF8" />
      <circle cx="28" cy="38" r="1.8" fill="#FACC15" />
    </svg>
  );
}

interface AgentHistoryTabProps {
  currencySymbol: string;
  floatBalance: number;
  totalCashInVolume: number;
  totalCashOutVolume: number;
  totalCommissionEarned: number;
  historyList: AgentHistoryItem[];
  filteredHistory: AgentHistoryItem[];
  historyCounts: {
    all: number;
    cash_in: number;
    cash_out: number;
    direct_transfer: number;
    commission: number;
  };
  historyFilter: AgentHistoryFilter;
  historyQuery: string;
  onChangeHistoryFilter: (filter: AgentHistoryFilter) => void;
  onChangeHistoryQuery: (query: string) => void;
  onExportCsv: () => void;
  onSelectTab: (tab: AgentDeskTabTarget) => void;
  formatDateTime: (iso?: string | null) => string;
}

export function AgentHistoryTab({
  currencySymbol: sym,
  floatBalance,
  totalCashInVolume,
  totalCashOutVolume,
  totalCommissionEarned,
  historyList,
  filteredHistory,
  historyCounts,
  historyFilter,
  historyQuery,
  onChangeHistoryFilter,
  onChangeHistoryQuery,
  onExportCsv,
  onSelectTab,
  formatDateTime,
}: AgentHistoryTabProps) {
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

  const filterButtons: Array<{ id: AgentHistoryFilter; label: string; count: number }> = [
    { id: "all", label: "All Activity", count: historyCounts.all },
    { id: "cash_in", label: "Cash-In", count: historyCounts.cash_in },
    { id: "cash_out", label: "Cash-Out", count: historyCounts.cash_out },
    { id: "direct_transfer", label: "Direct Cash-In", count: historyCounts.direct_transfer },
    { id: "commission", label: "Commissions", count: historyCounts.commission },
  ];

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
            const active = item.id === "history";
            const prevActive = idx > 0 && segmentedTabs[idx - 1].id === "history";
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
          <div className="rounded-[20px] border border-sky-400/60 bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Total Entries</p>
              <FileText className="w-4 h-4 text-sky-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums">
              {historyCounts.all}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">All ledger transactions</p>
          </div>

          <div className="rounded-[20px] border border-emerald-400/55 bg-gradient-to-br from-[#064E3B]/80 via-[#092842]/95 to-[#081533] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Cash-In Volume</p>
              <ArrowDownLeft className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-emerald-300 tabular-nums truncate">
              {formatTaka(totalCashInVolume, sym)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-100/75">
              {historyCounts.cash_in + historyCounts.direct_transfer} credits
            </p>
          </div>

          <div className="rounded-[20px] border border-amber-400/55 bg-gradient-to-br from-[#17284E] via-[#0B1736] to-[#09122B] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Cash-Out Volume</p>
              <ArrowUpRight className="w-4 h-4 text-[#FACC15] shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-[#FACC15] tabular-nums truncate">
              {formatTaka(totalCashOutVolume, sym)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">{historyCounts.cash_out} disbursements</p>
          </div>

          <div className="rounded-[20px] border border-violet-400/55 bg-gradient-to-br from-[#351773]/85 via-[#181759]/95 to-[#091233] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Total Commissions</p>
              <TrendingUp className="w-4 h-4 text-violet-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums truncate">
              {formatTaka(totalCommissionEarned, sym)}
            </p>
            <p className="mt-1 text-[11px] text-indigo-100/75">{historyCounts.commission} earnings</p>
          </div>
        </section>

        {/* Hero Ledger Banner */}
        <section className="relative overflow-hidden rounded-[22px] border border-blue-400/40 bg-gradient-to-r from-[#0E1E54]/95 via-[#13296B]/95 to-[#0B1742]/95 px-4 sm:px-6 py-4 sm:py-5 shadow-[0_12px_36px_rgba(56,189,248,0.15)]">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <div className="shrink-0">
              <HistoryLedgerArt className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-[0_0_22px_rgba(56,189,248,0.35)]" />
            </div>
            <div
              aria-hidden="true"
              className="hidden sm:block w-px self-stretch bg-gradient-to-b from-transparent via-blue-400/45 to-transparent"
            />
            <div className="min-w-0 flex-1 text-center sm:text-left space-y-1.5">
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight leading-snug text-white">
                Unified Desk Ledger &amp;{" "}
                <span className="text-[#38BDF8]">Transaction History</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-2xl">
                Inspect every Cash-In, OTP Cash-Out, Direct Transfer, and Commission credited to your Agent account in real-time. Export ledger data as CSV instantly for auditing.
              </p>
              <div className="pt-1 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Verified Cryptographic Ledger Trail</span>
              </div>
            </div>
          </div>
        </section>

        {/* Main Ledger Table Card (Light-surface workspace below) */}
        <section className="rounded-[22px] bg-[#F8FAFF] text-slate-900 border border-indigo-200/80 shadow-[0_16px_42px_rgba(5,9,41,0.48)] overflow-hidden">
          {/* Toolbar: Filter Pills & Search + CSV Export */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {filterButtons.map((f) => {
                const active = historyFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeHistoryFilter(f.id)}
                    className={`min-h-[36px] px-3 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? "bg-[#0B1740] text-white shadow-md"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? "text-amber-300" : "text-slate-400"
                      }`}
                    >
                      {f.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 w-full xl:w-auto">
              <div className="relative flex-1 xl:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => onChangeHistoryQuery(e.target.value)}
                  placeholder="Search player, TrxID, channel..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>
              <button
                type="button"
                onClick={onExportCsv}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-16 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto">
                <History className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">No ledger records match your filter</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Switch history filter tabs or clear your search query to view all assigned desk transactions.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table Ledger */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-5">Time</th>
                      <th className="py-3 px-4">Type &amp; Description</th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Channel &amp; Ref</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs bg-white">
                    {filteredHistory.map((item) => {
                      const typeLabel =
                        item.type === "cash_in"
                          ? "Cash-In"
                          : item.type === "cash_out"
                          ? item.otpVerified
                            ? "OTP Cash-Out"
                            : "Cash-Out"
                          : item.type === "direct_transfer"
                          ? "Direct Cash-In"
                          : "Commission";

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors align-top">
                          <td className="py-4 px-5 font-mono text-slate-500 whitespace-nowrap tabular-nums text-[11px]">
                            {formatDateTime(item.createdAt)}
                          </td>
                          <td className="py-4 px-4 max-w-xs">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-bold ${
                                  item.type === "commission"
                                    ? "text-emerald-700"
                                    : item.type === "cash_out"
                                    ? "text-amber-700"
                                    : item.type === "direct_transfer"
                                    ? "text-indigo-700"
                                    : "text-slate-900"
                                }`}
                              >
                                {typeLabel}
                              </span>
                              {item.otpVerified && (
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              )}
                            </div>
                            <p className="text-slate-800 font-semibold mt-0.5">{item.title}</p>
                            {item.note && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {item.note}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {item.playerUsername ? `@${item.playerUsername}` : "—"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <p className="font-semibold text-slate-800">{item.gateway || "Desk"}</p>
                            {item.reference && (
                              <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                                {item.reference}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 font-bold capitalize ${
                                item.status === "approved" || item.status === "completed"
                                  ? "text-emerald-700"
                                  : item.status === "pending"
                                  ? "text-amber-600"
                                  : "text-rose-600"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  item.status === "approved" || item.status === "completed"
                                    ? "bg-emerald-500"
                                    : item.status === "pending"
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                                }`}
                              />
                              {item.status}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <span
                              className={`font-mono text-sm font-extrabold tabular-nums ${
                                item.direction === "credit" ? "text-emerald-700" : "text-rose-600"
                              }`}
                            >
                              {item.direction === "credit" ? "+" : "-"}
                              {formatTaka(item.amount, sym)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked History List */}
              <div className="md:hidden divide-y divide-slate-200 bg-white">
                {filteredHistory.map((item) => (
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5 tabular-nums">
                          {formatDateTime(item.createdAt)} · {item.gateway || "Desk"}
                          {item.reference ? ` · ${item.reference}` : ""}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-sm font-extrabold tabular-nums shrink-0 ${
                          item.direction === "credit" ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {item.direction === "credit" ? "+" : "-"}
                        {formatTaka(item.amount, sym)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                      <span className="text-slate-500 truncate">{item.note}</span>
                      <span
                        className={`font-bold capitalize shrink-0 ${
                          item.status === "approved" || item.status === "completed"
                            ? "text-emerald-700"
                            : item.status === "pending"
                            ? "text-amber-600"
                            : "text-rose-600"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
