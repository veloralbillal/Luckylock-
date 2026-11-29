import {
  ArrowLeft,
  Award,
  Crown,
  Search,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import React, { useState } from "react";
import { formatTaka } from "../components/LotteryVisuals";
import { UserAvatar } from "../components/UserAvatar";
import type { PublicOverviewResponse, PublicUser } from "../types/lottery";

interface WinnersHallPageProps {
  overview: PublicOverviewResponse;
  currencySymbol: string;
  user: PublicUser | null;
  onBackHome: () => void;
}

export function WinnersHallPage({
  overview,
  currencySymbol,
  user: _user,
  onBackHome,
}: WinnersHallPageProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const winners = overview.winners || [];

  const filteredWinners = winners.filter((w) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      w.username.toLowerCase().includes(q) ||
      (w.winnerFullName || "").toLowerCase().includes(q) ||
      w.lotteryName.toLowerCase().includes(q)
    );
  });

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
            <div className="w-8 h-8 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Winners Hall &amp; Wall of Fame
              </h1>
              <p className="text-[11px] text-slate-400">Cryptographically Verified Draw Winners</p>
            </div>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% Audited Payouts
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="bg-[#0B1221] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">Hall of Fame</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                Celebrating our top winners and prize recipients across Bangladesh
              </p>
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search winner username or campaign..."
                className="w-full min-h-[40px] rounded-xl border border-white/15 bg-slate-900 pl-10 pr-4 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="divide-y divide-white/10">
            {filteredWinners.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm">
                No winners found matching your search.
              </div>
            ) : (
              filteredWinners.map((winner, idx) => (
                <div key={winner.id || idx} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center font-mono font-bold text-amber-400 shrink-0">
                      {winner.rankPosition === 1 ? <Crown className="w-5 h-5 text-amber-400" /> : `#${winner.rankPosition || idx + 1}`}
                    </div>
                    <UserAvatar
                      src={winner.winnerAvatar}
                      name={winner.winnerFullName || winner.username}
                      size="md"
                      className="w-10 h-10 border border-white/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate text-sm">
                          {winner.winnerFullName || `@${winner.username}`}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                          Verified
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        Won in <strong className="text-slate-200">{winner.lotteryName}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-mono text-base sm:text-lg font-black text-amber-400 tabular-nums">
                      {formatTaka(winner.prizeAmount, currencySymbol)}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {winner.awardedAt ? new Date(winner.awardedAt).toLocaleDateString() : "Recent Draw"}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
