import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Lock,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DistrictAgentPicker } from "../../components/DistrictAgentPicker";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import { MobileWalletArt } from "../../components/wallet/DepositArtwork";
import {
  AgentBankArt,
  BankCryptoArt,
  InternationalGlobeArt,
  PayoutMegaphoneArt,
  WithdrawHeroWalletArt,
} from "../../components/wallet/WithdrawArtwork";
import { apiRequest } from "../../lib/api";
import type {
  AgentsDirectoryResponse,
  DistrictAgent,
  PaymentGateway,
  PublicPaymentGateway,
  PublicUser,
  SiteSettings,
  UserDashboardResponse,
} from "../../types/lottery";

interface WithdrawPageProps {
  user: PublicUser;
  settings: SiteSettings;
  paymentGateways?: PublicPaymentGateway[];
  onUserUpdated: (user: PublicUser) => void;
}

type WithdrawGroup = "mobile_wallet" | "international" | "agent" | "bank_crypto";

export function WithdrawPage({
  user,
  settings,
  paymentGateways,
  onUserUpdated,
}: WithdrawPageProps) {
  const { showToast } = useToast();
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const formSectionRef = useRef<HTMLDivElement | null>(null);

  const sym = settings.currencySymbol || "৳";

  const enabledWithdrawGateways = useMemo<PublicPaymentGateway[]>(() => {
    if (paymentGateways && paymentGateways.length > 0) {
      return paymentGateways.filter((g) => g.enabled && g.supportsWithdrawal);
    }
    return [
      {
        id: "gw_bkash",
        code: "bKash",
        name: "bKash",
        category: "local_mfs",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "BDT",
        exchangeRate: 1,
        minAmount: settings.minWithdrawal || 200,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "bKash Personal Number",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
      {
        id: "gw_nagad",
        code: "Nagad",
        name: "Nagad",
        category: "local_mfs",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "BDT",
        exchangeRate: 1,
        minAmount: settings.minWithdrawal || 200,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "Nagad Personal Number",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
      {
        id: "gw_rocket",
        code: "Rocket",
        name: "Rocket",
        category: "local_mfs",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "BDT",
        exchangeRate: 1,
        minAmount: settings.minWithdrawal || 200,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "Rocket Account Number",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
      {
        id: "gw_upay",
        code: "Upay",
        name: "Upay",
        category: "local_mfs",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "BDT",
        exchangeRate: 1,
        minAmount: settings.minWithdrawal || 200,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "Upay Account Number",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
      {
        id: "gw_bank",
        code: "Bank",
        name: "Bank Transfer",
        category: "bank",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "BDT",
        exchangeRate: 1,
        minAmount: settings.minWithdrawal || 500,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "Bank Account & Branch",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
      {
        id: "gw_usdt",
        code: "USDT",
        name: "USDT (TRC-20)",
        category: "crypto",
        mode: "manual",
        enabled: true,
        supportsDeposit: true,
        supportsWithdrawal: true,
        currency: "USDT",
        exchangeRate: 120,
        minAmount: settings.minWithdrawal || 500,
        maxAmount: settings.maxWithdrawal || 50000,
        feePercent: 0,
        accountLabel: "TRC-20 Wallet Address",
        accountValue: "",
        instructions: "",
        environment: "live",
        hasApiConfigured: false,
      },
    ];
  }, [paymentGateways, settings]);

  const groupedGateways = useMemo(() => {
    const localMfs = enabledWithdrawGateways.filter((g) => g.category === "local_mfs");
    const international = enabledWithdrawGateways.filter(
      (g) => g.category === "international" || g.category === "bd_checkout"
    );
    const bankCrypto = enabledWithdrawGateways.filter(
      (g) => g.category === "bank" || g.category === "crypto" || g.category === "custom"
    );
    return { localMfs, international, bankCrypto };
  }, [enabledWithdrawGateways]);

  const [selectedGroup, setSelectedGroup] = useState<WithdrawGroup>("mobile_wallet");
  const [wdGateway, setWdGateway] = useState<PaymentGateway>("bKash");
  const [wdAmount, setWdAmount] = useState("");
  const [wdAccount, setWdAccount] = useState(user.phone || "");
  const [wdPin, setWdPin] = useState("");
  const [wdSubmitting, setWdSubmitting] = useState(false);

  const [agents, setAgents] = useState<DistrictAgent[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");

  const [dashboardData, setDashboardData] = useState<UserDashboardResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) ?? null,
    [agents, selectedAgentId]
  );

  const activeGroupGateways = useMemo<PublicPaymentGateway[]>(() => {
    if (selectedGroup === "mobile_wallet") return groupedGateways.localMfs;
    if (selectedGroup === "international") return groupedGateways.international;
    if (selectedGroup === "bank_crypto") return groupedGateways.bankCrypto;
    return [];
  }, [selectedGroup, groupedGateways]);

  const activeGatewayObj = useMemo<PublicPaymentGateway | null>(() => {
    if (selectedGroup === "agent") return null;
    return (
      activeGroupGateways.find(
        (g) => g.code.toLowerCase() === wdGateway.toLowerCase()
      ) ||
      activeGroupGateways[0] ||
      null
    );
  }, [selectedGroup, activeGroupGateways, wdGateway]);

  const loadAgents = useCallback(async () => {
    setLoadingAgents(true);
    try {
      const res = await apiRequest<AgentsDirectoryResponse>("/api/agents");
      setAgents(res.agents || []);
      setDistricts(res.districts || []);
      setSelectedAgentId((prev) => {
        if (prev && res.agents.some((a) => a.id === prev)) return prev;
        const sylhet = res.agents.find((a) => a.district === "Sylhet");
        return sylhet?.id || res.agents[0]?.id || "";
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load district agents.", "error");
    } finally {
      setLoadingAgents(false);
    }
  }, [showToast]);

  const loadWithdrawals = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiRequest<UserDashboardResponse>("/api/user/dashboard");
      setDashboardData(res);
      onUserUpdatedRef.current(res.user);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load withdrawal records.", "error");
    } finally {
      setLoadingHistory(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWithdrawals();
    loadAgents();
  }, [loadWithdrawals, loadAgents]);

  const handleSelectGroup = (group: WithdrawGroup) => {
    setSelectedGroup(group);
    if (group === "agent") {
      setWdGateway("Agent");
      if (!wdAccount && user.phone) setWdAccount(user.phone);
    } else {
      const list =
        group === "mobile_wallet"
          ? groupedGateways.localMfs
          : group === "international"
          ? groupedGateways.international
          : groupedGateways.bankCrypto;
      if (list.length > 0) {
        setWdGateway(list[0].code);
        if (list[0].category === "international" && (!wdAccount || /^01\d{9}$/.test(wdAccount))) {
          setWdAccount(user.email || "");
        } else if (list[0].category === "local_mfs" && (!wdAccount || wdAccount.includes("@"))) {
          setWdAccount(user.phone || "");
        }
      }
    }
    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      showToast("Agent phone number copied.", "info");
    } catch {
      showToast("Copy failed; please select manually.", "info");
    }
  };

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedGroup === "agent" && !selectedAgent) {
      showToast("Please select a district agent first.", "error");
      return;
    }
    const gwCode =
      selectedGroup === "agent" ? "Agent" : activeGatewayObj?.code || wdGateway;
    setWdSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; user: PublicUser }>("/api/withdrawals", {
        method: "POST",
        body: {
          gateway: gwCode,
          amount: Number(wdAmount),
          targetAccount: wdAccount,
          securityPin: wdPin,
          ...(selectedGroup === "agent" && selectedAgent
            ? { agentId: selectedAgent.id }
            : {}),
        },
      });
      showToast(res.message, "success");
      setWdAmount("");
      setWdPin("");
      onUserUpdatedRef.current(res.user);
      await Promise.all([loadWithdrawals(), loadAgents()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Withdrawal failed.", "error");
    } finally {
      setWdSubmitting(false);
    }
  };

  const numericWdAmount = Number(wdAmount) || 0;
  const wdFeePercent = settings.withdrawalFeePercent || 0;
  const computedWdFee = Math.round(numericWdAmount * (wdFeePercent / 100) * 100) / 100;
  const computedWdTotalDebit = Math.round((numericWdAmount + computedWdFee) * 100) / 100;
  const maxWithdrawAllowed = Math.min(
    settings.maxWithdrawal || 50000,
    Math.floor((user.balance / (1 + wdFeePercent / 100)) * 100) / 100
  );

  const foreignPayout = useMemo(() => {
    if (!activeGatewayObj || activeGatewayObj.exchangeRate <= 1 || numericWdAmount <= 0) {
      return null;
    }
    return {
      amount: Math.round((numericWdAmount / activeGatewayObj.exchangeRate) * 100) / 100,
      currency: activeGatewayObj.currency || "USD",
      rate: activeGatewayObj.exchangeRate,
    };
  }, [activeGatewayObj, numericWdAmount]);

  const recentWithdrawals = useMemo(
    () =>
      [...(dashboardData?.withdrawals || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [dashboardData?.withdrawals]
  );

  const categoryCards = useMemo(() => {
    const list: Array<{
      id: WithdrawGroup;
      label: string;
      hint: string;
      artwork: React.ReactNode;
      buttonStyle: string;
    }> = [];

    if (groupedGateways.localMfs.length > 0) {
      list.push({
        id: "mobile_wallet",
        label: "Mobile Wallet",
        hint: groupedGateways.localMfs
          .slice(0, 4)
          .map((g) => g.name)
          .join(", "),
        artwork: <MobileWalletArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonStyle:
          "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)]",
      });
    }

    if (groupedGateways.international.length > 0) {
      list.push({
        id: "international",
        label: "International",
        hint: groupedGateways.international
          .slice(0, 3)
          .map((g) => g.name)
          .join(", "),
        artwork: <InternationalGlobeArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonStyle: "bg-[#CBE2FF] hover:bg-[#B8D6FF] text-[#0F172A]",
      });
    }

    list.push({
      id: "agent",
      label: "Agent",
      hint: "64 Districts Cash-Out",
      artwork: <AgentBankArt className="w-12 h-12 sm:w-14 sm:h-14" />,
      buttonStyle: "bg-[#B4F4D8] hover:bg-[#9BECC8] text-[#064E3B]",
    });

    if (groupedGateways.bankCrypto.length > 0) {
      list.push({
        id: "bank_crypto",
        label: "Bank & Crypto",
        hint: groupedGateways.bankCrypto
          .slice(0, 3)
          .map((g) => g.name)
          .join(", "),
        artwork: <BankCryptoArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonStyle: "bg-[#FBD7B8] hover:bg-[#F8C89E] text-[#0F172A]",
      });
    }

    return list;
  }, [groupedGateways]);

  const effectiveMin = activeGatewayObj?.minAmount || settings.minWithdrawal || 50;
  const effectiveMax = activeGatewayObj?.maxAmount || settings.maxWithdrawal || 50000;

  return (
    <div className="w-full bg-[#F2F5FF] min-h-[calc(100vh-4rem)] pb-24 md:pb-12">
      {/* Hero Banner & Overlapping Floating Balance Bar */}
      <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 sm:pt-5">
        <div className="relative overflow-hidden rounded-b-[28px] sm:rounded-[26px] bg-gradient-to-br from-[#0A1348] via-[#1B2B99] to-[#4C2CE8] px-4 pt-5 pb-12 sm:px-8 sm:pt-7 sm:pb-14 text-white shadow-[0_14px_34px_rgba(15,23,66,0.28)]">
          {/* Glowing ambient streaks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 right-10 w-64 h-64 rounded-full bg-cyan-400/20 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 left-6 w-56 h-40 rounded-full bg-indigo-400/25 blur-xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-white leading-tight">
                Withdraw
              </h1>
              <p className="text-[12px] sm:text-sm text-blue-100/95 leading-snug max-w-[230px] sm:max-w-md">
                Withdraw your available balance to your preferred method.
              </p>
            </div>

            <WithdrawHeroWalletArt
              currencySymbol={sym}
              className="w-32 h-26 sm:w-44 sm:h-34 -my-3 -mr-1"
            />
          </div>
        </div>

        {/* Floating Split Status Bar */}
        <div className="relative z-20 -mt-7 mx-3.5 sm:mx-6 rounded-[20px] bg-gradient-to-r from-[#071338] via-[#0B1D54] to-[#071338] border border-sky-400/25 px-4 py-3 sm:px-6 sm:py-3.5 shadow-[0_12px_28px_rgba(8,21,84,0.3)] flex items-center justify-between gap-3">
          {/* Left: Main Balance */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/25 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-[#FACC15]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-300 leading-tight">
                Main Balance
              </p>
              <p className="font-mono text-lg sm:text-2xl font-extrabold text-[#FACC15] tabular-nums leading-tight truncate">
                {formatTaka(user.balance, sym)}
              </p>
            </div>
          </div>

          <div aria-hidden="true" className="w-px h-10 bg-white/15 shrink-0" />

          {/* Right: 100% Secure */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 justify-end sm:justify-start sm:pl-4">
            <div className="w-9 h-9 rounded-full bg-[#22C55E]/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#22C55E] fill-[#22C55E]/20" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-[#22C55E] leading-tight whitespace-nowrap">
                100% Secure
              </p>
              <p className="text-[10.5px] sm:text-xs text-slate-300 leading-tight truncate">
                Your funds are safe
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 pt-6 space-y-5">
        {/* Choose Withdraw Method */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-1.5 h-5 rounded-full bg-gradient-to-b from-[#6D28D9] to-[#2563EB] shrink-0"
            />
            <h2 className="text-[16px] sm:text-lg font-extrabold text-[#0F172A]">
              Choose Withdraw Method
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {categoryCards.map((cat) => {
              const active = selectedGroup === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectGroup(cat.id)}
                  className={`rounded-[20px] bg-white p-3 sm:p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 relative ${
                    active
                      ? "border-2 border-[#7C3AED] shadow-[0_10px_28px_rgba(124,58,237,0.16)]"
                      : "border border-slate-200/85 shadow-[0_8px_22px_rgba(15,23,42,0.05)] hover:border-indigo-300"
                  }`}
                >
                  {active && (
                    <span
                      aria-label="Selected"
                      className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#5B21B6] text-white flex items-center justify-center shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}

                  <div className="flex items-center gap-2.5 min-w-0 pr-4">
                    {cat.artwork}
                    <div className="min-w-0">
                      <p className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A] leading-tight">
                        {cat.label}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {cat.hint}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`w-full min-h-[38px] px-3 rounded-full text-[12px] sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                      active && cat.id !== "mobile_wallet"
                        ? "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)]"
                        : cat.buttonStyle
                    }`}
                  >
                    <span>Withdraw Now</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Form & Guidelines / Recent Requests Grid */}
        <div ref={formSectionRef} className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Left: Payout Header Banner + Withdraw Form */}
          <div className="lg:col-span-7 space-y-4">
            {/* Dark Royal Megaphone Payout Banner */}
            <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-r from-[#06216E] via-[#0F236E] to-[#1D1C7A] px-4 py-3 sm:px-6 sm:py-4 text-white shadow-[0_10px_26px_rgba(15,23,42,0.18)] flex items-center gap-3.5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-10 w-40 h-40 rounded-full bg-indigo-400/20 blur-xl"
              />
              <PayoutMegaphoneArt className="w-16 h-14 -my-1 relative z-10" />
              <div className="min-w-0 relative z-10">
                <h3 className="text-[17px] sm:text-xl font-extrabold text-white leading-tight truncate">
                  {selectedGroup === "agent"
                    ? "District Agent Cash-Out"
                    : activeGatewayObj
                    ? `${activeGatewayObj.name} Payout`
                    : "Withdraw"}
                </h3>
                <p className="mt-1 text-[11.5px] sm:text-[13px] text-blue-100/95 font-medium tabular-nums truncate">
                  Min: {formatTaka(effectiveMin, sym)} &nbsp;•&nbsp; Max:{" "}
                  {formatTaka(effectiveMax, sym)} &nbsp;•&nbsp; Fee: {wdFeePercent}%
                </p>
              </div>
            </div>

            {/* White Withdraw Form Card */}
            <form
              onSubmit={handleWithdrawalSubmit}
              className="rounded-[22px] border border-slate-200/85 bg-white p-4 sm:p-6 shadow-[0_10px_28px_rgba(15,23,42,0.06)] space-y-5"
            >
              {/* Sub-Options for chosen payout group */}
              {selectedGroup !== "agent" && activeGroupGateways.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-4 rounded-full bg-gradient-to-b from-[#6D28D9] to-[#2563EB] shrink-0"
                    />
                    <label className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A]">
                      1. Select Payout Option
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activeGroupGateways.map((gw) => {
                      const isSelected = activeGatewayObj?.id === gw.id;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          onClick={() => setWdGateway(gw.code)}
                          className={`min-h-[44px] px-3 text-xs sm:text-sm font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                            isSelected
                              ? "border-transparent bg-gradient-to-r from-[#0E2B86] to-[#6D28D9] text-white shadow-sm"
                              : "border-slate-200 bg-[#F8FAFF] text-[#0F172A] hover:bg-slate-100"
                          }`}
                        >
                          {gw.category === "crypto" && <Coins className="w-3.5 h-3.5 shrink-0" />}
                          <span className="truncate">{gw.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 64-District Agent Directory for Cash-Out */}
              {selectedGroup === "agent" && (
                <DistrictAgentPicker
                  mode="cash_out"
                  agents={agents}
                  districts={districts}
                  loading={loadingAgents}
                  selectedAgent={selectedAgent}
                  onSelectAgent={(agent) => setSelectedAgentId(agent.id)}
                  onCopyPhone={handleCopyPhone}
                />
              )}

              {activeGatewayObj?.category === "crypto" && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3 text-xs text-slate-700">
                  Network: <strong className="font-mono text-slate-900">{activeGatewayObj.name}</strong>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {activeGatewayObj?.category === "crypto"
                    ? "Recipient TRC-20 Wallet Address"
                    : activeGatewayObj?.category === "bank"
                    ? "Recipient Bank Account Number & Branch"
                    : activeGatewayObj?.category === "international"
                    ? `Recipient ${activeGatewayObj.name} Email / Account`
                    : selectedGroup === "agent"
                    ? "Your Receiving Phone / Cash-Out Number"
                    : `Recipient ${activeGatewayObj?.name || wdGateway} Account / Number`}
                </label>
                <input
                  type="text"
                  required
                  value={wdAccount}
                  onChange={(e) => setWdAccount(e.target.value)}
                  placeholder={
                    activeGatewayObj?.category === "crypto"
                      ? "TRC-20 Wallet Address"
                      : activeGatewayObj?.category === "bank"
                      ? "Bank Name · Account Number"
                      : activeGatewayObj?.category === "international"
                      ? "payout-email@example.com"
                      : "017XXXXXXXX"
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Amount ({sym})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setWdAmount(maxWithdrawAllowed > 0 ? String(Math.floor(maxWithdrawAllowed)) : "")
                    }
                    className="text-xs font-bold text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
                  >
                    Use Max ({formatTaka(Math.max(0, Math.floor(maxWithdrawAllowed)), sym)})
                  </button>
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  min={settings.minWithdrawal}
                  max={settings.maxWithdrawal}
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  placeholder={String(settings.minWithdrawal)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                />
              </div>

              {/* Live Fee & Deduction Preview */}
              <div className="rounded-2xl border border-[#DCE4FF] bg-[#F4F7FF] p-4 text-xs sm:text-sm space-y-2">
                <div className="flex items-center justify-between text-slate-600">
                  <span>You Receive</span>
                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                    {formatTaka(numericWdAmount, sym)}
                    {foreignPayout
                      ? ` (≈ ${foreignPayout.amount.toFixed(2)} ${foreignPayout.currency})`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Platform Fee ({wdFeePercent}%)</span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    {formatTaka(computedWdFee, sym)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-extrabold text-[#0F172A]">
                  <span>Total Wallet Deduction</span>
                  <span
                    className={`font-mono tabular-nums ${
                      computedWdTotalDebit > user.balance ? "text-rose-600" : "text-[#0F172A]"
                    }`}
                  >
                    {formatTaka(computedWdTotalDebit, sym)}
                  </span>
                </div>
              </div>

              {user.pinLockEnabled && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#16A34A]" />
                    4-Digit Security PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={4}
                    value={wdPin}
                    onChange={(e) => setWdPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={
                  wdSubmitting ||
                  computedWdTotalDebit > user.balance ||
                  (selectedGroup === "agent" && !selectedAgent)
                }
                className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#6D28D9] via-[#5B21B6] to-[#1D4ED8] hover:brightness-110 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(109,40,217,0.28)] transition-all cursor-pointer disabled:opacity-50"
              >
                {computedWdTotalDebit > user.balance
                  ? "Insufficient Wallet Balance"
                  : wdSubmitting
                  ? "Submitting Withdrawal..."
                  : selectedGroup === "agent" && selectedAgent
                  ? `Request Cash-Out via @${selectedAgent.username} (${selectedAgent.district})`
                  : "Submit Withdrawal Request"}
              </button>
            </form>
          </div>

          {/* Right: Guide + Recent Withdrawal Requests */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-[22px] border border-slate-200/85 bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(15,23,42,0.05)] space-y-3">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-4 rounded-full bg-gradient-to-b from-[#6D28D9] to-[#2563EB] shrink-0"
                />
                <h2 className="text-base font-extrabold text-[#0F172A]">Withdrawal Guidelines</h2>
              </div>
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600">
                <li className="flex gap-2.5">
                  <span className="font-mono font-extrabold text-[#1D4ED8]">01.</span>
                  <span>
                    Choose Mobile Wallet, International (PayPal), Crypto, Bank, or any verified 64-district Agent for local Cash-Out.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono font-extrabold text-[#1D4ED8]">02.</span>
                  <span>
                    Withdrawals between {formatTaka(settings.minWithdrawal, sym)} and{" "}
                    {formatTaka(settings.maxWithdrawal, sym)} are deducted from your balance immediately.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono font-extrabold text-[#1D4ED8]">03.</span>
                  <span>Once reviewed and settled, status updates from Pending to Approved in real time.</span>
                </li>
              </ol>
            </div>

            <section className="rounded-[22px] border border-slate-200/85 bg-white overflow-hidden shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
              <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0B1F66] to-[#1D4ED8] text-white flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">Recent Withdrawal Requests</h3>
                <button
                  type="button"
                  onClick={loadWithdrawals}
                  aria-label="Refresh withdrawal requests"
                  className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {recentWithdrawals.length === 0 ? (
                  <p className="py-6 text-center text-xs sm:text-sm text-slate-500">
                    No withdrawal requests submitted yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentWithdrawals.slice(0, 8).map((w) => (
                      <div key={w.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A]">
                            {w.gateway} · <span className="font-mono">{w.targetAccount}</span>
                          </p>
                          {w.agentUsername && (
                            <p className="mt-0.5 text-xs font-mono font-semibold text-[#1D4ED8]">
                              Agent: @{w.agentUsername}
                              {w.agentDistrict ? ` (${w.agentDistrict})` : ""}
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-slate-500">{w.adminNote}</p>
                          <p className="mt-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
                            {new Date(w.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="font-mono text-sm font-extrabold text-[#0F172A] tabular-nums">
                            -{formatTaka(w.amount, sym)}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                              w.status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : w.status === "pending"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {w.status === "approved" ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : w.status === "pending" ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            {w.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
