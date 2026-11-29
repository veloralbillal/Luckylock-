import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import React from "react";
import type { PublicUser } from "../types/lottery";

interface AgentNetworkPageProps {
  currencySymbol: string;
  user: PublicUser | null;
  onBackHome: () => void;
  onOpenAgentPortal: () => void;
}

export function AgentNetworkPage({
  currencySymbol: _currencySymbol,
  user,
  onBackHome,
  onOpenAgentPortal,
}: AgentNetworkPageProps) {
  return (
    <div className="min-h-screen bg-[#060D1E] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#0B1221]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[38px] px-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-400 text-slate-950 flex items-center justify-center font-bold">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Agent &amp; Sub-Agent Partner Network
              </h1>
              <p className="text-[11px] text-slate-400">Earn Daily Commissions Across Bangladesh</p>
            </div>
          </div>
        </div>

        {user && (user.role === "agent" || user.role === "sub_agent" || user.role === "admin") && (
          <button
            type="button"
            onClick={onOpenAgentPortal}
            className="min-h-[38px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer"
          >
            Open Agent Console
          </button>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="rounded-3xl bg-gradient-to-r from-emerald-950 via-slate-900 to-[#0B1221] border border-emerald-500/30 p-6 sm:p-10 space-y-6 shadow-2xl">
          <div className="max-w-2xl space-y-3">
            <span className="px-3 py-1 rounded-md bg-emerald-500/20 text-emerald-300 font-bold text-xs uppercase tracking-wider">
              Local Partnerships
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Grow Your Business With Our Agent Program
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Join hundreds of verified agents and sub-agents managing deposits, ticket sales, and player onboarding in districts across Bangladesh.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <TrendingUp className="w-6 h-6 text-emerald-400" />
              <h3 className="font-bold text-white text-base">Daily Commissions</h3>
              <p className="text-xs text-slate-400">Earn percentage returns on every deposit and ticket processed.</p>
            </div>
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <Users className="w-6 h-6 text-amber-400" />
              <h3 className="font-bold text-white text-base">Sub-Agent Network</h3>
              <p className="text-xs text-slate-400">Build your own local network of sub-agents to scale your revenue.</p>
            </div>
            <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <ShieldCheck className="w-6 h-6 text-sky-400" />
              <h3 className="font-bold text-white text-base">Instant Payouts</h3>
              <p className="text-xs text-slate-400">Secure automated settlements via bKash, Nagad, Rocket, and Bank.</p>
            </div>
          </div>
        </div>

        <div className="bg-[#0B1221] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6">
          <h3 className="text-lg font-bold text-white">How to Get Started</h3>
          <div className="space-y-4">
            {[
              { step: "1", title: "Create Your Account", desc: "Sign up as a standard user on Lottery Winner with your mobile number." },
              { step: "2", title: "Apply for Agent Status", desc: "Submit your district and business details through our verification portal." },
              { step: "3", title: "Start Earning", desc: "Once approved by admin, access your dedicated agent console to begin processing deposits." },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-4 p-4 rounded-2xl bg-white/5 border border-white/10">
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
      </main>
    </div>
  );
}
