import {
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Gift,
  Link2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import type {
  ReferralCommissionTrigger,
  ReferralInvitedFriend,
  UserReferralsResponse,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import {
  HandshakeGoldIcon,
  ReferralHeroGiftArt,
  TelegramGlyph,
  WhatsAppGlyph,
} from "../rewards/ReferralArtwork";
import { useToast } from "../ToastProvider";
import { UserAvatar } from "../UserAvatar";

interface UserReferralTabProps {
  currencySymbol: string;
  siteName?: string;
}

type ReferralSubTab = "friends" | "history" | "leaderboard";

function triggerLabel(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "Signup Bonus";
  if (trigger === "deposit") return "Deposit Commission";
  return "Ticket Commission";
}

function triggerTone(trigger: ReferralCommissionTrigger): string {
  if (trigger === "signup") return "text-[#FACC15]";
  if (trigger === "deposit") return "text-[#34D399]";
  return "text-[#22D3EE]";
}

export function UserReferralTab({
  currencySymbol,
  siteName = "Lottery Winner",
}: UserReferralTabProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<UserReferralsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<ReferralSubTab>("friends");
  const [copiedKey, setCopiedKey] = useState<"link" | "code" | null>(null);

  const loadReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<UserReferralsResponse>("/api/user/referrals");
      setData(res);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not load referral dashboard.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadReferrals();
  }, [loadReferrals]);

  useRealtimeEvents(["user:referrals_updated", "ws:reconnected", "tab:visible"], () => {
    void loadReferrals();
  });

  const sym = data?.currencySymbol || currencySymbol || "৳";
  const referralCode = data?.referralCode || "";
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://lotterywinner.app";
  const referralLink = referralCode ? `${origin}/invite/${encodeURIComponent(referralCode)}` : "";

  const handleCopy = async (kind: "link" | "code", value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      showToast(
        kind === "link" ? "Referral invite link copied." : "Referral code copied.",
        "success"
      );
      setTimeout(() => setCopiedKey((prev) => (prev === kind ? null : prev)), 1800);
    } catch {
      showToast("Could not copy to clipboard.", "error");
    }
  };

  const shareText = referralCode
    ? `Join ${siteName} using my referral code ${referralCode}${
        data?.config.signupBonusForInvitee
          ? ` and get ${sym}${data.config.signupBonusForInvitee} extra bonus`
          : ""
      }! ${referralLink}`
    : "";

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    referralLink
  )}&text=${encodeURIComponent(shareText)}`;

  if (loading && !data) {
    return (
      <div className="rounded-[24px] border border-indigo-400/25 bg-[#0B103B]/90 p-8 text-center text-sm text-indigo-200/80 shadow-[0_12px_32px_rgba(4,7,32,0.45)]">
        Loading your referral program &amp; commission ledger...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-[24px] border border-indigo-400/25 bg-[#0B103B]/90 p-8 text-center space-y-3 shadow-[0_12px_32px_rgba(4,7,32,0.45)]">
        <p className="text-sm text-indigo-100">Unable to load referral data right now.</p>
        <button
          type="button"
          onClick={() => void loadReferrals()}
          className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 text-xs font-extrabold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { config, stats, invitedFriends, commissions, leaderboard } = data;

  return (
    <div className="space-y-5">
      {/* Main Royal Violet-Blue Referral Hero Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-[28px] border border-cyan-400/45 bg-gradient-to-br from-[#0B154D]/95 via-[#171263]/95 to-[#220E5E]/95 shadow-[0_0_36px_rgba(99,102,241,0.3)] overflow-hidden"
      >
        {/* Subtle Radial Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full bg-fuchsia-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 w-64 h-64 rounded-full bg-cyan-400/15 blur-3xl"
        />

        <div className="relative z-10 p-4 sm:p-6 space-y-5">
          {/* Top Split: Badges + Headline on Left, Glowing Gift Box + Coins on Right */}
          <div className="flex items-start justify-between gap-2 sm:gap-6">
            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex flex-col items-start gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 px-3 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider shadow-[0_4px_14px_rgba(250,204,21,0.35)]">
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Refer &amp; Earn Program</span>
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] sm:text-xs font-semibold border ${
                    config.enabled
                      ? "bg-emerald-950/75 border-emerald-400/45 text-emerald-300"
                      : "bg-rose-950/75 border-rose-400/45 text-rose-300"
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {config.enabled ? "Active & Paying Instantly" : "Temporarily Paused"}
                  </span>
                </span>
              </div>

              <div className="pt-0.5">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.12] text-white">
                  Invite Friends &amp; Earn{" "}
                  <span className="text-[#FACC15]">Lifetime</span>{" "}
                  <span className="inline-block relative">
                    Commissions
                    <svg
                      viewBox="0 0 180 12"
                      fill="none"
                      className="w-28 sm:w-40 h-3 -mt-0.5"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 7.5C46 11.5 112 2.5 177 5.5"
                        stroke="#FACC15"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h1>
              </div>

              {data.referredByUsername && (
                <p className="text-xs text-indigo-200/80">
                  Invited by{" "}
                  <span className="font-mono font-semibold text-[#FACC15]">
                    @{data.referredByUsername}
                  </span>
                </p>
              )}
            </div>

            <div className="shrink-0 -mr-1 sm:mr-0 self-center">
              <ReferralHeroGiftArt className="w-32 h-32 sm:w-44 sm:h-44 lg:w-48 lg:h-48 drop-shadow-[0_10px_24px_rgba(168,85,247,0.45)]" />
            </div>
          </div>

          {/* Luminous Wave Divider */}
          <div
            aria-hidden="true"
            className="h-px w-full bg-gradient-to-r from-transparent via-cyan-400/50 to-fuchsia-400/45"
          />

          {/* Description Row with Golden Handshake */}
          <div className="flex items-start gap-3">
            <HandshakeGoldIcon className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 mt-0.5" />
            <p className="text-sm sm:text-[15px] text-indigo-100/90 leading-relaxed">
              {config.requireDepositForCommission ? (
                <>
                  Share your personal referral link. Once a friend deposits{" "}
                  {config.minDepositForCommission > 0
                    ? `${formatTaka(config.minDepositForCommission, sym)}+`
                    : "funds"}
                  , earn{" "}
                  <span className="font-extrabold text-[#FACC15] tabular-nums">
                    {formatTaka(config.signupBonusForReferrer, sym)}
                  </span>{" "}
                  referral bonus, plus{" "}
                  <span className="font-extrabold text-[#34D399] tabular-nums">
                    {config.depositCommissionPercent}%
                  </span>{" "}
                  on approved deposits and{" "}
                  <span className="font-extrabold text-[#22D3EE] tabular-nums">
                    {config.ticketCommissionPercent}%
                  </span>{" "}
                  on their lottery ticket purchases.
                </>
              ) : (
                <>
                  Share your personal referral link. Earn{" "}
                  <span className="font-extrabold text-[#FACC15] tabular-nums">
                    {formatTaka(config.signupBonusForReferrer, sym)}
                  </span>{" "}
                  when a friend joins, plus{" "}
                  <span className="font-extrabold text-[#34D399] tabular-nums">
                    {config.depositCommissionPercent}%
                  </span>{" "}
                  on their approved deposits and{" "}
                  <span className="font-extrabold text-[#22D3EE] tabular-nums">
                    {config.ticketCommissionPercent}%
                  </span>{" "}
                  every time they buy lottery tickets.
                </>
              )}
            </p>
          </div>

          {/* Action Buttons Row: Refresh | WhatsApp | Telegram */}
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 pt-0.5">
            <button
              type="button"
              onClick={() => void loadReferrals()}
              className="min-h-[44px] px-3 sm:px-5 rounded-full bg-[#101854]/90 hover:bg-[#182475] border border-indigo-400/45 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 sm:px-5 rounded-full bg-gradient-to-r from-[#16A34A] to-[#22C55E] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_18px_rgba(34,197,94,0.35)] transition-all whitespace-nowrap"
            >
              <WhatsAppGlyph className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>

            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 sm:px-5 rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_18px_rgba(14,165,233,0.35)] transition-all whitespace-nowrap"
            >
              <TelegramGlyph className="w-4 h-4 shrink-0" />
              <span>Telegram</span>
            </a>
          </div>
        </div>
      </motion.section>

      {/* Neon Violet "Your Referral Link" Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-[28px] border border-fuchsia-400/50 bg-gradient-to-br from-[#121652]/95 via-[#241162]/95 to-[#180E4D]/95 p-4 sm:p-6 shadow-[0_0_32px_rgba(168,85,247,0.28)] space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-[#FACC15] shrink-0" />
            <h2 className="text-base sm:text-lg font-extrabold text-white">Your Referral Link</h2>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy("code", referralCode)}
            className="min-h-[34px] px-3 rounded-full bg-[#090E38]/90 border border-indigo-400/35 hover:border-[#FACC15]/60 text-xs font-semibold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Copy referral code"
          >
            <span className="text-indigo-300/80">Code:</span>
            <span className="font-mono font-bold text-[#FACC15]">{referralCode}</span>
            {copiedKey === "code" ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            )}
          </button>
        </div>

        {/* Recessed URL Box + Square Violet Copy Icon Button */}
        <div className="rounded-2xl border border-indigo-400/35 bg-[#090E38]/95 p-1.5 pl-3.5 flex items-center gap-2.5">
          <Link2 className="w-4 h-4 text-white/80 shrink-0" />
          <span className="font-mono text-xs sm:text-sm text-indigo-100 truncate flex-1 select-all">
            {referralLink}
          </span>
          <button
            type="button"
            onClick={() => void handleCopy("link", referralLink)}
            aria-label="Copy referral link"
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] hover:brightness-110 border border-violet-300/45 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-[0_4px_14px_rgba(124,58,237,0.45)] transition-all"
          >
            {copiedKey === "link" ? (
              <Check className="w-4 h-4 text-emerald-300" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Full-Width Golden CTA Button */}
        <button
          type="button"
          onClick={() => void handleCopy("link", referralLink)}
          className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 active:scale-[0.99] text-slate-950 font-extrabold text-sm sm:text-base shadow-[0_8px_24px_rgba(250,204,21,0.35)] flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          {copiedKey === "link" ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Invite Link Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 shrink-0" />
              <span>Copy Invite Link</span>
            </>
          )}
        </button>
      </motion.section>

      {/* 2x2 / 4-Column Glowing Metric Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-[22px] border border-violet-400/40 bg-gradient-to-br from-[#0F1754]/95 to-[#090F38]/95 p-4 shadow-[0_8px_24px_rgba(124,58,237,0.2)]">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-200/85">
            <span>Friends Invited</span>
            <div className="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-400/35 text-violet-300 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-white font-mono tabular-nums">
            {stats.totalInvited}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-indigo-300/75 tabular-nums">
            {stats.activeInvited} active accounts
          </div>
        </div>

        <div className="rounded-[22px] border border-emerald-400/40 bg-gradient-to-br from-[#0F1754]/95 to-[#090F38]/95 p-4 shadow-[0_8px_24px_rgba(16,185,129,0.18)]">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-200/85">
            <span>Total Earned</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-[#34D399] font-mono tabular-nums">
            {formatTaka(stats.totalEarned, sym)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-indigo-300/75">
            Credited to wallet
          </div>
        </div>

        <div className="rounded-[22px] border border-amber-400/40 bg-gradient-to-br from-[#0F1754]/95 to-[#090F38]/95 p-4 shadow-[0_8px_24px_rgba(250,204,21,0.16)]">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-200/85">
            <span>Deposit Bonus</span>
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/35 text-[#FACC15] flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-[#FACC15] font-mono tabular-nums">
            {config.depositCommissionPercent}%
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-indigo-300/75 tabular-nums truncate">
            Earned {formatTaka(stats.depositEarned, sym)} · Min{" "}
            {formatTaka(config.minDepositForCommission, sym)}
          </div>
        </div>

        <div className="rounded-[22px] border border-cyan-400/40 bg-gradient-to-br from-[#0F1754]/95 to-[#090F38]/95 p-4 shadow-[0_8px_24px_rgba(34,211,238,0.16)]">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-200/85">
            <span>Ticket Bonus</span>
            <div className="w-8 h-8 rounded-xl bg-cyan-400/20 border border-cyan-400/35 text-[#22D3EE] flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-white font-mono tabular-nums">
            {config.ticketCommissionPercent}%
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-indigo-300/75 tabular-nums truncate">
            Earned {formatTaka(stats.ticketEarned, sym)} · Signup{" "}
            {formatTaka(stats.signupEarned, sym)}
          </div>
        </div>
      </section>

      {/* 3-Step Commission Breakdown Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-[22px] border border-indigo-400/25 bg-[#0B103B]/95 p-4 sm:p-5 space-y-1.5 shadow-[0_10px_28px_rgba(4,7,32,0.45)]">
          <div className="text-xs font-bold text-[#FACC15]">
            {config.requireDepositForCommission
              ? "01. Friend Joins & Deposits"
              : "01. Friend Signs Up"}
          </div>
          <div className="text-sm sm:text-base font-extrabold text-white tabular-nums">
            You get {formatTaka(config.signupBonusForReferrer, sym)}
            {config.requireDepositForCommission ? " (on deposit)" : ""} · Friend gets{" "}
            {formatTaka(config.signupBonusForInvitee, sym)}
          </div>
          <p className="text-xs text-indigo-200/75 leading-relaxed">
            {config.requireDepositForCommission
              ? `Referrer commission activates automatically once your invited friend completes a qualifying deposit${
                  config.minDepositForCommission > 0
                    ? ` of ${formatTaka(config.minDepositForCommission, sym)}+`
                    : ""
                }.`
              : "Works on both 1-Click Registration and Standard Signup via your link or code."}
          </p>
        </div>

        <div className="rounded-[22px] border border-indigo-400/25 bg-[#0B103B]/95 p-4 sm:p-5 space-y-1.5 shadow-[0_10px_28px_rgba(4,7,32,0.45)]">
          <div className="text-xs font-bold text-[#34D399]">02. Friend Deposits Funds</div>
          <div className="text-sm sm:text-base font-extrabold text-white tabular-nums">
            Instant {config.depositCommissionPercent}% Wallet Commission
          </div>
          <p className="text-xs text-indigo-200/75 leading-relaxed">
            Automatically credited on every approved deposit of{" "}
            {formatTaka(config.minDepositForCommission, sym)} or more.
          </p>
        </div>

        <div className="rounded-[22px] border border-indigo-400/25 bg-[#0B103B]/95 p-4 sm:p-5 space-y-1.5 shadow-[0_10px_28px_rgba(4,7,32,0.45)]">
          <div className="text-xs font-bold text-[#22D3EE]">03. Friend Buys Tickets</div>
          <div className="text-sm sm:text-base font-extrabold text-white tabular-nums">
            Instant {config.ticketCommissionPercent}% Lifetime Ticket Reward
          </div>
          <p className="text-xs text-indigo-200/75 leading-relaxed">
            Earn every time your invited players join any active lottery campaign.
          </p>
        </div>
      </section>

      {/* Admin Rule Sync Banner */}
      <section
        className={`rounded-[22px] border p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_28px_rgba(4,7,32,0.45)] ${
          !config.enabled
            ? "border-rose-400/35 bg-rose-950/35"
            : config.requireDepositForCommission
              ? "border-amber-400/40 bg-amber-950/25"
              : "border-emerald-400/40 bg-emerald-950/25"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
              !config.enabled
                ? "bg-rose-500/20 border-rose-400/40 text-rose-300"
                : config.requireDepositForCommission
                  ? "bg-amber-400/20 border-amber-400/40 text-[#FACC15]"
                  : "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
            }`}
          >
            {config.requireDepositForCommission ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
          </div>
          <div className="space-y-0.5">
            <div className="text-xs sm:text-sm font-extrabold text-white">
              {!config.enabled
                ? "Referral Program Paused by Admin"
                : config.requireDepositForCommission
                  ? "Deposit Required Before Referral Bonus"
                  : "Instant Signup Bonus Mode Active"}
            </div>
            <p className="text-xs text-indigo-100/80 leading-relaxed">
              {!config.enabled
                ? "Admin has temporarily paused referral payouts. New signups still appear in your invited list."
                : config.requireDepositForCommission
                  ? `Invited accounts appear live below, but bonus (${formatTaka(config.signupBonusForReferrer, sym)}) is NOT added until they make a qualifying deposit${
                      config.minDepositForCommission > 0
                        ? ` of ${formatTaka(config.minDepositForCommission, sym)}+`
                        : ""
                    }.`
                  : `Every friend who opens an account via your link triggers your ${formatTaka(config.signupBonusForReferrer, sym)} bonus immediately on registration.`}
            </p>
          </div>
        </div>

        <div className="text-xs font-mono text-indigo-200/85 shrink-0 sm:text-right">
          <div>
            Live Sync:{" "}
            <span className="font-bold text-[#34D399]">Auto-Updating</span>
          </div>
          <div className="text-[11px] text-indigo-300/75">
            Min Deposit:{" "}
            {config.minDepositForCommission > 0
              ? formatTaka(config.minDepositForCommission, sym)
              : "Any approved"}
          </div>
        </div>
      </section>

      {/* Main Segmented Workspace */}
      <section className="rounded-[24px] border border-indigo-400/25 bg-[#0B103B]/95 overflow-hidden shadow-[0_12px_32px_rgba(4,7,32,0.5)]">
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-[#070B2B] border border-indigo-400/20 p-1 gap-1">
            <button
              type="button"
              onClick={() => setSubTab("friends")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                subTab === "friends"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                  : "text-indigo-200/80 hover:text-white"
              }`}
            >
              Invited Friends ({invitedFriends.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("history")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                subTab === "history"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                  : "text-indigo-200/80 hover:text-white"
              }`}
            >
              Commission History ({commissions.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("leaderboard")}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                subTab === "leaderboard"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                  : "text-indigo-200/80 hover:text-white"
              }`}
            >
              Top Referrers ({leaderboard.length})
            </button>
          </div>

          <span className="text-xs font-mono text-indigo-200/75 tabular-nums">
            Max commission cap: {formatTaka(config.maxCommissionPerEvent, sym)} / event
          </span>
        </div>

        {subTab === "friends" && (
          <div>
            {invitedFriends.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center mx-auto">
                  <Users className="w-6 h-6 text-indigo-300" />
                </div>
                <div className="text-sm font-bold text-white">No invited friends yet</div>
                <p className="text-xs text-indigo-200/75 max-w-md mx-auto leading-relaxed">
                  Copy your referral link above and share it on WhatsApp or Telegram. Every friend
                  who opens an account appears here live with deposit and bonus status.
                </p>
              </div>
            ) : (
              (() => {
                const renderBonusSummary = (friend: ReferralInvitedFriend) => {
                  const threshold =
                    config.minDepositForCommission > 0 ? config.minDepositForCommission : 0.01;
                  const qualified =
                    typeof friend.depositQualified === "boolean"
                      ? friend.depositQualified
                      : friend.totalDeposited >= threshold;
                  const bonusCredited =
                    typeof friend.signupBonusCredited === "boolean"
                      ? friend.signupBonusCredited
                      : friend.bonusStatus === "credited";
                  const status =
                    friend.bonusStatus ||
                    (bonusCredited
                      ? "credited"
                      : !config.enabled
                        ? "program_paused"
                        : config.signupBonusForReferrer <= 0
                          ? "no_bonus_configured"
                          : config.requireDepositForCommission && !qualified
                            ? "waiting_deposit"
                            : "no_bonus_configured");

                  if (status === "credited") {
                    const amt =
                      friend.signupBonusCreditedAmount && friend.signupBonusCreditedAmount > 0
                        ? friend.signupBonusCreditedAmount
                        : config.signupBonusForReferrer;
                    return (
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Bonus Added{amt > 0 ? ` (+${formatTaka(amt, sym)})` : ""}
                        </span>
                      </div>
                    );
                  }
                  if (status === "waiting_deposit") {
                    return (
                      <div className="space-y-0.5">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                          <Clock3 className="w-3.5 h-3.5 shrink-0" />
                          <span>No Bonus Yet (Waiting Deposit)</span>
                        </div>
                        <div className="text-[11px] text-indigo-300/75">
                          Requires{" "}
                          {config.minDepositForCommission > 0
                            ? `${formatTaka(config.minDepositForCommission, sym)}+`
                            : "qualifying"}{" "}
                          deposit
                        </div>
                      </div>
                    );
                  }
                  if (status === "program_paused") {
                    return (
                      <div className="text-xs font-semibold text-rose-300">
                        Account Opened · Program Paused
                      </div>
                    );
                  }
                  return (
                    <div className="text-xs font-semibold text-indigo-200/85">
                      {friend.commissionGenerated > 0
                        ? "Commission Active"
                        : "Account Opened · Ready for Activity"}
                    </div>
                  );
                };

                return (
                  <>
                    {/* Desktop / Tablet Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#070B2B] border-b border-white/10 text-xs font-semibold text-indigo-200/75">
                          <tr>
                            <th className="px-4 py-3">Player &amp; Account</th>
                            <th className="px-4 py-3">Joined</th>
                            <th className="px-4 py-3">Deposit &amp; Bonus Status</th>
                            <th className="px-4 py-3 text-right">Deposited</th>
                            <th className="px-4 py-3 text-right">Tickets</th>
                            <th className="px-4 py-3 text-right">Total Earned</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {invitedFriends.map((friend) => {
                            const threshold =
                              config.minDepositForCommission > 0
                                ? config.minDepositForCommission
                                : 0.01;
                            const depositQualified =
                              typeof friend.depositQualified === "boolean"
                                ? friend.depositQualified
                                : friend.totalDeposited >= threshold;
                            return (
                              <tr key={friend.id} className="hover:bg-white/5 transition-colors">
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2.5">
                                    <UserAvatar
                                      src={friend.avatarUrl}
                                      name={friend.fullName || friend.username}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <div className="font-semibold text-white truncate">
                                        {friend.fullName}
                                      </div>
                                      <div className="text-xs text-indigo-200/75 font-mono">
                                        @{friend.username} · Account Created ·{" "}
                                        <span
                                          className={
                                            friend.status === "active"
                                              ? "text-[#34D399] font-medium"
                                              : "text-rose-400 font-medium"
                                          }
                                        >
                                          {friend.status}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-xs text-indigo-200/80 font-mono whitespace-nowrap">
                                  {new Date(friend.joinedAt).toLocaleDateString()}
                                </td>
                                <td className="px-4 py-3">{renderBonusSummary(friend)}</td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-indigo-100">
                                  <div>{formatTaka(friend.totalDeposited, sym)}</div>
                                  <div
                                    className={`text-[10px] font-sans font-semibold ${
                                      depositQualified ? "text-[#34D399]" : "text-indigo-300/70"
                                    }`}
                                  >
                                    {depositQualified ? "Deposit Qualified" : "No Deposit Yet"}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-indigo-100">
                                  {friend.ticketsBought}
                                </td>
                                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#34D399]">
                                  +{formatTaka(friend.commissionGenerated, sym)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden divide-y divide-white/10">
                      {invitedFriends.map((friend) => {
                        const threshold =
                          config.minDepositForCommission > 0
                            ? config.minDepositForCommission
                            : 0.01;
                        const depositQualified =
                          typeof friend.depositQualified === "boolean"
                            ? friend.depositQualified
                            : friend.totalDeposited >= threshold;
                        return (
                          <div key={friend.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  src={friend.avatarUrl}
                                  name={friend.fullName || friend.username}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-white text-sm truncate">
                                    {friend.fullName}
                                  </div>
                                  <div className="text-xs text-indigo-200/75 font-mono truncate">
                                    @{friend.username} · {new Date(friend.joinedAt).toLocaleDateString()}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right font-mono font-bold text-sm text-[#34D399] tabular-nums shrink-0">
                                +{formatTaka(friend.commissionGenerated, sym)}
                              </div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-[#070B2B]/85 p-3 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-indigo-300/75">Account Status</span>
                                <span className="font-semibold text-white">
                                  Opened ({friend.status})
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-indigo-300/75">Total Deposited</span>
                                <span
                                  className={`font-mono font-semibold ${
                                    depositQualified ? "text-[#34D399]" : "text-indigo-200"
                                  }`}
                                >
                                  {formatTaka(friend.totalDeposited, sym)} ·{" "}
                                  {depositQualified ? "Qualified" : "No Deposit"}
                                </span>
                              </div>
                              <div className="pt-1 border-t border-white/10">
                                {renderBonusSummary(friend)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()
            )}
          </div>
        )}

        {subTab === "history" && (
          <div className="overflow-x-auto">
            {commissions.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/25 flex items-center justify-center mx-auto">
                  <Gift className="w-6 h-6 text-[#FACC15]" />
                </div>
                <div className="text-sm font-bold text-white">No referral commissions yet</div>
                <p className="text-xs text-indigo-200/75">
                  Signup bonuses, deposit commissions, and ticket commissions appear here in real
                  time.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-[#070B2B] border-b border-white/10 text-xs font-semibold text-indigo-200/75">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">From Player</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3 text-right">Commission</th>
                    <th className="px-4 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {commissions.map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`text-xs font-bold ${triggerTone(rec.trigger)}`}>
                          {triggerLabel(rec.trigger)}
                        </span>
                        {rec.ratePercent > 0 && (
                          <span className="text-xs text-indigo-300/75 font-mono">
                            {" "}
                            · {rec.ratePercent}%
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-white">
                        @{rec.referredUsername}
                      </td>
                      <td className="px-4 py-3 text-xs text-indigo-200/80 max-w-md">{rec.note}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#34D399] whitespace-nowrap">
                        +{formatTaka(rec.commissionAmount, sym)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-indigo-300/75 whitespace-nowrap">
                        {new Date(rec.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {subTab === "leaderboard" && (
          <div className="overflow-x-auto">
            {leaderboard.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center mx-auto">
                  <Trophy className="w-6 h-6 text-[#FACC15]" />
                </div>
                <div className="text-sm font-bold text-white">
                  Leaderboard is waiting for its first top referrer
                </div>
                <p className="text-xs text-indigo-200/75">
                  Be the first to invite friends and claim the #1 spot on the Refer &amp; Earn board.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-[#070B2B] border-b border-white/10 text-xs font-semibold text-indigo-200/75">
                  <tr>
                    <th className="px-4 py-3 w-14">Rank</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3 text-right">Invited</th>
                    <th className="px-4 py-3 text-right">Total Earned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {leaderboard.map((entry, idx) => (
                    <tr key={entry.userId} className="hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-[#FACC15]">#{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={entry.avatarUrl}
                            name={entry.fullName || entry.username}
                            size="sm"
                          />
                          <div>
                            <div className="font-semibold text-white">{entry.fullName}</div>
                            <div className="text-xs text-indigo-200/75 font-mono">
                              @{entry.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-indigo-100 tabular-nums">
                        {entry.referralCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#34D399] tabular-nums">
                        {formatTaka(entry.referralEarnings, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
