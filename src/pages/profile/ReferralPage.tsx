import { Gift, Home } from "lucide-react";
import React from "react";
import { ReferralHeroGiftArt } from "../../components/rewards/ReferralArtwork";
import { UserReferralTab } from "../../components/user/UserReferralTab";
import type { PublicUser, SiteSettings } from "../../types/lottery";

interface ReferralPageProps {
  user: PublicUser | null;
  settings: SiteSettings;
  backLabel?: string;
  onBack: () => void;
  onOpenAuth: () => void;
}

export function ReferralPage({
  user,
  settings,
  backLabel = "Back to Chat",
  onBack,
  onOpenAuth,
}: ReferralPageProps) {
  return (
    <div className="min-h-screen bg-[#060926] text-white relative overflow-x-clip pb-28 md:pb-12">
      {/* Ambient Royal Violet & Electric Blue Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#4F46E5]/20 blur-[110px]" />
        <div className="absolute top-24 -right-24 w-[440px] h-[440px] rounded-full bg-[#9333EA]/22 blur-[120px]" />
        <div className="absolute bottom-10 left-1/3 w-[380px] h-[280px] rounded-full bg-[#2563EB]/15 blur-[110px]" />
      </div>

      <main className="relative z-10 max-w-6xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-7 space-y-5">
        {/* Top Translucent Pill Bar */}
        <div className="rounded-full bg-[#0C1245]/85 border border-indigo-400/25 px-4 py-2.5 backdrop-blur-md shadow-[0_8px_22px_rgba(6,10,45,0.45)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[34px] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{backLabel}</span>
          </button>

          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#FACC15] whitespace-nowrap">
            <Gift className="w-4 h-4 text-[#FACC15] shrink-0" />
            <span>Refer &amp; Earn</span>
          </div>
        </div>

        {!user ? (
          <section className="rounded-[28px] border border-cyan-400/40 bg-gradient-to-br from-[#0B154D]/95 via-[#171263]/95 to-[#220E5E]/95 p-6 sm:p-10 text-center space-y-5 shadow-[0_0_36px_rgba(99,102,241,0.3)]">
            <div className="flex justify-center">
              <ReferralHeroGiftArt className="w-36 h-36 sm:w-44 sm:h-44 drop-shadow-[0_10px_24px_rgba(168,85,247,0.45)]" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                Sign In to Unlock Your{" "}
                <span className="text-[#FACC15]">Referral Link</span>
              </h1>
              <p className="text-sm text-indigo-100/85 leading-relaxed">
                Share your unique invite link and earn instant signup bonuses, deposit
                commissions, and ticket purchase rewards straight to your wallet.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[48px] px-7 rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 text-slate-950 text-sm sm:text-base font-extrabold cursor-pointer shadow-[0_8px_24px_rgba(250,204,21,0.35)] transition-all"
            >
              Sign In / Create Account
            </button>
          </section>
        ) : (
          <UserReferralTab
            currencySymbol={settings.currencySymbol || "৳"}
            siteName={settings.siteName}
          />
        )}
      </main>
    </div>
  );
}
