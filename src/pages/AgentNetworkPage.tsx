import {
  ArrowLeft,
  Briefcase,
  Gift,
  Infinity as InfinityIcon,
  LogIn,
  Percent,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import React from "react";
import { formatTaka } from "../components/LotteryVisuals";
import { UserAgentApplyTab } from "../components/user/UserAgentApplyTab";
import type { AgentProgramConfig, PublicUser } from "../types/lottery";

interface AgentNetworkPageProps {
  currencySymbol: string;
  siteName?: string;
  user: PublicUser | null;
  agentProgram?: AgentProgramConfig;
  onBackHome: () => void;
  onOpenAgentPortal: () => void;
  onRequireAuth?: () => void;
  onRefreshPublic?: () => void;
}

export function AgentNetworkPage({
  currencySymbol,
  siteName = "Lottery Winner",
  user,
  agentProgram,
  onBackHome,
  onOpenAgentPortal,
  onRequireAuth,
  onRefreshPublic,
}: AgentNetworkPageProps) {
  const prog: AgentProgramConfig = agentProgram || {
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

  return (
    <div className="min-h-screen bg-[#060D1E] text-slate-100 flex flex-col pb-20 md:pb-8">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#0B1221]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[38px] px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-400 text-slate-950 flex items-center justify-center font-bold shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                Agent &amp; Sub-Agent Partner Network
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Official Cash-In / Cash-Out Commissions &amp; Partner Apply
              </p>
            </div>
          </div>
        </div>

        {user && (user.role === "agent" || user.role === "sub_agent" || user.role === "admin") && (
          <button
            type="button"
            onClick={onOpenAgentPortal}
            className="min-h-[38px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
          >
            Open Agent Console
          </button>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {user ? (
          <UserAgentApplyTab
            user={user}
            currencySymbol={currencySymbol}
            siteName={siteName}
            initialProgram={prog}
            onApplicationSubmitted={onRefreshPublic}
          />
        ) : (
          <>
            <div className="rounded-3xl bg-gradient-to-r from-emerald-950 via-slate-900 to-[#0B1221] border border-emerald-500/30 p-6 sm:p-10 space-y-6 shadow-2xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="max-w-2xl space-y-3">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold text-xs uppercase tracking-wider">
                    <Briefcase className="w-4 h-4" />
                    Official Agent Program
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    {prog.programHeadline}
                  </h2>
                  <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                    Join verified agents and sub-agents across Bangladesh managing instant Cash-In
                    deposits, withdrawals, and player onboarding.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRequireAuth?.()}
                  className="min-h-[46px] px-6 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071128] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Apply</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <Percent className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-white text-sm">Order Commission</h3>
                  <p className="font-mono text-lg font-black text-emerald-300 tabular-nums">
                    {prog.masterCommissionRate}% / {prog.subAgentCommissionRate}%
                  </p>
                  <p className="text-xs text-slate-400">
                    Master {prog.masterCommissionRate}% · Sub-Agent {prog.subAgentCommissionRate}%
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <UserPlus className="w-5 h-5 text-sky-400" />
                  <h3 className="font-bold text-white text-sm">Account Creation Bonus</h3>
                  <p className="font-mono text-lg font-black text-sky-300 tabular-nums">
                    {prog.accountCreateBonusEnabled
                      ? formatTaka(prog.accountCreateBonusAmount, currencySymbol)
                      : "Off"}
                  </p>
                  <p className="text-xs text-slate-400">
                    Per new sub-agent or player onboarded
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <Gift className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-white text-sm">Referral Bonus</h3>
                  <p className="font-mono text-lg font-black text-amber-300 tabular-nums">
                    {prog.referralBonusEnabled
                      ? `${formatTaka(prog.referralFixedBonus, currencySymbol)} + ${prog.referralDepositPercent}%`
                      : "Off"}
                  </p>
                  <p className="text-xs text-slate-400">
                    Fixed bonus + {prog.referralDepositPercent}% deposits &amp; {prog.referralTicketPercent}% tickets
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <InfinityIcon className="w-5 h-5 text-purple-400" />
                  <h3 className="font-bold text-white text-sm">Lifetime Income</h3>
                  <p className="font-mono text-lg font-black text-purple-300 tabular-nums">
                    {prog.lifetimeIncomeEnabled ? `Yes (${prog.lifetimeIncomePercent}%)` : "No"}
                  </p>
                  <p className="text-xs text-slate-400">{prog.lifetimeIncomeNote}</p>
                </div>
              </div>
            </div>

            <div className="bg-[#0B1221] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6">
              <h3 className="text-lg font-bold text-white">How to Apply &amp; Start Earning</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    step: "1",
                    icon: Users,
                    title: "Sign In or Register",
                    desc: "Create or log into your Lottery Winner account in seconds.",
                  },
                  {
                    step: "2",
                    icon: TrendingUp,
                    title: "Submit Agent Application",
                    desc: "Select Master Agent or Sub-Agent, enter your district, shop & MFS channels.",
                  },
                  {
                    step: "3",
                    icon: ShieldCheck,
                    title: "Get Approved & Earn",
                    desc: "Admin reviews and activates your Agent Portal & lifetime commissions.",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/5 border border-white/10"
                  >
                    <div className="w-8 h-8 rounded-full bg-amber-400 text-slate-950 font-bold flex items-center justify-center shrink-0">
                      {item.step}
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-sm">{item.title}</h4>
                      <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
