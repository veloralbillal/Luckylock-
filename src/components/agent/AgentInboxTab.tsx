import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  History,
  Inbox,
  KeyRound,
  Mail,
  MessageSquare,
  Search,
  Send,
  Wallet,
} from "lucide-react";
import React, { useEffect, useRef } from "react";
import { formatTaka } from "../LotteryVisuals";
import { UserAvatar } from "../UserAvatar";
import type { AgentDeskTabTarget } from "./AgentDeskOverview";
import type { AgentInboxThread } from "../../types/lottery";

interface AgentInboxTabProps {
  currencySymbol: string;
  floatBalance: number;
  threads: AgentInboxThread[];
  filteredThreads: AgentInboxThread[];
  activeThread: AgentInboxThread | null;
  unreadMessagesCount: number;
  inboxQuery: string;
  replyDraft: string;
  replyBusy: boolean;
  mobileInboxViewingThread: boolean;
  onChangeInboxQuery: (val: string) => void;
  onSelectThread: (conversationKey: string) => void;
  onBackToThreads: () => void;
  onChangeReplyDraft: (val: string) => void;
  onSendReply: (e: React.FormEvent) => void;
  onJumpToDirectCashIn: (playerUsername: string) => void;
  onJumpToOtpCashOut: (playerUsername: string) => void;
  onSelectTab: (tab: AgentDeskTabTarget) => void;
  formatDateTime: (iso?: string | null) => string;
}

export function AgentInboxTab({
  currencySymbol: sym,
  floatBalance,
  threads,
  filteredThreads,
  activeThread,
  unreadMessagesCount,
  inboxQuery,
  replyDraft,
  replyBusy,
  mobileInboxViewingThread,
  onChangeInboxQuery,
  onSelectThread,
  onBackToThreads,
  onChangeReplyDraft,
  onSendReply,
  onJumpToDirectCashIn,
  onJumpToOtpCashOut,
  onSelectTab,
  formatDateTime,
}: AgentInboxTabProps) {
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.conversationKey, activeThread?.messages.length]);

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
            const active = item.id === "inbox";
            const prevActive = idx > 0 && segmentedTabs[idx - 1].id === "inbox";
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

        {/* Compact Top Royal KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <div className="rounded-[20px] border border-sky-400/45 bg-gradient-to-br from-[#142552]/95 via-[#0B1738] to-[#08122C] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Conversations</p>
              <MessageSquare className="w-4 h-4 text-sky-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums">
              {threads.length}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Active player threads</p>
          </div>

          <div className="rounded-[20px] border border-amber-400/55 bg-gradient-to-br from-[#17284E] via-[#0B1736] to-[#09122B] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Unread Alerts</p>
              <Mail className="w-4 h-4 text-[#FACC15] shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-[#FACC15] tabular-nums">
              {unreadMessagesCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {unreadMessagesCount > 0 ? "Needs your reply" : "All caught up"}
            </p>
          </div>

          <div className="rounded-[20px] border border-emerald-400/45 bg-gradient-to-br from-[#064E3B]/75 via-[#092842]/95 to-[#081533] p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Agent Float</p>
              <Wallet className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <p className="mt-1.5 font-mono text-xl sm:text-2xl font-extrabold text-emerald-300 tabular-nums truncate">
              {formatTaka(floatBalance, sym)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-100/75">Ready for counter service</p>
          </div>

          <div className="rounded-[20px] border border-violet-400/45 bg-gradient-to-br from-[#2E186A]/85 via-[#181759]/95 to-[#091233] p-4 shadow-lg flex flex-col justify-between">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-200">Quick Desk</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onSelectTab("transfer")}
                className="h-9 px-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                Direct In
              </button>
              <button
                type="button"
                onClick={() => onSelectTab("cash-out")}
                className="h-9 px-2 rounded-lg bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                OTP Out
              </button>
            </div>
          </div>
        </section>

        {/* Main Split Inbox Workspace */}
        <section className="rounded-[22px] border border-blue-400/30 bg-gradient-to-br from-[#132450]/95 via-[#0B1738] to-[#071029] overflow-hidden shadow-[0_16px_42px_rgba(0,0,0,0.48)] grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
          {/* Left Thread List */}
          <div
            className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col bg-[#091433]/80 ${
              mobileInboxViewingThread ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="p-4 border-b border-white/10 space-y-3 bg-[#0C1A40]/90">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-white">Player Inbox</h2>
                  <p className="text-[11px] text-slate-300/80 tabular-nums">
                    {threads.length} conversations · {unreadMessagesCount} unread
                  </p>
                </div>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={inboxQuery}
                  onChange={(e) => onChangeInboxQuery(e.target.value)}
                  placeholder="Search player name or @username..."
                  className="w-full min-h-[40px] rounded-xl border border-blue-400/30 bg-[#060E28] pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/10 max-h-[540px]">
              {filteredThreads.length === 0 ? (
                <div className="p-10 text-center space-y-2.5">
                  <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/10 text-amber-300 flex items-center justify-center mx-auto">
                    <Inbox className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-white">No player messages yet</p>
                  <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                    Direct messages from players requesting Cash-In or OTP Cash-Out will appear here.
                  </p>
                </div>
              ) : (
                filteredThreads.map((t) => {
                  const active = activeThread?.conversationKey === t.conversationKey;
                  return (
                    <button
                      key={t.conversationKey}
                      type="button"
                      onClick={() => onSelectThread(t.conversationKey)}
                      className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        active
                          ? "bg-amber-400/12 border-l-2 border-l-amber-400"
                          : "hover:bg-white/[0.04] border-l-2 border-l-transparent"
                      }`}
                    >
                      <UserAvatar
                        src={t.playerAvatarUrl}
                        name={t.playerFullName}
                        size="sm"
                        className="w-10 h-10 shrink-0 border border-amber-400/40"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white truncate">
                            {t.playerFullName}
                          </p>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                            {formatDateTime(t.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-[11px] font-mono text-sky-300/90 truncate">
                            @{t.playerUsername}
                          </p>
                          {t.unreadCount > 0 && (
                            <span className="font-mono text-[11px] font-extrabold text-[#FACC15] tabular-nums shrink-0">
                              {t.unreadCount} new
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-300/85 truncate mt-1">{t.lastMessage}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Active Chat Workspace */}
          <div
            className={`lg:col-span-8 flex flex-col min-h-[580px] ${
              !mobileInboxViewingThread ? "hidden lg:flex" : "flex"
            }`}
          >
            {activeThread ? (
              <>
                {/* Thread Header with Direct Cash-In & OTP Cash-Out Shortcuts */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#0D1C46]/95 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={onBackToThreads}
                      aria-label="Back to conversations"
                      className="lg:hidden w-9 h-9 rounded-xl border border-blue-400/30 bg-[#07112B] flex items-center justify-center text-white shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <UserAvatar
                      src={activeThread.playerAvatarUrl}
                      name={activeThread.playerFullName}
                      size="sm"
                      className="w-10 h-10 border border-amber-400/50 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">
                        {activeThread.playerFullName}
                      </p>
                      <p className="text-xs font-mono text-sky-200/80 truncate tabular-nums">
                        @{activeThread.playerUsername} · {activeThread.totalMessages} messages
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToDirectCashIn(activeThread.playerUsername)}
                      className="min-h-[38px] px-3.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-bold text-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <Wallet className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Direct Cash-In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToOtpCashOut(activeThread.playerUsername)}
                      className="min-h-[38px] px-3.5 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-xs font-extrabold text-[#071128] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-[0_4px_14px_rgba(251,191,36,0.3)] transition-all"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>OTP Cash-Out</span>
                    </button>
                  </div>
                </div>

                {/* Messages Stream */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#060E27]/90 max-h-[450px]">
                  {activeThread.messages.map((m) => {
                    const isMe = m.senderType === "agent";
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-md ${
                            isMe
                              ? "bg-gradient-to-br from-[#2738B8] to-[#5B21B6] text-white border border-indigo-300/35 rounded-br-sm"
                              : "bg-[#12224E] border border-blue-400/30 text-slate-100 rounded-bl-sm"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {m.message}
                          </p>
                          <p
                            className={`mt-1.5 text-[10px] font-mono tabular-nums ${
                              isMe ? "text-amber-300/90" : "text-sky-300/75"
                            }`}
                          >
                            {isMe ? "Agent Desk" : `@${m.senderUsername}`} ·{" "}
                            {formatDateTime(m.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply Composer */}
                <form
                  onSubmit={onSendReply}
                  className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0B173B] flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(e) => onChangeReplyDraft(e.target.value)}
                    placeholder={`Reply to @${activeThread.playerUsername}...`}
                    className="flex-1 min-h-[44px] rounded-xl border border-blue-400/30 bg-[#060E28] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={replyBusy || !replyDraft.trim()}
                    className="min-h-[44px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 text-[#071128] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-[0_4px_14px_rgba(251,191,36,0.3)] disabled:opacity-45 disabled:cursor-not-allowed transition-all"
                  >
                    <Send className="w-3.5 h-3.5 stroke-[2.4]" />
                    <span>Send Reply</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2.5 bg-[#060E27]/90">
                <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 text-amber-300 flex items-center justify-center">
                  <Inbox className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-white">Select a player conversation</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Choose a thread from the left to reply or launch Direct Cash-In / OTP Cash-Out directly for that player.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
