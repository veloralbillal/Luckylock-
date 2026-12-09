import {
  ArrowRight,
  Award,
  Calendar,
  Check,
  Clock,
  Crown,
  Home,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Wallet,
} from "lucide-react";
import { motion } from "motion/react";
import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { useDetailedCountdown } from "../../components/CampaignPrizeVisuals";
import { MobileNotificationBarStrip } from "../../components/LotteryOneMinuteAlertHost";
import { formatTaka } from "../../components/LotteryVisuals";
import {
  LotteryHeroTrophyArt,
  TicketMetricIcon,
  TrophyMetricIcon,
  UsersMetricIcon,
} from "../../components/lottery/LotteryDetailsArtwork";
import { useToast } from "../../components/ToastProvider";
import { UserAvatar } from "../../components/UserAvatar";
import { apiRequest } from "../../lib/api";
import type {
  CampaignDetailsResponse,
  PublicUser,
  TicketRecord,
} from "../../types/lottery";

interface LotteryDetailsPageProps {
  lotterySlugOrId: string;
  currencySymbol: string;
  user: PublicUser | null;
  onBackHome: () => void;
  onRequireAuth: () => void;
  onPurchaseSuccess: (updatedUser: PublicUser) => void;
  onOpenMyLottery: (generatedTickets?: TicketRecord[]) => void;
}

function splitHeadlineGold(title: string): { lead: string; accent: string } {
  const words = (title || "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { lead: "", accent: title };
  if (words.length === 2) return { lead: words[0], accent: words[1] };
  const splitAt = Math.max(1, words.length - 2);
  return {
    lead: words.slice(0, splitAt).join(" "),
    accent: words.slice(splitAt).join(" "),
  };
}

function renderHighlightedDetails(text: string): ReactNode {
  if (!text) return null;
  const regex = /(\b\d[\d,]*(?:\.\d+)?\s*(?:Taka|BDT|USD|USDT)\b|৳\s?\d[\d,]*(?:\.\d+)?)/gi;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (regex.test(part)) {
      regex.lastIndex = 0;
      return (
        <span
          key={idx}
          className="text-[#FACC15] font-semibold underline decoration-[#FACC15]/80 underline-offset-4"
        >
          {part}
        </span>
      );
    }
    regex.lastIndex = 0;
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function formatDateDDMMYYYY(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function LotteryDetailsPage({
  lotterySlugOrId,
  currencySymbol,
  user,
  onBackHome,
  onRequireAuth,
  onPurchaseSuccess,
  onOpenMyLottery,
}: LotteryDetailsPageProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CampaignDetailsResponse | null>(null);

  const [quantity, setQuantity] = useState<number>(1);
  const [purchasing, setPurchasing] = useState(false);
  const [issuedReceipt, setIssuedReceipt] = useState<{
    tickets: TicketRecord[];
    totalAmount: number;
  } | null>(null);

  const loadLottery = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CampaignDetailsResponse>(
        `/api/lotteries/${encodeURIComponent(lotterySlugOrId)}`
      );
      setData(res);
      setQuantity(1);
      setIssuedReceipt(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load lottery details.", "error");
    } finally {
      setLoading(false);
    }
  }, [lotterySlugOrId, showToast]);

  useEffect(() => {
    loadLottery();
  }, [loadLottery]);

  const countdown = useDetailedCountdown(data?.lottery.endAt);
  const lottery = data?.lottery;
  const sym = currencySymbol || "৳";

  const soldCount = lottery?.soldTickets || 0;
  const totalCount = lottery?.totalTickets || 0;
  const availableCount = Math.max(0, totalCount - soldCount);
  const progressPct =
    totalCount > 0 ? Math.min(100, Math.round((soldCount / totalCount) * 100)) : 0;

  const maxBuyable = Math.max(1, Math.min(20, availableCount || 1));
  const safeQuantity = Math.min(maxBuyable, Math.max(1, quantity));
  const estimatedTotal = lottery
    ? Math.round(lottery.entryFee * safeQuantity * 100) / 100
    : 0;

  const handleQuantityChange = (nextQty: number) => {
    if (availableCount <= 0) return;
    setQuantity(Math.min(maxBuyable, Math.max(1, nextQty)));
  };

  const handleWalletCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lottery) return;
    if (lottery.status !== "active") {
      showToast(
        lottery.status === "drawn"
          ? "This lottery has already been drawn. Tickets can no longer be purchased."
          : "This lottery is not currently accepting ticket purchases.",
        "error"
      );
      return;
    }
    if (!user) {
      onRequireAuth();
      return;
    }
    if (availableCount <= 0) {
      showToast("No available tickets remain in this lottery.", "info");
      return;
    }

    setPurchasing(true);
    try {
      const res = await apiRequest<{
        message: string;
        tickets: TicketRecord[];
        totalCost: number;
        user: PublicUser;
        lottery: CampaignDetailsResponse["lottery"];
      }>("/api/tickets/purchase", {
        method: "POST",
        body: {
          lotteryId: lottery.id,
          quantity: safeQuantity,
          paymentMethod: "wallet",
        },
      });
      setData((prev) => (prev ? { ...prev, lottery: res.lottery } : prev));
      setQuantity(1);
      setIssuedReceipt({
        tickets: res.tickets,
        totalAmount: res.totalCost,
      });
      const codes = res.tickets.map((t) => t.ticketNumber).join(", ");
      showToast(`Ticket auto-generated: ${codes}`, "success");
      onPurchaseSuccess(res.user);
      onOpenMyLottery(res.tickets);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Ticket purchase failed.", "error");
    } finally {
      setPurchasing(false);
    }
  };

  if (loading || !data || !lottery) {
    return (
      <div className="min-h-screen bg-[#060926] text-slate-200 flex items-center justify-center p-8">
        <div className="text-center space-y-2">
          <p className="text-sm font-mono text-[#FACC15]">Loading Lottery Details...</p>
          <p className="text-xs text-slate-400">Preparing live pool status and prize structure</p>
        </div>
      </div>
    );
  }

  const isDrawn = lottery.status === "drawn";
  const isActive = lottery.status === "active";
  const insufficientBalance = Boolean(user && user.balance < estimatedTotal);
  const topThreeWinners = data.winners
    .slice()
    .sort((a, b) => a.rankPosition - b.rankPosition)
    .slice(0, 3);
  const headlineParts = splitHeadlineGold(lottery.name);

  const statusBadgeText = isDrawn
    ? "Closed"
    : isActive
    ? "Active Pool"
    : lottery.status.charAt(0).toUpperCase() + lottery.status.slice(1);

  const prizeBreakdownCard = (
    <div className="rounded-[22px] border border-indigo-400/25 bg-[#0B103B]/95 overflow-hidden shadow-[0_12px_32px_rgba(4,7,32,0.5)]">
      <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Award className="w-5 h-5 text-[#FACC15] shrink-0" />
          <h2 className="text-base font-extrabold text-white">Prize Tiers &amp; Payouts</h2>
        </div>
        <span className="text-xs font-mono text-indigo-200/80 tabular-nums">
          {data.prizes.length} {data.prizes.length === 1 ? "Tier" : "Tiers"}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#070B2B] text-xs text-indigo-200/75 border-b border-white/10">
            <tr>
              <th className="py-3 px-5 text-left font-semibold">Rank</th>
              <th className="py-3 px-5 text-left font-semibold">Prize Tier</th>
              <th className="py-3 px-5 text-right font-semibold">Winners</th>
              <th className="py-3 px-5 text-right font-semibold">Payout</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {data.prizes.map((tier) => (
              <tr key={tier.id} className="hover:bg-white/5 transition-colors">
                <td className="py-3.5 px-5 font-mono font-bold text-[#FACC15] tabular-nums">
                  #{tier.rankPosition}
                </td>
                <td className="py-3.5 px-5 font-semibold text-white">{tier.title}</td>
                <td className="py-3.5 px-5 text-right font-mono tabular-nums text-indigo-200">
                  {tier.winnersCount}
                </td>
                <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums text-[#22C55E]">
                  {formatTaka(tier.amount, sym)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const rulesCard = (
    <div className="rounded-[22px] border border-indigo-400/25 bg-[#0B103B]/95 p-5 sm:p-6 space-y-4 shadow-[0_12px_32px_rgba(4,7,32,0.5)]">
      <div className="flex items-center gap-2.5 pb-3 border-b border-white/10">
        <ShieldCheck className="w-5 h-5 text-[#22C55E] shrink-0" />
        <h2 className="text-base font-extrabold text-white">Draw Rules &amp; Fairness</h2>
      </div>
      <ol className="space-y-3.5 text-sm text-indigo-100/85 leading-relaxed">
        <li className="flex items-start gap-3">
          <span className="font-mono text-xs font-bold text-[#FACC15] pt-0.5 shrink-0">01.</span>
          <span>
            Every ticket code is randomly assigned by the Auto Ticket Generator upon purchase—manual
            number picking is disabled to guarantee unbiased distribution.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="font-mono text-xs font-bold text-[#FACC15] pt-0.5 shrink-0">02.</span>
          <span>
            This pool is strictly capped at{" "}
            <strong className="font-mono text-white tabular-nums">
              {totalCount.toLocaleString()}
            </strong>{" "}
            tickets at{" "}
            <strong className="font-mono text-[#FACC15] tabular-nums">
              {formatTaka(lottery.entryFee, sym)}
            </strong>{" "}
            per ticket, paid directly from your Main Wallet.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="font-mono text-xs font-bold text-[#FACC15] pt-0.5 shrink-0">03.</span>
          <span>
            Purchased tickets appear instantly in your <strong className="text-white">My Lottery</strong>{" "}
            section with unique serial numbers and timestamps.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="font-mono text-xs font-bold text-[#FACC15] pt-0.5 shrink-0">04.</span>
          <span>
            Once the draw completes, ticket sales close permanently and the Top 3 Winners are
            published with a verifiable cryptographic SHA-256 audit hash.
          </span>
        </li>
      </ol>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060926] text-white relative overflow-x-clip pb-24 md:pb-12">
      {/* Ambient Royal Violet & Electric Blue Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#4F46E5]/20 blur-[110px]" />
        <div className="absolute top-24 -right-24 w-[440px] h-[440px] rounded-full bg-[#9333EA]/22 blur-[120px]" />
        <div className="absolute bottom-10 left-1/3 w-[380px] h-[280px] rounded-full bg-[#2563EB]/15 blur-[110px]" />
      </div>

      {/* Hero Stage */}
      <section className="relative z-10 max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-7 space-y-5 sm:space-y-6">
        {/* Top Translucent Breadcrumb Pill Bar */}
        <div className="rounded-full bg-[#0C1245]/85 border border-indigo-400/25 px-3.5 py-2 backdrop-blur-md shadow-[0_8px_22px_rgba(6,10,45,0.45)] flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[32px] inline-flex items-center gap-1.5 font-semibold text-white hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Back to Home</span>
          </button>

          <span aria-hidden="true" className="text-indigo-300/35 select-none">
            |
          </span>

          <span className="font-semibold text-indigo-100 truncate text-center">
            {lottery.category}
          </span>

          <span aria-hidden="true" className="text-indigo-300/35 select-none">
            |
          </span>

          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
              isActive
                ? "bg-emerald-500/20 border border-emerald-400/45 text-emerald-300"
                : "bg-gradient-to-r from-[#5B21B6] to-[#4F46E5] border border-violet-300/35 text-white shadow-xs"
            }`}
          >
            {statusBadgeText}
          </span>
        </div>

        {/* Trophy & Title Showcase */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col sm:flex-row items-center gap-4 sm:gap-8 pt-1"
        >
          {/* Left Trophy + Laurel Art */}
          <div className="flex items-center gap-3.5 sm:gap-7 w-full">
            <LotteryHeroTrophyArt className="w-32 h-32 sm:w-44 sm:h-44 -ml-2 sm:ml-0" />

            {/* Right Title, Crown & Highlighted Description */}
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-center sm:justify-start">
                <Crown className="w-7 h-7 sm:w-8 sm:h-8 text-[#FACC15] fill-[#FACC15]/85 drop-shadow-[0_0_10px_rgba(250,204,21,0.55)]" />
              </div>

              <h1
                className="font-extrabold tracking-tight leading-[1.12] text-balance"
                style={{ fontSize: "clamp(1.45rem, 3.2vw, 2.55rem)" }}
              >
                {headlineParts.lead && (
                  <span className="text-white">{headlineParts.lead} </span>
                )}
                <span className="text-[#FACC15]">{headlineParts.accent}</span>
              </h1>

              <p className="text-[12px] sm:text-[15px] text-indigo-100/90 leading-relaxed max-w-2xl">
                {renderHighlightedDetails(lottery.details)}
              </p>
            </div>
          </div>
        </motion.div>

        {/* 2x2 Glowing Glass Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: Grand Prize */}
          <div className="rounded-[20px] border border-[#A855F7]/65 bg-gradient-to-br from-[#17124C]/95 to-[#0B113A]/95 px-3.5 py-3.5 sm:px-5 sm:py-4 shadow-[0_0_24px_rgba(168,85,247,0.2)] flex items-center gap-3">
            <TrophyMetricIcon className="w-10 h-10 sm:w-12 sm:h-12" />
            <div className="min-w-0">
              <p className="text-[11.5px] sm:text-xs font-semibold text-indigo-100/85">
                Grand Prize
              </p>
              <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-[#FACC15] tabular-nums truncate">
                {formatTaka(lottery.prizeAmount, sym)}
              </p>
            </div>
          </div>

          {/* Card 2: Ticket Price */}
          <div className="rounded-[20px] border border-[#38BDF8]/55 bg-gradient-to-br from-[#0A1E5A]/95 to-[#07113B]/95 px-3.5 py-3.5 sm:px-5 sm:py-4 shadow-[0_0_20px_rgba(56,189,248,0.16)] flex items-center gap-3">
            <TicketMetricIcon className="w-10 h-10 sm:w-12 sm:h-12" />
            <div className="min-w-0">
              <p className="text-[11.5px] sm:text-xs font-semibold text-indigo-100/85">
                Ticket Price
              </p>
              <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-white tabular-nums truncate">
                {formatTaka(lottery.entryFee, sym)}
              </p>
            </div>
          </div>

          {/* Card 3: Tickets Sold */}
          <div className="rounded-[20px] border border-[#2DD4BF]/55 bg-gradient-to-br from-[#0B224A]/95 to-[#071336]/95 px-3.5 py-3.5 sm:px-5 sm:py-4 shadow-[0_0_20px_rgba(45,212,191,0.14)] flex items-center gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#22C55E] text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(34,197,94,0.4)]">
              <Check className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] sm:text-xs font-semibold text-indigo-100/85">
                Tickets Sold
              </p>
              <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-[#22C55E] tabular-nums truncate">
                {soldCount.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Card 4: Remaining */}
          <div className="rounded-[20px] border border-[#8B5CF6]/60 bg-gradient-to-br from-[#1D1252]/95 to-[#0C0F3D]/95 px-3.5 py-3.5 sm:px-5 sm:py-4 shadow-[0_0_22px_rgba(139,92,246,0.2)] flex items-center gap-3">
            <UsersMetricIcon className="w-10 h-10 sm:w-12 sm:h-12" />
            <div className="min-w-0">
              <p className="text-[11.5px] sm:text-xs font-semibold text-indigo-100/85">
                Remaining
              </p>
              <p className="mt-0.5 font-mono text-lg sm:text-2xl font-extrabold text-white tabular-nums truncate">
                {availableCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Closing Countdown Neon Panel */}
        <div className="rounded-[22px] border border-[#A855F7]/65 bg-gradient-to-br from-[#101048]/95 via-[#0B1242]/95 to-[#1F0F5A]/95 p-4 sm:p-6 shadow-[0_0_32px_rgba(139,92,246,0.22)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#FACC15]">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Closing Countdown</span>
            </span>
            <span className="font-mono text-xs sm:text-sm font-semibold text-indigo-100 tabular-nums">
              {formatDateDDMMYYYY(lottery.endAt)}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center">
            {[
              { label: "Days", val: countdown.days },
              { label: "Hours", val: countdown.hours },
              { label: "Mins", val: countdown.minutes },
              { label: "Secs", val: countdown.seconds },
            ].map((u) => (
              <div
                key={u.label}
                className="rounded-2xl border border-indigo-400/30 bg-[#080B2B]/90 py-3 px-1.5 shadow-inner"
              >
                <p className="font-mono text-xl sm:text-2xl font-extrabold text-white leading-tight tabular-nums">
                  {u.val}
                </p>
                <p className="text-[11px] font-bold text-[#FACC15] mt-0.5">{u.label}</p>
              </div>
            ))}
          </div>

          {/* Pool Capacity Bar & Open/Draw Dates */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-indigo-100/85 tabular-nums">
              <span>
                Pool Capacity ({soldCount.toLocaleString()} / {totalCount.toLocaleString()})
              </span>
              <span className="font-mono font-bold text-[#FACC15]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isDrawn
                    ? "bg-[#FACC15]"
                    : "bg-gradient-to-r from-[#FACC15] via-[#A855F7] to-[#22C55E]"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 text-[11px] sm:text-xs text-indigo-200/75 tabular-nums">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                <span>Open: {formatDateDDMMYYYY(lottery.startAt)}</span>
              </div>
              <div className="flex items-center gap-1.5 justify-end">
                <Calendar className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                <span>Draw: {formatDateDDMMYYYY(lottery.endAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="relative z-10 max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
        {isActive && (
          <MobileNotificationBarStrip
            compact
            sampleLotteryName={lottery.name}
            sampleLotterySlug={lottery.slug}
          />
        )}

        {/* Completed Draw: Official Top 3 Winners Podium */}
        {(isDrawn || (data.result && topThreeWinners.length > 0)) && (
          <section className="relative overflow-hidden rounded-[22px] border border-[#FACC15]/40 bg-gradient-to-br from-[#12164D]/95 via-[#0B103B]/95 to-[#180E4A]/95 text-white p-5 sm:p-7 space-y-5 shadow-[0_14px_34px_rgba(4,7,32,0.55)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FACC15]/85 to-transparent"
            />
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center text-[#FACC15] shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-white">
                    Official Top 3 Winners · Draw Completed
                  </h2>
                  <p className="text-xs text-indigo-200/80 mt-0.5">
                    Ticket purchasing is permanently closed for this draw
                    {data.result
                      ? ` · Total Payout ${formatTaka(data.result.totalPayout, sym)}`
                      : ""}
                  </p>
                </div>
              </div>
              {data.result && (
                <span className="font-mono text-xs text-emerald-400/95 tabular-nums">
                  SHA-256: {data.result.drawSeedHash.slice(0, 20)}...
                </span>
              )}
            </div>

            {topThreeWinners.length === 0 ? (
              <p className="text-sm text-indigo-200/75 py-4">Winner records are being finalized.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {topThreeWinners.map((w) => (
                  <div
                    key={w.id}
                    className={`rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-4 ${
                      w.rankPosition === 1
                        ? "border-[#FACC15]/55 bg-[#191E5A]"
                        : "border-indigo-400/20 bg-[#0D1344]"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <UserAvatar
                        src={w.winnerAvatar}
                        name={w.winnerFullName || w.username}
                        size="md"
                        className="border-2 border-[#FACC15]/60 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-[#FACC15] font-bold inline-flex items-center gap-1">
                          {w.rankPosition === 1 && <Crown className="w-3.5 h-3.5 text-[#FACC15]" />}
                          #{w.rankPosition} · {w.prizeTitle}
                        </p>
                        <p className="text-sm font-bold font-mono text-white truncate mt-0.5">
                          @{w.username}
                        </p>
                        <p className="text-xs text-indigo-200/70 truncate mt-0.5">
                          {w.winnerFullName || w.username} · {w.ticketNumber}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-indigo-200/70">Won</p>
                      <p className="font-mono text-base font-extrabold text-[#22C55E] tabular-nums">
                        {formatTaka(w.prizeAmount, sym)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Active Lottery: Focused Auto Ticket Generator Checkout + Prize & Rules */}
        {isActive ? (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Prize Payout Table + Draw Rules */}
            <div className="lg:col-span-7 space-y-6 order-2 lg:order-1">
              {prizeBreakdownCard}
              {rulesCard}
            </div>

            {/* Right Column: Flagship Auto Ticket Generator & Buy Lottery Card */}
            <aside className="lg:col-span-5 lg:sticky lg:top-20 order-1 lg:order-2 overflow-hidden rounded-[22px] border border-[#A855F7]/45 bg-[#0B103B] text-white shadow-[0_14px_34px_rgba(4,7,32,0.55)]">
              <div
                aria-hidden="true"
                className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#FACC15]/85 to-transparent"
              />

              <div className="px-5 sm:px-6 pt-5 pb-5 border-b border-white/10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold text-white tracking-tight">Buy Lottery</h2>
                    <p className="mt-1 text-xs text-[#FACC15] inline-flex items-center gap-1.5 font-semibold">
                      <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                      Instant Auto Ticket Generator
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-indigo-200/70">Available</p>
                    <p className="font-mono text-sm font-bold text-[#22C55E] tabular-nums">
                      {availableCount.toLocaleString()} left
                    </p>
                  </div>
                </div>

                {/* Auto-Assigned Ticket Preview Stub */}
                <div className="mt-4 rounded-xl border border-dashed border-[#A855F7]/50 bg-[#060926]/90 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Ticket className="w-4 h-4 text-[#FACC15] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-white tracking-wide">
                        LW-AUTO-{String(safeQuantity).padStart(2, "0")}X
                      </p>
                      <p className="text-[11px] text-indigo-200/70 truncate">
                        Unique random ticket code generated on checkout
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#FACC15] shrink-0">
                    Auto
                  </span>
                </div>
              </div>

              {/* Body Controls */}
              <div className="p-5 sm:p-6 space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121852] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-white">Ticket Quantity</p>
                      <p className="text-[11px] text-indigo-200/70">Max {maxBuyable} per order</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-label="Decrease ticket quantity"
                        disabled={availableCount === 0 || safeQuantity <= 1}
                        onClick={() => handleQuantityChange(safeQuantity - 1)}
                        className="w-10 h-10 rounded-xl border border-white/15 bg-[#060926] hover:border-[#FACC15]/60 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-mono text-lg font-bold w-8 text-center text-white tabular-nums">
                        {safeQuantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase ticket quantity"
                        disabled={availableCount === 0 || safeQuantity >= maxBuyable}
                        onClick={() => handleQuantityChange(safeQuantity + 1)}
                        className="w-10 h-10 rounded-xl border border-white/15 bg-[#060926] hover:border-[#FACC15]/60 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[1, 3, 5, 10].map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        disabled={availableCount < qty}
                        onClick={() => handleQuantityChange(qty)}
                        className={`min-h-[42px] rounded-xl border text-xs font-mono font-bold cursor-pointer disabled:opacity-35 transition-colors tabular-nums ${
                          safeQuantity === qty
                            ? "bg-[#FACC15] text-slate-950 border-[#FEF08A]"
                            : "bg-[#121852] text-indigo-100 border-white/10 hover:border-[#FACC15]/50"
                        }`}
                      >
                        {qty} Ticket{qty > 1 ? "s" : ""}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Transparent Order Summary */}
                <div className="rounded-xl border border-white/10 bg-[#060926]/85 p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between text-indigo-200/75">
                    <span>Entry Fee × {safeQuantity}</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatTaka(lottery.entryFee, sym)} × {safeQuantity}
                    </span>
                  </div>
                  <div className="flex justify-between text-indigo-200/75">
                    <span>Payment Method</span>
                    <span className="font-semibold text-[#22C55E] inline-flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5" /> Main Wallet
                    </span>
                  </div>
                  <div className="flex justify-between text-indigo-200/75">
                    <span>Wallet Balance</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        insufficientBalance ? "text-rose-400" : "text-[#22C55E]"
                      }`}
                    >
                      {user ? formatTaka(user.balance, sym) : "Sign In Required"}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline pt-3 border-t border-white/10">
                    <span className="text-sm font-bold text-white">Total Payable</span>
                    <span className="font-mono text-xl font-extrabold text-[#FACC15] tabular-nums">
                      {formatTaka(estimatedTotal, sym)}
                    </span>
                  </div>
                </div>

                {insufficientBalance && (
                  <p className="text-xs text-rose-300 leading-relaxed">
                    Your Main Wallet balance is below {formatTaka(estimatedTotal, sym)}. Please add
                    funds in the <strong className="text-white">Wallet</strong> tab before buying.
                  </p>
                )}

                <form onSubmit={handleWalletCheckout}>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={purchasing || availableCount === 0}
                    className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 font-extrabold px-5 py-3.5 text-sm transition-all cursor-pointer disabled:opacity-55 shadow-[0_12px_28px_-8px_rgba(250,204,21,0.55)]"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>
                      {availableCount === 0
                        ? "Sold Out"
                        : purchasing
                        ? "Generating Tickets..."
                        : !user
                        ? "Sign In to Buy Lottery"
                        : `Buy Lottery (${safeQuantity}) · ${formatTaka(estimatedTotal, sym)}`}
                    </span>
                    {!purchasing && availableCount > 0 && <ArrowRight className="w-4 h-4" />}
                  </motion.button>
                </form>

                {issuedReceipt && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-4 space-y-2.5 text-xs">
                    <p className="font-bold text-emerald-300 flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      Auto-Generated {issuedReceipt.tickets.length} Ticket(s)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {issuedReceipt.tickets.map((t) => (
                        <span
                          key={t.id}
                          className="font-mono font-semibold bg-[#060926] border border-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded"
                        >
                          {t.ticketNumber}
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenMyLottery(issuedReceipt.tickets)}
                      className="w-full min-h-[42px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                    >
                      Open My Lottery
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </section>
        ) : (
          /* Non-Active (Drawn / Closed / Scheduled) — Clean 2-Column Prize & Rules */
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            <div className="lg:col-span-6">{prizeBreakdownCard}</div>
            <div className="lg:col-span-6">{rulesCard}</div>
          </section>
        )}
      </main>
    </div>
  );
}
