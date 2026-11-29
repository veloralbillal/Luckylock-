import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  History,
  MessageSquare,
  Phone,
  Search,
  Send,
  XCircle,
} from "lucide-react";
import React from "react";
import { formatTaka } from "../LotteryVisuals";
import type { AgentDeskTabTarget } from "./AgentDeskOverview";
import type { PaymentRecord } from "../../types/lottery";

interface AgentCashInTabProps {
  currencySymbol: string;
  commissionRate: number;
  approvedCashInCount: number;
  totalCashInVolume: number;
  cashInCounts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
    pendingValue: number;
  };
  cashInFilter: "all" | "pending" | "approved" | "rejected";
  cashInQuery: string;
  filteredCashIn: PaymentRecord[];
  actionNotes: Record<string, string>;
  busyOrderId: string | null;
  copiedId: string | null;
  onChangeFilter: (filter: "all" | "pending" | "approved" | "rejected") => void;
  onChangeQuery: (query: string) => void;
  onChangeActionNote: (id: string, note: string) => void;
  onCopyTrxId: (id: string, trxId: string) => void;
  onProcessCashIn: (payment: PaymentRecord, action: "approve" | "reject") => void;
  onSelectTab: (tab: AgentDeskTabTarget) => void;
  formatDateTime: (iso?: string | null) => string;
}

export function AgentCashInTab({
  currencySymbol: sym,
  commissionRate,
  approvedCashInCount,
  totalCashInVolume,
  cashInCounts,
  cashInFilter,
  cashInQuery,
  filteredCashIn,
  actionNotes,
  busyOrderId,
  copiedId,
  onChangeFilter,
  onChangeQuery,
  onChangeActionNote,
  onCopyTrxId,
  onProcessCashIn,
  onSelectTab,
  formatDateTime,
}: AgentCashInTabProps) {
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

  const filterOptions = [
    { id: "all", label: "All", count: cashInCounts.all },
    { id: "pending", label: "Pending", count: cashInCounts.pending },
    { id: "approved", label: "Approved", count: cashInCounts.approved },
    { id: "rejected", label: "Rejected", count: cashInCounts.rejected },
  ] as const;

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
        {/* Gold Segmented Desk Navigation Bar */}
        <nav
          aria-label="Agent Desk quick sections"
          className="rounded-full bg-[#0C193B]/95 border border-blue-400/25 p-1 flex items-center shadow-lg overflow-x-auto"
        >
          {segmentedTabs.map((item, idx) => {
            const Icon = item.icon;
            const active = item.id === "cash-in";
            const prevActive = idx > 0 && segmentedTabs[idx - 1].id === "cash-in";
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

        {/* 4-Column Royal Glass KPI Grid */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <div className="rounded-2xl bg-gradient-to-br from-[#17284E] via-[#0B1736] to-[#09122B] border border-amber-400/50 p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <p className="text-[11px] sm:text-xs font-medium text-slate-300">Pending Cash-In</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-amber-400 tabular-nums">
              {cashInCounts.pending}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Awaiting verification</p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-blue-400/35 p-4 shadow-lg">
            <p className="text-[11px] sm:text-xs font-medium text-slate-300">Pending Value</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums truncate">
              {formatTaka(cashInCounts.pendingValue, sym)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">To verify &amp; credit</p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-emerald-400/35 p-4 shadow-lg">
            <p className="text-[11px] sm:text-xs font-medium text-slate-300">Approved Orders</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
              {approvedCashInCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Commission {commissionRate}%</p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] border border-blue-400/35 p-4 shadow-lg">
            <p className="text-[11px] sm:text-xs font-medium text-slate-300">Total Cash-In Vol</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-sky-300 tabular-nums truncate">
              {formatTaka(totalCashInVolume, sym)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Completed deposits</p>
          </div>
        </section>

        {/* Cash-In Queue Royal Glass Card */}
        <section className="rounded-[22px] border border-blue-400/30 bg-gradient-to-br from-[#142552]/95 via-[#0C193B] to-[#08122B] overflow-hidden shadow-[0_12px_34px_rgba(0,0,0,0.42)]">
          {/* Filter Pills & Search Header */}
          <div className="px-4 sm:px-5 py-4 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#07112B] border border-blue-400/25">
              {filterOptions.map((st) => {
                const active = cashInFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onChangeFilter(st.id)}
                    className={`min-h-[34px] px-3 text-xs font-bold rounded-full transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? "bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 text-[#071128] shadow-[0_2px_10px_rgba(251,191,36,0.35)]"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <span>{st.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? "text-[#071128]/80" : "text-slate-400"
                      }`}
                    >
                      {st.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 w-full lg:w-auto">
              <div className="relative flex-1 lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={cashInQuery}
                  onChange={(e) => onChangeQuery(e.target.value)}
                  placeholder="Search TrxID, @username, number..."
                  className="w-full min-h-[40px] rounded-xl border border-blue-400/30 bg-[#07112B] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="button"
                onClick={() => onSelectTab("transfer")}
                className="min-h-[40px] px-4 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_14px_rgba(251,191,36,0.3)] transition-all"
              >
                <Send className="w-3.5 h-3.5 stroke-[2.4]" />
                <span>Direct Cash-In</span>
              </button>
            </div>
          </div>

          {filteredCashIn.length === 0 ? (
            <div className="p-12 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 text-amber-300 flex items-center justify-center mx-auto">
                <ArrowDownLeft className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-white">No Cash-In orders found</p>
              <p className="text-xs text-slate-300/80 max-w-sm mx-auto">
                Adjust your status filter or search query to view assigned player Cash-In deposits.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {filteredCashIn.map((pay) => {
                const estCommission =
                  Math.round(pay.amount * (commissionRate / 100) * 100) / 100;
                const isPending = pay.status === "pending";
                return (
                  <div
                    key={pay.id}
                    className="p-4 sm:p-5 hover:bg-white/[0.03] transition-colors space-y-3.5"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            pay.status === "approved"
                              ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-300"
                              : isPending
                              ? "bg-amber-400/15 border-amber-400/45 text-amber-300"
                              : "bg-rose-500/15 border-rose-400/40 text-rose-300"
                          }`}
                        >
                          <ArrowDownLeft className="w-5 h-5" />
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="font-extrabold text-white text-sm">
                              @{pay.username}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/35 text-sky-200 font-semibold">
                              {pay.gateway}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-bold capitalize ${
                                pay.status === "approved"
                                  ? "text-emerald-400"
                                  : isPending
                                  ? "text-amber-300"
                                  : "text-rose-400"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  pay.status === "approved"
                                    ? "bg-emerald-400"
                                    : isPending
                                    ? "bg-amber-400 animate-pulse"
                                    : "bg-rose-400"
                                }`}
                              />
                              {pay.status}
                            </span>
                            <span className="font-mono text-slate-400 tabular-nums">
                              {formatDateTime(pay.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => onCopyTrxId(pay.id, pay.trxId)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] border border-white/15 hover:border-amber-400/50 px-2.5 py-1 font-mono text-slate-100 cursor-pointer transition-colors"
                            >
                              <span className="text-slate-400 font-sans">TrxID:</span>
                              <span className="font-bold text-amber-300">{pay.trxId}</span>
                              {copiedId === pay.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </button>

                            <span className="inline-flex items-center gap-1.5 font-mono text-slate-300">
                              <Phone className="w-3.5 h-3.5 text-amber-400" />
                              {pay.senderNumber}
                            </span>
                          </div>

                          {pay.verificationNote && (
                            <p className="text-xs text-slate-300/85">
                              Note: {pay.verificationNote}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-6 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-white/10">
                        <div className="text-left lg:text-right">
                          <p className="font-mono text-xl sm:text-2xl font-extrabold text-amber-400 tabular-nums">
                            {formatTaka(pay.amount, sym)}
                          </p>
                          <p className="text-xs font-mono font-semibold text-emerald-400 tabular-nums">
                            +{formatTaka(estCommission, sym)} commission ({commissionRate}%)
                          </p>
                        </div>
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-3 border-t border-white/10">
                        <input
                          type="text"
                          value={actionNotes[pay.id] || ""}
                          onChange={(e) => onChangeActionNote(pay.id, e.target.value)}
                          placeholder="Optional verification note or TrxID confirmation..."
                          className="flex-1 min-h-[40px] rounded-xl border border-blue-400/30 bg-[#07112B] px-3.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyOrderId === pay.id}
                            onClick={() => onProcessCashIn(pay, "approve")}
                            className="flex-1 sm:flex-none min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04140F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Approve &amp; Credit</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyOrderId === pay.id}
                            onClick={() => onProcessCashIn(pay, "reject")}
                            className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Reject</span>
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
