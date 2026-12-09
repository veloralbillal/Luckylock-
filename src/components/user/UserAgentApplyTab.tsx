import {
  ArrowDown,
  Briefcase,
  Calculator,
  CheckCircle2,
  Clock,
  Crosshair,
  DollarSign,
  Gift,
  Infinity as InfinityIcon,
  Loader2,
  MapPin,
  Percent,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";
import { apiRequest, getClientDeviceFingerprint, getClientDeviceToken } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import type {
  AgentApplication,
  AgentProgramConfig,
  DistrictAgent,
  PublicUser,
  UserAgentApplyResponse,
} from "../../types/lottery";

interface UserAgentApplyTabProps {
  user: PublicUser;
  currencySymbol: string;
  siteName: string;
  initialProgram?: AgentProgramConfig;
  onApplicationSubmitted?: () => void;
}

const DIVISIONS = [
  "Dhaka",
  "Chattogram",
  "Rajshahi",
  "Khulna",
  "Barishal",
  "Sylhet",
  "Rangpur",
  "Mymensingh",
];

const CHANNELS = ["bKash", "Nagad", "Rocket", "Upay", "Bank"];

export function UserAgentApplyTab({
  user,
  currencySymbol,
  siteName,
  initialProgram,
  onApplicationSubmitted,
}: UserAgentApplyTabProps) {
  const { showToast } = useToast();
  const applyFormRef = useRef<HTMLElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [applications, setApplications] = useState<AgentApplication[]>([]);
  const [linkedAgent, setLinkedAgent] = useState<DistrictAgent | null>(null);
  const [program, setProgram] = useState<UserAgentApplyResponse["program"]>({
    applicationsOpen: initialProgram?.applicationsOpen ?? true,
    masterCommissionRate: initialProgram?.masterCommissionRate ?? 4.5,
    subAgentCommissionRate: initialProgram?.subAgentCommissionRate ?? 2.5,
    masterOverrideRate: initialProgram?.masterOverrideRate ?? 1.0,
    accountCreateBonusEnabled: initialProgram?.accountCreateBonusEnabled ?? true,
    accountCreateBonusAmount: initialProgram?.accountCreateBonusAmount ?? 50,
    referralBonusEnabled: initialProgram?.referralBonusEnabled ?? true,
    referralFixedBonus: initialProgram?.referralFixedBonus ?? 100,
    referralDepositPercent: initialProgram?.referralDepositPercent ?? 2.0,
    referralTicketPercent: initialProgram?.referralTicketPercent ?? 1.5,
    lifetimeIncomeEnabled: initialProgram?.lifetimeIncomeEnabled ?? true,
    lifetimeIncomePercent: initialProgram?.lifetimeIncomePercent ?? 1.5,
    lifetimeIncomeNote:
      initialProgram?.lifetimeIncomeNote ??
      "Agents earn lifetime recurring revenue share from every active player & sub-agent they onboard.",
    minCapitalRecommended: initialProgram?.minCapitalRecommended ?? 10000,
    programHeadline:
      initialProgram?.programHeadline ??
      "Become an Official Agent & Earn Commission + Lifetime Income",
    programRules:
      initialProgram?.programRules ??
      "Keep your agent desk active with verified MFS numbers, process orders promptly, and maintain transparent player support.",
    updatedAt: initialProgram?.updatedAt ?? "",
    currencySymbol,
  });

  // Profit Calculator State
  const [calcTier, setCalcTier] = useState<"agent" | "sub_agent">("agent");
  const [calcDailyVolume, setCalcDailyVolume] = useState<number>(50000);
  const [calcSubAgentDailyVolume, setCalcSubAgentDailyVolume] = useState<number>(25000);
  const [calcMonthlyAccounts, setCalcMonthlyAccounts] = useState<number>(15);
  const [calcMonthlyReferrals, setCalcMonthlyReferrals] = useState<number>(20);

  // Application Form State
  const [desiredTier, setDesiredTier] = useState<"agent" | "sub_agent">("agent");
  const [fullName, setFullName] = useState(user.fullName || "");
  const [desiredUsername, setDesiredUsername] = useState(user.username || "");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState(user.phone || "");
  const [whatsapp, setWhatsapp] = useState(user.phone || "");
  const [contactEmail, setContactEmail] = useState(user.email || "");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [selectedChannels, setSelectedChannels] = useState<string[]>(["bKash", "Nagad"]);
  const [estimatedDailyVolume, setEstimatedDailyVolume] = useState("50000");
  const [initialCapital, setInitialCapital] = useState("15000");
  const [experienceNote, setExperienceNote] = useState("");

  // Optional Browser GPS Coordinates
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");
  const [gpsLat, setGpsLat] = useState<number | null>(null);
  const [gpsLon, setGpsLon] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState("");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<UserAgentApplyResponse>("/api/user/agent-applications");
      setApplications(res.applications || []);
      setLinkedAgent(res.linkedAgent || null);
      if (res.program) setProgram(res.program);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not load Agent program details.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useRealtimeEvents(["admin:agent_applications_updated", "ws:reconnected"], () => {
    void loadStatus();
  });

  const activeRate =
    calcTier === "agent" ? program.masterCommissionRate : program.subAgentCommissionRate;

  const profitCalc = useMemo(() => {
    const ownDaily = Math.round((calcDailyVolume * activeRate) / 100);
    const overrideDaily =
      calcTier === "agent"
        ? Math.round((calcSubAgentDailyVolume * program.masterOverrideRate) / 100)
        : 0;
    const totalDaily = ownDaily + overrideDaily;
    const accountBonusMonthly = program.accountCreateBonusEnabled
      ? Math.round(calcMonthlyAccounts * program.accountCreateBonusAmount)
      : 0;
    const referralFixedMonthly = program.referralBonusEnabled
      ? Math.round(calcMonthlyReferrals * program.referralFixedBonus)
      : 0;
    const lifetimeMonthlyEst = program.lifetimeIncomeEnabled
      ? Math.round(((calcDailyVolume * 30 * 0.25) * program.lifetimeIncomePercent) / 100)
      : 0;
    const monthly =
      totalDaily * 30 + accountBonusMonthly + referralFixedMonthly + lifetimeMonthlyEst;
    return {
      ownDaily,
      overrideDaily,
      totalDaily,
      weekly: totalDaily * 7,
      accountBonusMonthly,
      referralFixedMonthly,
      lifetimeMonthlyEst,
      monthly,
    };
  }, [
    activeRate,
    calcDailyVolume,
    calcMonthlyAccounts,
    calcMonthlyReferrals,
    calcSubAgentDailyVolume,
    calcTier,
    program.accountCreateBonusAmount,
    program.accountCreateBonusEnabled,
    program.lifetimeIncomeEnabled,
    program.lifetimeIncomePercent,
    program.masterOverrideRate,
    program.referralBonusEnabled,
    program.referralFixedBonus,
  ]);

  const pendingApp = applications.find((a) => a.status === "pending") || null;
  const isAlreadyAgent = user.role === "agent" || user.role === "sub_agent" || Boolean(linkedAgent);

  const toggleChannel = (channel: string) => {
    setSelectedChannels((prev) => {
      if (prev.includes(channel)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== channel);
      }
      return [...prev, channel];
    });
  };

  const handleCaptureGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("error");
      setGpsError("Geolocation is not supported in this browser.");
      return;
    }
    setGpsStatus("locating");
    setGpsError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(Math.round(pos.coords.latitude * 1e6) / 1e6);
        setGpsLon(Math.round(pos.coords.longitude * 1e6) / 1e6);
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsStatus("ready");
        showToast("GPS coordinates captured for verification.", "success");
      },
      (err) => {
        setGpsStatus("error");
        setGpsError(err.message || "Location permission was denied.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const screenResolution =
        typeof window !== "undefined" && window.screen
          ? `${window.screen.width}x${window.screen.height} (${window.devicePixelRatio || 1}x)`
          : "Unknown";
      const clientTimezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown";
      const language =
        typeof navigator !== "undefined" ? navigator.language || "Unknown" : "Unknown";

      await apiRequest("/api/user/agent-applications", {
        method: "POST",
        body: JSON.stringify({
          desiredTier,
          fullName: fullName.trim(),
          desiredUsername: desiredUsername.trim().replace(/^@+/, "").toLowerCase(),
          businessName: businessName.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim() || phone.trim(),
          contactEmail: contactEmail.trim(),
          division,
          district: district.trim(),
          address: address.trim(),
          channels: selectedChannels,
          estimatedDailyVolume: Number(estimatedDailyVolume) || 0,
          initialCapital: Number(initialCapital) || 0,
          experienceNote: experienceNote.trim(),
          gpsLat,
          gpsLon,
          gpsAccuracy,
          screenResolution,
          clientTimezone,
          language,
          deviceFingerprint: getClientDeviceFingerprint(),
          deviceToken: getClientDeviceToken(),
        }),
      });

      showToast(
        "Your Agent application has been submitted! Admin will review your details shortly.",
        "success"
      );
      await loadStatus();
      onApplicationSubmitted?.();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not submit agent application.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. HERO PROGRAM OVERVIEW + INSTANT APPLY CTA */}
      <section className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#07112A] via-[#0E1E46] to-[#081330] text-white p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <Briefcase className="w-4 h-4" />
              <span>{siteName} Official Agent Partner Program</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              {program.programHeadline}
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
              Official Agents act as trusted local Cash-In (Deposit) &amp; Cash-Out (Withdrawal)
              desks. Earn direct transaction commissions, account creation bonuses, referral rewards,
              and recurring lifetime income managed transparently by Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isAlreadyAgent && !pendingApp && program.applicationsOpen && (
              <button
                type="button"
                onClick={() =>
                  applyFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071128] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <span>Apply Now</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadStatus()}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 4-Card Live Earnings Structure Controlled by Admin */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5" />
              Order Commission
            </p>
            <p className="font-mono text-lg font-black text-white tabular-nums">
              {program.masterCommissionRate}% / {program.subAgentCommissionRate}%
            </p>
            <p className="text-[11px] text-slate-200/85 leading-snug">
              Master {program.masterCommissionRate}% · Sub-Agent {program.subAgentCommissionRate}%
              {program.masterOverrideRate > 0 ? ` (+${program.masterOverrideRate}% team override)` : ""}
            </p>
          </div>

          <div className="rounded-xl border border-sky-400/35 bg-sky-950/35 p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              Account Creation
            </p>
            <p className="font-mono text-lg font-black text-white tabular-nums">
              {program.accountCreateBonusEnabled
                ? formatTaka(program.accountCreateBonusAmount, currencySymbol)
                : "Paused"}
            </p>
            <p className="text-[11px] text-slate-200/85 leading-snug">
              {program.accountCreateBonusEnabled
                ? `Instant ${formatTaka(program.accountCreateBonusAmount, currencySymbol)} bonus per new sub-agent/account onboarded`
                : "Account creation bonus is currently paused by Admin"}
            </p>
          </div>

          <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" />
              Referral Rewards
            </p>
            <p className="font-mono text-lg font-black text-white tabular-nums">
              {program.referralBonusEnabled
                ? `${formatTaka(program.referralFixedBonus, currencySymbol)} + ${program.referralDepositPercent}%`
                : "Paused"}
            </p>
            <p className="text-[11px] text-slate-200/85 leading-snug">
              {program.referralBonusEnabled
                ? `${formatTaka(program.referralFixedBonus, currencySymbol)} signup + ${program.referralDepositPercent}% deposit & ${program.referralTicketPercent}% ticket play`
                : "Referral rewards are currently paused by Admin"}
            </p>
          </div>

          <div className="rounded-xl border border-purple-400/35 bg-purple-950/35 p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
              <InfinityIcon className="w-3.5 h-3.5" />
              Lifetime Income
            </p>
            <p className="font-mono text-lg font-black text-white tabular-nums">
              {program.lifetimeIncomeEnabled
                ? `Yes (${program.lifetimeIncomePercent}%)`
                : "No (Disabled)"}
            </p>
            <p className="text-[11px] text-slate-200/85 leading-snug line-clamp-2">
              {program.lifetimeIncomeEnabled
                ? program.lifetimeIncomeNote
                : "Lifetime recurring share is currently turned off"}
            </p>
          </div>
        </div>

        {/* Tier Comparison Strip */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-emerald-400/30 bg-white/[0.04] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Master Agent (District Desk)
              </h3>
              <span className="font-mono text-sm font-black text-white tabular-nums">
                {program.masterCommissionRate}% Commission
              </span>
            </div>
            <p className="text-xs text-slate-200/85 leading-relaxed">
              Full district listing with verified badge, direct player deposits &amp; withdrawals,
              plus <strong className="text-emerald-300">{program.masterOverrideRate}% override</strong>{" "}
              on Sub-Agents. Recommended Float:{" "}
              <strong className="font-mono">{formatTaka(program.minCapitalRecommended, currencySymbol)}+</strong>.
            </p>
          </div>

          <div className="rounded-xl border border-sky-400/30 bg-white/[0.04] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-sky-300 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4" />
                Sub-Agent (Local Desk)
              </h3>
              <span className="font-mono text-sm font-black text-white tabular-nums">
                {program.subAgentCommissionRate}% Commission
              </span>
            </div>
            <p className="text-xs text-slate-200/85 leading-relaxed">
              Fast onboarding with smaller float capital. Handle bKash, Nagad, Rocket &amp; Upay
              orders locally and upgrade to Master Agent anytime.
            </p>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE PROFIT & COMMISSION CALCULATOR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4 text-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-700" />
              Agent Profit &amp; Lifetime Income Estimator
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Calculate your daily &amp; monthly earnings including commissions, account creation, referrals &amp; lifetime share
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setCalcTier("agent")}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                calcTier === "agent"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Master ({program.masterCommissionRate}%)
            </button>
            <button
              type="button"
              onClick={() => setCalcTier("sub_agent")}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                calcTier === "sub_agent"
                  ? "bg-sky-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sub-Agent ({program.subAgentCommissionRate}%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Daily Order Volume</span>
              <span className="font-mono text-sm text-emerald-700 tabular-nums">
                {formatTaka(calcDailyVolume, currencySymbol)} / day
              </span>
            </div>
            <input
              type="range"
              min={5000}
              max={500000}
              step={5000}
              value={calcDailyVolume}
              onChange={(e) => setCalcDailyVolume(Number(e.target.value))}
              className="w-full accent-emerald-700 cursor-pointer"
            />
          </div>

          {calcTier === "agent" ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Sub-Agent Volume ({program.masterOverrideRate}% override)</span>
                <span className="font-mono text-sm text-sky-700 tabular-nums">
                  {formatTaka(calcSubAgentDailyVolume, currencySymbol)} / day
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={500000}
                step={5000}
                value={calcSubAgentDailyVolume}
                onChange={(e) => setCalcSubAgentDailyVolume(Number(e.target.value))}
                className="w-full accent-sky-700 cursor-pointer"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 flex flex-col justify-center space-y-1">
              <p className="text-xs font-bold text-sky-900">Sub-Agent Earnings Formula</p>
              <p className="text-xs text-sky-800 leading-relaxed">
                Earn <span className="font-mono font-bold">{program.subAgentCommissionRate}%</span>{" "}
                on every Cash-In &amp; Cash-Out order processed through your desk.
              </p>
            </div>
          )}

          {program.accountCreateBonusEnabled && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>New Accounts Created / Month</span>
                <span className="font-mono text-sm text-slate-900 tabular-nums">
                  {calcMonthlyAccounts} accts ({formatTaka(profitCalc.accountBonusMonthly, currencySymbol)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={calcMonthlyAccounts}
                onChange={(e) => setCalcMonthlyAccounts(Number(e.target.value))}
                className="w-full accent-slate-800 cursor-pointer"
              />
            </div>
          )}

          {program.referralBonusEnabled && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Monthly Player Referrals</span>
                <span className="font-mono text-sm text-amber-800 tabular-nums">
                  {calcMonthlyReferrals} refs ({formatTaka(profitCalc.referralFixedMonthly, currencySymbol)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                step={1}
                value={calcMonthlyReferrals}
                onChange={(e) => setCalcMonthlyReferrals(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
              Daily Order Profit
            </p>
            <p className="mt-1 text-xl font-black font-mono text-emerald-700 tabular-nums">
              {formatTaka(profitCalc.totalDaily, currencySymbol)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Percent className="w-3.5 h-3.5 text-sky-700" />
              Weekly Order Profit
            </p>
            <p className="mt-1 text-xl font-black font-mono text-slate-900 tabular-nums">
              {formatTaka(profitCalc.weekly, currencySymbol)}
            </p>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
            <p className="text-xs text-amber-900 flex items-center gap-1 font-semibold">
              <TrendingUp className="w-3.5 h-3.5 text-amber-700" />
              Total Est. Monthly Income
            </p>
            <p className="mt-1 text-xl font-black font-mono text-amber-800 tabular-nums">
              {formatTaka(profitCalc.monthly, currencySymbol)}
            </p>
            {program.lifetimeIncomeEnabled && profitCalc.lifetimeMonthlyEst > 0 && (
              <p className="text-[11px] text-amber-900/85 font-mono tabular-nums mt-0.5">
                Includes ~{formatTaka(profitCalc.lifetimeMonthlyEst, currencySymbol)} lifetime share
              </p>
            )}
          </div>
        </div>

        {program.programRules && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
            <strong className="text-slate-800">Program Guidelines:</strong> {program.programRules}
          </p>
        )}
      </section>

      {/* 3. ACTIVE AGENT STATUS OR SUBMITTED APPLICATION TRACKER */}
      {isAlreadyAgent && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 space-y-2 text-slate-900">
          <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-base">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            <span>
              Your Account is Active as{" "}
              {(linkedAgent?.tier || user.role) === "sub_agent" ? "Official Sub-Agent" : "Official Master Agent"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-emerald-900/90">
            Agent Handle: <strong className="font-mono">@{linkedAgent?.username || user.username}</strong>
            {linkedAgent?.district ? ` · District: ${linkedAgent.district} (${linkedAgent.division})` : ""}
            {typeof linkedAgent?.commissionRate === "number"
              ? ` · Commission Rate: ${linkedAgent.commissionRate}%`
              : ""}
          </p>
          <p className="text-xs text-emerald-800">
            Open the <strong>Agent Portal</strong> button in your header menu to manage player Cash-In/Cash-Out requests.
          </p>
        </section>
      )}

      {applications.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 text-slate-900">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            Your Agent Applications ({applications.length})
          </h3>
          <div className="space-y-3">
            {applications.map((app) => (
              <div
                key={app.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  app.status === "approved"
                    ? "border-emerald-200 bg-emerald-50/50"
                    : app.status === "rejected"
                      ? "border-rose-200 bg-rose-50/50"
                      : "border-amber-200 bg-amber-50/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {app.status === "approved" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : app.status === "rejected" ? (
                      <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className="text-sm font-bold text-slate-900">
                      {app.desiredTier === "sub_agent" ? "Sub-Agent" : "Master Agent"} Application ·{" "}
                      <span className="font-mono">@{app.desiredUsername}</span>
                    </span>
                  </div>
                  <span
                    className={`text-xs font-extrabold uppercase tracking-wide ${
                      app.status === "approved"
                        ? "text-emerald-700"
                        : app.status === "rejected"
                          ? "text-rose-700"
                          : "text-amber-700"
                    }`}
                  >
                    {app.status}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400">Location:</span>{" "}
                    <span className="font-semibold text-slate-800">
                      {app.district}, {app.division}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Channels:</span>{" "}
                    <span className="font-semibold text-slate-800">{app.channels.join(", ")}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Submitted:</span>{" "}
                    <span className="font-mono">{new Date(app.createdAt).toLocaleString()}</span>
                  </div>
                </div>
                {app.adminNote && (
                  <p className="text-xs text-slate-700 bg-white/80 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="font-bold">Admin Note:</span> {app.adminNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. AGENT APPLICATION FORM */}
      {!isAlreadyAgent && !pendingApp && (
        <section
          ref={applyFormRef}
          id="agent-apply-form"
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm text-slate-900"
        >
          {!program.applicationsOpen ? (
            <div className="py-8 text-center space-y-2">
              <Clock className="w-7 h-7 text-amber-600 mx-auto" />
              <h3 className="text-base font-extrabold text-slate-900">
                Agent Applications Are Temporarily Paused
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Admin has temporarily paused new agent submissions. Please check back soon.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-4 pb-3 border-b border-slate-100">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Apply to Become an Official Agent
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Fill out your business, MFS channel, and location details below. Admin reviews every
                  application inside the Agent Apply section.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Tier Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDesiredTier("agent")}
                    className={`min-h-[56px] rounded-xl border p-3.5 text-left cursor-pointer transition-all ${
                      desiredTier === "agent"
                        ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">Master Agent</span>
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        {program.masterCommissionRate}% Rate
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Full district desk + Sub-Agent network override earnings
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDesiredTier("sub_agent")}
                    className={`min-h-[56px] rounded-xl border p-3.5 text-left cursor-pointer transition-all ${
                      desiredTier === "sub_agent"
                        ? "border-sky-600 bg-sky-50 ring-2 ring-sky-500/20"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">Sub-Agent</span>
                      <span className="font-mono text-xs font-bold text-sky-700">
                        {program.subAgentCommissionRate}% Rate
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Fast local onboarding with smaller initial float capital
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Full Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Md. Tanvir Rahman"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Desired Agent Handle (@username) *
                    </label>
                    <input
                      type="text"
                      required
                      value={desiredUsername}
                      onChange={(e) =>
                        setDesiredUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, "").toLowerCase())
                      }
                      placeholder="e.g., dhaka_fast_desk"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Business / Shop Name
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g., Rahman Telecom & MFS Point"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Primary Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Contact Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="agent@example.com"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Division *
                    </label>
                    <select
                      value={division}
                      onChange={(e) => setDivision(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {DIVISIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      District / Area *
                    </label>
                    <input
                      type="text"
                      required
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="e.g., Mirpur-10, Dhaka"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Shop / Operating Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Market / Landmark, Thana"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {/* Supported Payment Channels */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Payment Channels You Can Process *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CHANNELS.map((ch) => {
                      const active = selectedChannels.includes(ch);
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => toggleChannel(ch)}
                          className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                            active
                              ? "border-emerald-700 bg-emerald-700 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {ch}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estimated Daily Volume ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={estimatedDailyVolume}
                      onChange={(e) => setEstimatedDailyVolume(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ready Float / Working Capital ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={initialCapital}
                      onChange={(e) => setInitialCapital(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* GPS Location Capture */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-emerald-700" />
                      Location &amp; Security Verification
                    </p>
                    {gpsStatus === "ready" && gpsLat !== null && gpsLon !== null ? (
                      <p className="text-[11px] font-mono text-emerald-700">
                        GPS Locked: {gpsLat}, {gpsLon} (±{gpsAccuracy ?? 0}m)
                      </p>
                    ) : gpsStatus === "error" ? (
                      <p className="text-[11px] text-amber-700">
                        {gpsError} (IP geolocation will still be recorded)
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Optional: Share exact GPS location for faster district verification (IP &amp; device info are automatically attached).
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    disabled={gpsStatus === "locating"}
                    className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {gpsStatus === "locating" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                    ) : (
                      <Crosshair className="w-3.5 h-3.5 text-emerald-700" />
                    )}
                    <span>{gpsStatus === "ready" ? "Update GPS" : "Detect My GPS"}</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Experience / Additional Note
                  </label>
                  <textarea
                    rows={3}
                    value={experienceNote}
                    onChange={(e) => setExperienceNote(e.target.value)}
                    placeholder="Mention any MFS (bKash/Nagad Agent SIM) or local shop experience, operating hours, etc."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[11px] text-slate-500">
                    By applying, your account telemetry (IP, location, device fingerprint) is shared with Admin for KYC review.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{submitting ? "Submitting..." : "Submit Agent Application"}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      )}

      {pendingApp && !isAlreadyAgent && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center space-y-2 text-slate-900">
          <Clock className="w-7 h-7 text-amber-700 mx-auto" />
          <h3 className="text-base font-extrabold text-amber-950">
            Application Under Admin Review
          </h3>
          <p className="text-xs sm:text-sm text-amber-900 max-w-lg mx-auto">
            Your application (<span className="font-mono font-bold">@{pendingApp.desiredUsername}</span>)
            is queued in the Admin Agent Apply tab. You will receive a notification once reviewed.
          </p>
        </section>
      )}
    </div>
  );
}
