import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Gift,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserPlus,
  Users,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { formatTaka } from "../components/LotteryVisuals";
import { AuthCrownIcon, AuthHeroGiftArt } from "../components/auth/AuthArtwork";
import { UserAvatar } from "../components/UserAvatar";
import { apiRequest } from "../lib/api";
import type { PublicUser, ReferralInvitePreview, SiteSettings } from "../types/lottery";

interface ReferralInvitePageProps {
  inviteCode: string;
  user: PublicUser | null;
  settings: SiteSettings;
  onSignUpWithCode: (code: string) => void;
  onSignIn: () => void;
  onBackHome: () => void;
  onOpenDashboard: () => void;
}

function formatRoleLabel(role?: string): string {
  if (role === "agent") return "Official Agent";
  if (role === "sub_agent") return "Sub-Agent Partner";
  if (role === "admin" || role === "moderator") return "Official Staff";
  return "Verified Member";
}

function formatMonthYear(iso?: string): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function ReferralInvitePage({
  inviteCode,
  user,
  settings,
  onSignUpWithCode,
  onSignIn,
  onBackHome,
  onOpenDashboard,
}: ReferralInvitePageProps) {
  const cleanCode = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
  const [preview, setPreview] = useState<ReferralInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  useEffect(() => {
    let active = true;
    if (!cleanCode) {
      setLoading(false);
      setPreview({ success: true, valid: false, programEnabled: true, message: "Invitation code is missing." });
      return;
    }

    setLoading(true);
    setFetchError("");
    apiRequest<ReferralInvitePreview>(`/api/referrals/validate/${encodeURIComponent(cleanCode)}`)
      .then((res) => {
        if (!active) return;
        setPreview(res);
        if (res.valid && res.referralCode) {
          try {
            localStorage.setItem("lw_pending_ref_code", res.referralCode);
            localStorage.setItem("lw_pending_ref_locked", "1");
          } catch {
            // Ignore localStorage failures
          }
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFetchError(err instanceof Error ? err.message : "Could not verify invitation link.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanCode]);

  const siteName = preview?.siteName || settings.siteName || "Lottery Winner";
  const sym = preview?.currencySymbol || settings.currencySymbol || "৳";
  const resolvedCode = preview?.referralCode || cleanCode;
  const inviteeBonus = Number(preview?.inviteeBonus) || 0;
  const siteSignupBonus =
    preview?.signupBonus !== undefined
      ? Number(preview.signupBonus) || 0
      : settings.signupBonusEnabled
        ? Number(settings.signupBonus) || 0
        : 0;
  const totalPotentialBonus = Math.round((inviteeBonus + siteSignupBonus) * 100) / 100;
  const joinedLabel = formatMonthYear(preview?.referrerJoinedAt);

  return (
    <div className="min-h-screen bg-[#050824] text-white relative overflow-x-clip flex flex-col">
      {/* Ambient backdrop glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-indigo-600/25 blur-[120px]" />
        <div className="absolute top-16 -right-24 w-[440px] h-[440px] rounded-full bg-fuchsia-600/20 blur-[130px]" />
        <div className="absolute bottom-0 left-1/3 w-[400px] h-[280px] rounded-full bg-cyan-500/10 blur-[110px]" />
      </div>

      {/* Header bar */}
      <header className="relative z-10 max-w-4xl w-full mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[42px] px-3.5 rounded-xl bg-[#0D1348]/85 hover:bg-[#151D66] border border-indigo-400/25 text-xs sm:text-sm font-semibold text-indigo-100 inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Explore {siteName}</span>
        </button>

        <div className="inline-flex items-center gap-2 text-sm font-extrabold tracking-tight text-white">
          <AuthCrownIcon className="w-6 h-5 shrink-0" />
          <span>{siteName}</span>
        </div>

        {user ? (
          <button
            type="button"
            onClick={onOpenDashboard}
            className="min-h-[42px] px-4 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/40 text-xs sm:text-sm font-bold text-white cursor-pointer transition-colors"
          >
            My Panel
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-indigo-400/30 text-xs sm:text-sm font-semibold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>Sign In</span>
          </button>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-2xl">
          {loading ? (
            <div className="rounded-[28px] border border-cyan-400/35 bg-[#0B1142]/95 p-8 sm:p-10 text-center space-y-4 shadow-[0_0_50px_rgba(79,70,229,0.28)]">
              <div className="w-16 h-16 rounded-full bg-indigo-500/20 border border-indigo-400/35 mx-auto animate-pulse" />
              <div className="h-5 w-48 bg-indigo-500/20 rounded mx-auto animate-pulse" />
              <div className="h-4 w-64 bg-indigo-500/15 rounded mx-auto animate-pulse" />
              <p className="text-xs text-indigo-200/75 pt-2">Verifying personal invitation...</p>
            </div>
          ) : fetchError || !preview || !preview.valid ? (
            <section className="rounded-[28px] border border-rose-400/35 bg-gradient-to-b from-[#0C1246]/95 to-[#160D42]/95 p-6 sm:p-10 text-center space-y-5 shadow-[0_0_45px_rgba(15,23,42,0.55)]">
              <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center mx-auto">
                <Gift className="w-8 h-8 text-rose-300" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <p className="text-xs font-bold uppercase tracking-widest text-rose-300">
                  Invitation Unavailable
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                  Referral Code Not Found
                </h1>
                <p className="text-sm text-indigo-100/80 leading-relaxed">
                  {fetchError ||
                    preview?.message ||
                    "This invitation link is invalid or no longer active. You can still explore campaigns and create a standard account."}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onBackHome}
                  className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 text-sm font-extrabold cursor-pointer transition hover:brightness-105"
                >
                  Go to Home
                </button>
                {!user && (
                  <button
                    type="button"
                    onClick={() => onSignUpWithCode("")}
                    className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-indigo-400/30 text-sm font-bold text-white cursor-pointer transition"
                  >
                    Sign Up Normally
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="rounded-[28px] border border-cyan-400/45 bg-gradient-to-b from-[#0A1247]/95 via-[#121258]/95 to-[#1B0E4E]/95 shadow-[0_0_65px_rgba(56,189,248,0.22),0_0_95px_rgba(124,58,237,0.28)] overflow-hidden">
              {/* Top Invitation Header */}
              <div className="px-5 sm:px-8 pt-6 sm:pt-7 pb-5 border-b border-white/10 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#FACC15]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Invited Person</span>
                  </div>
                  <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white">
                    You&apos;re Invited to Join {siteName}
                  </h1>
                </div>

                <AuthHeroGiftArt className="w-16 h-14 sm:w-24 sm:h-20 shrink-0 drop-shadow-[0_6px_16px_rgba(168,85,247,0.45)]" />
              </div>

              <div className="p-5 sm:p-8 space-y-6">
                {/* Referrer Profile Spotlight */}
                <div className="rounded-2xl border border-indigo-400/30 bg-[#070B32]/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <div className="rounded-full p-0.5 bg-gradient-to-br from-[#FACC15] via-cyan-400 to-violet-500 shadow-[0_0_24px_rgba(250,204,21,0.35)]">
                        <UserAvatar
                          src={preview.referrerAvatarUrl}
                          name={preview.referrerName || preview.referrerUsername || "Inviter"}
                          size="xl"
                          className="border-2 border-[#070B32]"
                        />
                      </div>
                      <span
                        title="Verified Inviter"
                        className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-emerald-500 border-2 border-[#070B32] flex items-center justify-center"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                        Invited By
                      </p>
                      <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
                        {preview.referrerName || preview.referrerUsername}
                      </h2>
                      <p className="text-xs sm:text-sm text-indigo-200/85 font-mono truncate">
                        @{preview.referrerUsername} · {formatRoleLabel(preview.referrerRole)}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-indigo-300/80 pt-0.5">
                        {joinedLabel && <span>Member since {joinedLabel}</span>}
                        {joinedLabel && <span aria-hidden="true">·</span>}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Users className="w-3.5 h-3.5 text-[#FACC15]" />
                          {preview.referrerTotalInvited ?? 0} friends invited
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Locked Invitation Code Card */}
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0 mt-0.5">
                      <Lock className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Locked Invitation Code
                      </div>
                      <p className="text-xs text-indigo-100/80 leading-relaxed">
                        Automatically applied on sign up and protected so your invitation stays
                        linked.
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 rounded-xl border border-emerald-400/45 bg-[#060B2B] px-4 py-2.5 text-center">
                    <span className="font-mono text-base sm:text-lg font-black tracking-widest text-[#FACC15] select-all">
                      {resolvedCode}
                    </span>
                  </div>
                </div>

                {/* Bonus & Rewards Summary (Synced with Admin Config) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-amber-400/35 bg-[#080E39]/90 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FACC15]">
                      <Gift className="w-4 h-4 shrink-0" />
                      <span>Your Welcome Bonus</span>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-white tabular-nums">
                      {totalPotentialBonus > 0
                        ? formatTaka(totalPotentialBonus, sym)
                        : "Standard Member Access"}
                    </div>
                    <p className="text-xs text-indigo-200/80 leading-relaxed">
                      {inviteeBonus > 0 && siteSignupBonus > 0
                        ? `Includes ${formatTaka(inviteeBonus, sym)} invitee bonus + ${formatTaka(siteSignupBonus, sym)} welcome bonus set by Admin.`
                        : inviteeBonus > 0
                          ? `Credited straight to your wallet when you register with this invite code.`
                          : siteSignupBonus > 0
                            ? `Standard welcome credit on new account creation.`
                            : `Join official draws, instant wallet payouts, and verified prize pools.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-indigo-400/30 bg-[#080E39]/90 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Invitation Program Terms</span>
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-white">
                      {!preview.programEnabled
                        ? "Program Temporarily Paused"
                        : preview.requireDepositForCommission
                          ? "Qualifying Deposit Rule Active"
                          : "Instant Referral Activation"}
                    </div>
                    <p className="text-xs text-indigo-200/80 leading-relaxed">
                      {!preview.programEnabled
                        ? "You can still create your account normally with this invite code."
                        : preview.requireDepositForCommission
                          ? `Referrer commission activates after your first qualifying deposit${
                              (preview.minDepositForCommission ?? 0) > 0
                                ? ` (${formatTaka(preview.minDepositForCommission!, sym)}+)`
                                : ""
                            }.`
                          : "Your account links directly to your inviter right after signup."}
                    </p>
                  </div>
                </div>

                {/* Quick Platform Highlights */}
                <div className="grid grid-cols-3 gap-2.5 text-center pt-1">
                  <div className="rounded-xl border border-white/10 bg-[#070B30]/75 px-3 py-3 space-y-1">
                    <Ticket className="w-4 h-4 text-[#FACC15] mx-auto" />
                    <div className="text-xs font-bold text-white">Live Draws</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#070B30]/75 px-3 py-3 space-y-1">
                    <Award className="w-4 h-4 text-emerald-300 mx-auto" />
                    <div className="text-xs font-bold text-white">Instant Wins</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#070B30]/75 px-3 py-3 space-y-1">
                    <ShieldCheck className="w-4 h-4 text-cyan-300 mx-auto" />
                    <div className="text-xs font-bold text-white">Secure Wallet</div>
                  </div>
                </div>

                {/* Primary & Secondary Action Buttons */}
                {user ? (
                  <div className="rounded-2xl border border-indigo-400/30 bg-[#070B32]/90 p-4 space-y-3 text-center">
                    <p className="text-xs sm:text-sm text-indigo-100">
                      Signed in as{" "}
                      <span className="font-mono font-bold text-[#FACC15]">@{user.username}</span>
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      <button
                        type="button"
                        onClick={onOpenDashboard}
                        className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition hover:brightness-105"
                      >
                        <span>Open Member Panel</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onBackHome}
                        className="min-h-[46px] px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-indigo-400/30 text-sm font-bold text-white cursor-pointer transition"
                      >
                        Browse Lotteries
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onSignUpWithCode(resolvedCode)}
                      className="w-full min-h-[52px] px-6 rounded-xl bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 active:scale-[0.99] text-slate-950 text-sm sm:text-base font-extrabold shadow-[0_10px_28px_rgba(250,204,21,0.35)] flex items-center justify-center gap-2.5 cursor-pointer transition-all"
                    >
                      <UserPlus className="w-5 h-5 shrink-0" />
                      <span>
                        {totalPotentialBonus > 0
                          ? `Sign Up & Claim ${formatTaka(totalPotentialBonus, sym)}`
                          : "Sign Up with Invitation"}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-indigo-200/80 pt-1">
                      <button
                        type="button"
                        onClick={onSignIn}
                        className="min-h-[40px] px-4 rounded-xl hover:bg-white/5 text-indigo-200 hover:text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Already registered? Sign In</span>
                      </button>

                      <span className="text-[11px] text-indigo-300/70">
                        Opens Standard Sign Up with code{" "}
                        <strong className="font-mono text-[#FACC15]">{resolvedCode}</strong> locked
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
