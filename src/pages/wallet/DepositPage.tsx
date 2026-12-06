import {
  ArrowDownLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Gem,
  Info,
  Landmark,
  QrCode,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DistrictAgentPicker } from "../../components/DistrictAgentPicker";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import {
  AgentSupportArt,
  BanglaQrArt,
  BankBuildingArt,
  CryptoCoinArt,
  DepositGiftBannerArt,
  DepositHeroWalletArt,
  MobileWalletArt,
} from "../../components/wallet/DepositArtwork";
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

interface DepositPageProps {
  user: PublicUser;
  settings: SiteSettings;
  paymentGateways?: PublicPaymentGateway[];
  onUserUpdated: (user: PublicUser) => void;
  onChatAgent?: (targetType: "user" | "agent", targetId: string) => void;
}

type DepositGroup =
  | "mobile_wallet"
  | "bank"
  | "crypto"
  | "auto"
  | "agent";

interface CheckoutResult {
  invoiceRef: string;
  convertedAmount: number;
  currency: string;
  checkoutUrl: string | null;
  providerStatus: string;
  message: string;
  gatewayName: string;
}

export function DepositPage({
  user,
  settings,
  paymentGateways,
  onUserUpdated,
  onChatAgent,
}: DepositPageProps) {
  const { showToast } = useToast();
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const formSectionRef = useRef<HTMLDivElement | null>(null);

  const sym = settings.currencySymbol || "৳";

  // Build effective deposit gateways from Admin configuration (with safe fallback)
  const enabledDepositGateways = useMemo<PublicPaymentGateway[]>(() => {
    if (paymentGateways && paymentGateways.length > 0) {
      return paymentGateways.filter((g) => g.enabled && g.supportsDeposit);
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
        minAmount: settings.minDeposit || 50,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "bKash Merchant / Agent Number",
        accountValue: settings.mobileAgentBkash,
        instructions: "Send Money or Cash-Out to this bKash number and submit your TrxID.",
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
        minAmount: settings.minDeposit || 50,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "Nagad Agent Number",
        accountValue: settings.mobileAgentNagad,
        instructions: "Send Money to this Nagad number and submit your TrxID.",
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
        minAmount: settings.minDeposit || 50,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "Rocket Number",
        accountValue: settings.mobileAgentRocket,
        instructions: "Transfer to this Rocket number and submit your TrxID.",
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
        minAmount: settings.minDeposit || 50,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "Upay Number",
        accountValue: settings.mobileAgentUpay,
        instructions: "Transfer to this Upay number and submit your TrxID.",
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
        minAmount: settings.minDeposit || 500,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "Official Bank Account Details",
        accountValue: settings.bankDetails,
        instructions: "Transfer via NPSB/BEFTN and submit the bank reference ID.",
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
        minAmount: settings.minDeposit || 500,
        maxAmount: settings.maxDeposit || 100000,
        feePercent: 0,
        accountLabel: "USDT (TRC-20) Deposit Address",
        accountValue: settings.cryptoAddress,
        instructions: "Send TRC-20 USDT to this address and paste the TxID.",
        environment: "live",
        hasApiConfigured: false,
      },
    ];
  }, [paymentGateways, settings]);

  const groupedGateways = useMemo(() => {
    const localMfs = enabledDepositGateways.filter((g) => g.category === "local_mfs");
    const bank = enabledDepositGateways.filter((g) => g.category === "bank");
    const crypto = enabledDepositGateways.filter((g) => g.category === "crypto");
    const auto = enabledDepositGateways.filter(
      (g) =>
        g.category === "bd_checkout" ||
        g.category === "international" ||
        g.category === "custom"
    );
    return { localMfs, bank, crypto, auto };
  }, [enabledDepositGateways]);

  const [selectedGroup, setSelectedGroup] = useState<DepositGroup | null>(null);
  const [depGateway, setDepGateway] = useState<PaymentGateway>("bKash");
  const [depAmount, setDepAmount] = useState(
    String(Math.max(settings.minDeposit || 50, 500))
  );
  const [depSender, setDepSender] = useState(user.phone || "");
  const [depTrxId, setDepTrxId] = useState("");
  const [depSubmitting, setDepSubmitting] = useState(false);
  const [useManualForAuto, setUseManualForAuto] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResult | null>(null);
  const [smsAutoFetchState, setSmsAutoFetchState] = useState<{
    paymentId: string;
    gateway: string;
    trxId: string;
    status: "checking" | "verified" | "manual";
    secondsLeft: number;
    message: string;
  } | null>(null);
  const smsPollRunRef = useRef(0);

  const [agents, setAgents] = useState<DistrictAgent[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [loadingAgents, setLoadingAgents] = useState(true);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [selectedAgentChannel, setSelectedAgentChannel] = useState<string>("");

  const [dashboardData, setDashboardData] = useState<UserDashboardResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) ?? null,
    [agents, selectedAgentId]
  );

  const effectiveAgentChannel = useMemo(() => {
    if (!selectedAgent) return "";
    const gwMap = selectedAgent.paymentGateways;
    if (gwMap && Object.keys(gwMap).length > 0) {
      const enabledKeys = (["bKash", "Nagad", "Rocket", "Upay", "TapTap", "Bank"] as const).filter(
        (k) => gwMap[k]?.enabled
      );
      if (enabledKeys.length > 0) {
        return selectedAgentChannel && enabledKeys.includes(selectedAgentChannel as typeof enabledKeys[number])
          ? selectedAgentChannel
          : enabledKeys[0];
      }
    }
    const chs = selectedAgent.channels || ["bKash", "Nagad"];
    return selectedAgentChannel && chs.includes(selectedAgentChannel)
      ? selectedAgentChannel
      : chs[0] || "bKash";
  }, [selectedAgent, selectedAgentChannel]);

  const activeGroupGateways = useMemo<PublicPaymentGateway[]>(() => {
    if (selectedGroup === "mobile_wallet") return groupedGateways.localMfs;
    if (selectedGroup === "bank") return groupedGateways.bank;
    if (selectedGroup === "crypto") return groupedGateways.crypto;
    if (selectedGroup === "auto") return groupedGateways.auto;
    return [];
  }, [selectedGroup, groupedGateways]);

  const activeGatewayObj = useMemo<PublicPaymentGateway | null>(() => {
    if (selectedGroup === "agent") return null;
    const inGroup = activeGroupGateways.find(
      (g) => g.code.toLowerCase() === depGateway.toLowerCase()
    );
    if (inGroup) return inGroup;
    if (selectedGroup === "auto") {
      const qrDirect = enabledDepositGateways.find(
        (g) => g.code.toLowerCase() === depGateway.toLowerCase()
      );
      if (qrDirect) return qrDirect;
    }
    return activeGroupGateways[0] || null;
  }, [selectedGroup, activeGroupGateways, enabledDepositGateways, depGateway]);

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

  const loadDeposits = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiRequest<UserDashboardResponse>("/api/user/dashboard");
      setDashboardData(res);
      onUserUpdatedRef.current(res.user);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load deposit records.", "error");
    } finally {
      setLoadingHistory(false);
    }
  }, [showToast]);

  const verifiedReturnRef = useRef<string | null>(null);

  useEffect(() => {
    loadDeposits();
    loadAgents();
    return () => {
      smsPollRunRef.current += 1;
    };
  }, [loadDeposits, loadAgents]);

  // Verify returning hosted-gateway ?ref= strictly server-to-server via provider API
  useEffect(() => {
    const params = new URLSearchParams(window.location.search || "");
    const refParam = (params.get("ref") || "").trim().toUpperCase();
    if (!refParam || verifiedReturnRef.current === refParam) return;
    verifiedReturnRef.current = refParam;
    const providerInvoiceId = (params.get("invoice_id") || "").trim();

    apiRequest<{
      verified?: boolean;
      user?: PublicUser;
      message?: string;
    }>("/api/payments/gateway-verify", {
      method: "POST",
      body: {
        invoiceRef: refParam,
        ...(providerInvoiceId ? { providerInvoiceId } : {}),
      },
    })
      .then((res) => {
        if (res.user) {
          onUserUpdatedRef.current(res.user);
        }
        if (res.verified) {
          showToast(res.message || "Payment verified by gateway and credited.", "success");
          void loadDeposits();
        } else if (res.message) {
          showToast(res.message, "info");
        }
      })
      .catch(() => {
        // Silent fallback if ref is unrelated or still awaiting webhook confirmation
      })
      .finally(() => {
        params.delete("ref");
        params.delete("invoice_id");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
        window.history.replaceState(window.history.state, "", nextUrl);
      });
  }, [loadDeposits, showToast]);

  const handleSelectGroup = (group: DepositGroup) => {
    setSelectedGroup(group);
    setCheckoutResult(null);
    setUseManualForAuto(false);
    if (group === "agent") {
      setDepGateway("Agent");
      if (!depSender && user.phone) setDepSender(user.phone);
    } else {
      const list =
        group === "mobile_wallet"
          ? groupedGateways.localMfs
          : group === "bank"
          ? groupedGateways.bank
          : group === "crypto"
          ? groupedGateways.crypto
          : groupedGateways.auto;
      if (list.length > 0) {
        setDepGateway(list[0].code);
        if (list[0].category === "international" && !depSender) {
          setDepSender(user.email || "");
        } else if (list[0].category === "local_mfs" && !depSender && user.phone) {
          setDepSender(user.phone);
        }
      }
    }
    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  };

  const handleSelectGateway = (gw: PublicPaymentGateway) => {
    setDepGateway(gw.code);
    setCheckoutResult(null);
    setUseManualForAuto(false);
    if (gw.category === "international" && (!depSender || /^01\d{9}$/.test(depSender))) {
      setDepSender(user.email || "");
    } else if (gw.category === "local_mfs" && (!depSender || depSender.includes("@"))) {
      setDepSender(user.phone || "");
    }
  };

  const handleCopyAccount = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast("Account details copied.", "info");
    } catch {
      showToast("Copy failed; please select manually.", "info");
    }
  };

  const handleAutoCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGatewayObj) return;
    setDepSubmitting(true);
    setCheckoutResult(null);
    try {
      const res = await apiRequest<{
        providerStatus: string;
        invoiceRef: string;
        convertedAmount: number;
        currency: string;
        checkoutUrl: string | null;
        message: string;
      }>("/api/payments/gateway-checkout", {
        method: "POST",
        body: {
          gateway: activeGatewayObj.code,
          amount: Number(depAmount),
          senderNumber: depSender || user.email || user.phone || user.username,
        },
      });
      setCheckoutResult({
        invoiceRef: res.invoiceRef,
        convertedAmount: res.convertedAmount,
        currency: res.currency,
        checkoutUrl: res.checkoutUrl,
        providerStatus: res.providerStatus,
        message: res.message,
        gatewayName: activeGatewayObj.name,
      });
      showToast(res.message, "success");
      await loadDeposits();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to initiate checkout.", "error");
    } finally {
      setDepSubmitting(false);
    }
  };

  const handleManualDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) {
      showToast("Please choose a deposit method first.", "error");
      return;
    }
    if (selectedGroup === "agent" && !selectedAgent) {
      showToast("Please select a district agent first.", "error");
      return;
    }
    const gwCode =
      selectedGroup === "agent" ? "Agent" : activeGatewayObj?.code || depGateway;
    setDepSubmitting(true);
    try {
      const res = await apiRequest<{
        message: string;
        payment?: { id: string; gateway: string; trxId: string; status: string };
      }>("/api/payments/deposit", {
        method: "POST",
        body: {
          gateway: gwCode,
          amount: Number(depAmount),
          senderNumber: depSender,
          trxId: depTrxId,
          ...(selectedGroup === "agent" && selectedAgent
            ? {
                agentId: selectedAgent.id,
                agentChannel: effectiveAgentChannel,
              }
            : {}),
        },
      });
      setDepTrxId("");
      await Promise.all([loadDeposits(), loadAgents()]);

      const submittedPay = res.payment;
      if (submittedPay?.id && selectedGroup !== "agent") {
        const runId = ++smsPollRunRef.current;
        setSmsAutoFetchState({
          paymentId: submittedPay.id,
          gateway: submittedPay.gateway,
          trxId: submittedPay.trxId,
          status: "checking",
          secondsLeft: 5,
          message: "Auto-fetching incoming SMS to verify TrxID...",
        });

        const startedAt = Date.now();
        const countdownTimer = window.setInterval(() => {
          if (smsPollRunRef.current !== runId) {
            window.clearInterval(countdownTimer);
            return;
          }
          const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
          const remaining = Math.max(0, 5 - elapsedSec);
          setSmsAutoFetchState((prev) =>
            prev && prev.paymentId === submittedPay.id && prev.status === "checking"
              ? { ...prev, secondsLeft: remaining }
              : prev
          );
          if (remaining <= 0) window.clearInterval(countdownTimer);
        }, 250);

        void (async () => {
          try {
            let verified = false;
            let finalMessage = "";
            for (let attempt = 0; attempt < 4; attempt++) {
              if (smsPollRunRef.current !== runId) return;
              try {
                const checkRes = await apiRequest<{
                  success: boolean;
                  verified: boolean;
                  message?: string;
                }>(`/api/payments/${encodeURIComponent(submittedPay.id)}/sms-verify`, {
                  method: "POST",
                });
                if (checkRes.verified) {
                  verified = true;
                  finalMessage =
                    checkRes.message ||
                    "Payment matched with incoming SMS and credited automatically!";
                  break;
                }
              } catch {
                // Retry within the 5-second window
              }
              if (attempt < 3 && Date.now() - startedAt < 4700) {
                await new Promise((r) => window.setTimeout(r, 1250));
              }
            }

            window.clearInterval(countdownTimer);
            if (smsPollRunRef.current !== runId) return;

            if (verified) {
              setSmsAutoFetchState({
                paymentId: submittedPay.id,
                gateway: submittedPay.gateway,
                trxId: submittedPay.trxId,
                status: "verified",
                secondsLeft: 0,
                message: finalMessage,
              });
              showToast(finalMessage, "success");
              await loadDeposits();
            } else {
              setSmsAutoFetchState({
                paymentId: submittedPay.id,
                gateway: submittedPay.gateway,
                trxId: submittedPay.trxId,
                status: "manual",
                secondsLeft: 0,
                message:
                  "No matching SMS received within 5 seconds. Your deposit has been sent to the manual verification queue.",
              });
              showToast(res.message, "info");
            }
          } catch {
            window.clearInterval(countdownTimer);
          }
        })();
      } else {
        showToast(res.message, "success");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Deposit failed.", "error");
    } finally {
      setDepSubmitting(false);
    }
  };

  const effectiveMin = activeGatewayObj?.minAmount || settings.minDeposit || 100;
  const effectiveMax = activeGatewayObj?.maxAmount || settings.maxDeposit || 100000;

  const depositPresets = useMemo(() => {
    const candidates = [100, 200, 500, 1000, 5000];
    return candidates.filter((v) => v >= effectiveMin && v <= effectiveMax);
  }, [effectiveMin, effectiveMax]);

  const numericAmount = Number(depAmount) || 0;
  const foreignEquivalent = useMemo(() => {
    if (!activeGatewayObj || activeGatewayObj.exchangeRate <= 1) return null;
    const val = Math.round((numericAmount / activeGatewayObj.exchangeRate) * 100) / 100;
    return {
      amount: val,
      currency: activeGatewayObj.currency || "USD",
      rate: activeGatewayObj.exchangeRate,
    };
  }, [activeGatewayObj, numericAmount]);

  const recentDeposits = useMemo(
    () =>
      [...(dashboardData?.payments || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [dashboardData?.payments]
  );

  const categoryCards = useMemo(() => {
    const list: Array<{
      id: DepositGroup;
      label: string;
      hint: string;
      artwork: React.ReactNode;
      buttonIcon: React.ComponentType<{ className?: string }>;
      buttonStyle: string;
      buttonIconColor?: string;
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
        buttonIcon: Zap,
        buttonStyle:
          "bg-gradient-to-r from-[#8B2CF5] to-[#6D28D9] text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)]",
        buttonIconColor: "text-[#FACC15] fill-[#FACC15]",
      });
    }

    if (groupedGateways.bank.length > 0) {
      list.push({
        id: "bank",
        label: "Bank",
        hint: groupedGateways.bank
          .slice(0, 3)
          .map((g) => g.name)
          .join(", "),
        artwork: <BankBuildingArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonIcon: Landmark,
        buttonStyle: "bg-[#E5EEFF] hover:bg-[#D7E4FF] text-[#1040B8]",
      });
    }

    if (groupedGateways.crypto.length > 0) {
      list.push({
        id: "crypto",
        label: "Crypto",
        hint: groupedGateways.crypto
          .slice(0, 3)
          .map((g) => g.name)
          .join(", "),
        artwork: <CryptoCoinArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonIcon: Gem,
        buttonStyle: "bg-[#DCF6EE] hover:bg-[#C9EFE3] text-[#0F5132]",
      });
    }

    if (groupedGateways.auto.length > 0) {
      list.push({
        id: "auto",
        label: "Auto & Bangla QR",
        hint: groupedGateways.auto
          .slice(0, 4)
          .map((g) => g.name)
          .join(", "),
        artwork: <BanglaQrArt className="w-12 h-12 sm:w-14 sm:h-14" />,
        buttonIcon: QrCode,
        buttonStyle: "bg-[#FCEBD6] hover:bg-[#F9DFBE] text-[#1E293B]",
      });
    }

    list.push({
      id: "agent",
      label: "Agent",
      hint: "64 Districts Cash-in",
      artwork: <AgentSupportArt className="w-14 h-14 sm:w-16 sm:h-16" />,
      buttonIcon: Users,
      buttonStyle: "bg-[#E7EEFF] hover:bg-[#D7E3FF] text-[#1040B8]",
    });

    return list;
  }, [groupedGateways]);

  const isAutoMode =
    selectedGroup !== "agent" &&
    activeGatewayObj?.mode === "auto_api" &&
    !useManualForAuto;

  const minDisplayAmount = settings.minDeposit || 100;

  return (
    <div className="w-full bg-[#F2F5FF] min-h-[calc(100vh-4rem)] pb-24 md:pb-12">
      {/* Hero Banner */}
      <div className="max-w-6xl mx-auto sm:px-6 lg:px-8 sm:pt-5">
        <div className="relative overflow-hidden rounded-b-[26px] sm:rounded-[24px] bg-gradient-to-r from-[#4C32F6] via-[#1C3BE0] to-[#08218C] px-3.5 py-4 sm:px-7 sm:py-6 text-white shadow-[0_14px_34px_rgba(24,52,148,0.25)]">
          {/* Subtle decorative light waves */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 left-10 w-56 h-56 rounded-full bg-white/15 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 right-8 w-64 h-44 rounded-full bg-sky-400/20 blur-xl"
          />

          <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-5">
            {/* Left Artwork + Copy */}
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <DepositHeroWalletArt
                currencySymbol={sym}
                className="w-20 h-16 sm:w-28 sm:h-24"
              />
              <div
                aria-hidden="true"
                className="hidden sm:block w-px h-14 bg-white/25 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-[20px] sm:text-[28px] font-extrabold tracking-tight leading-tight">
                  Deposit <span className="text-[#FACC15]">Funds</span>
                </h1>
                <p className="mt-0.5 text-[11px] sm:text-[13px] text-blue-100/95 leading-snug max-w-xs sm:max-w-sm">
                  Add money to your wallet and start playing the lottery.
                </p>
              </div>
            </div>

            {/* Right Available Balance Box */}
            <div className="rounded-2xl bg-[#072687]/75 border border-sky-300/35 px-3.5 py-2 sm:px-4.5 sm:py-3 shadow-inner shrink-0 ml-auto">
              <p className="text-[10px] sm:text-[11px] font-semibold text-blue-100/90 whitespace-nowrap">
                Available Balance
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="font-mono text-base sm:text-xl font-extrabold text-[#FACC15] tabular-nums">
                  {formatTaka(user.balance, sym)}
                </span>
                <TrendingUp className="w-4 h-4 text-[#22C55E] shrink-0 stroke-[2.6]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Body */}
      <main className="max-w-6xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 pt-5 space-y-5">
        {/* Choose Deposit Method Section */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
                <CreditCard className="w-4 h-4" />
              </span>
              <h2 className="text-[15px] sm:text-lg font-extrabold text-[#0F172A] truncate">
                Choose Deposit Method
              </h2>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#16A34A] whitespace-nowrap shrink-0">
              <ShieldCheck className="w-4 h-4 fill-[#16A34A] text-white shrink-0" />
              <span>100% Secure</span>
            </div>
          </div>

          {/* 2x2 Grid + Full-Width Agent Card */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {categoryCards.map((cat) => {
              const BtnIcon = cat.buttonIcon;
              const active = selectedGroup === cat.id;
              const isAgentCard = cat.id === "agent";

              if (isAgentCard) {
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectGroup(cat.id)}
                    className={`col-span-2 lg:col-span-4 rounded-[20px] bg-white p-3.5 sm:p-4 text-left transition-all cursor-pointer flex items-center justify-between gap-3 relative ${
                      active
                        ? "border-2 border-[#7C3AED] shadow-[0_10px_28px_rgba(124,58,237,0.16)]"
                        : "border border-slate-200/85 shadow-[0_8px_22px_rgba(15,23,42,0.05)] hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {cat.artwork}
                      <div className="min-w-0">
                        <p className="text-[15px] sm:text-lg font-extrabold text-[#0F172A] leading-snug">
                          {cat.label}
                        </p>
                        <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5 truncate">
                          {cat.hint}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`min-h-[40px] px-4 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                        active
                          ? "bg-gradient-to-r from-[#8B2CF5] to-[#6D28D9] text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)]"
                          : cat.buttonStyle
                      }`}
                    >
                      <BtnIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Deposit Now</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </span>

                    {active && (
                      <span
                        aria-label="Selected"
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#5B21B6] text-white flex items-center justify-center shadow-md ring-2 ring-white"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              }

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

                  <div className="flex items-center gap-2.5 min-w-0 pr-3">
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
                        ? "bg-gradient-to-r from-[#8B2CF5] to-[#6D28D9] text-white shadow-[0_6px_16px_rgba(124,58,237,0.28)]"
                        : cat.buttonStyle
                    }`}
                  >
                    <BtnIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active && cat.id !== "mobile_wallet"
                          ? "text-[#FACC15]"
                          : cat.buttonIconColor || ""
                      }`}
                    />
                    <span>Deposit Now</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Deposit Form (Opens smoothly when user picks any method) */}
        {selectedGroup && (
          <div ref={formSectionRef} className="scroll-mt-20">
            <form
              onSubmit={isAutoMode ? handleAutoCheckout : handleManualDepositSubmit}
              className="rounded-[22px] border border-slate-200/85 bg-white overflow-hidden shadow-[0_12px_30px_rgba(15,23,42,0.07)]"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#0E2B86] via-[#173BB0] to-[#4C32F6] text-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-white/15 text-[#FACC15] flex items-center justify-center shrink-0">
                    {isAutoMode ? (
                      <Zap className="w-4 h-4" />
                    ) : (
                      <ArrowDownLeft className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">
                      {selectedGroup === "agent"
                        ? "District Agent Cash-In"
                        : activeGatewayObj
                        ? `${activeGatewayObj.name} Deposit`
                        : "Deposit"}
                    </h3>
                    <p className="text-[11px] text-blue-100/90 font-mono tabular-nums">
                      Min {formatTaka(effectiveMin, sym)} · Max{" "}
                      {formatTaka(effectiveMax, sym)}
                      {activeGatewayObj && activeGatewayObj.exchangeRate > 1
                        ? ` · 1 ${activeGatewayObj.currency} = ${sym}${activeGatewayObj.exchangeRate}`
                        : ""}
                    </p>
                  </div>
                </div>
                {activeGatewayObj && activeGatewayObj.mode === "auto_api" && (
                  <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold text-[#FACC15]">
                    {activeGatewayObj.hasApiConfigured ? "Live API Checkout" : "Instant Invoice"}
                  </span>
                )}
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                {/* Sub-options for selected category */}
                {selectedGroup !== "agent" && activeGroupGateways.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Select Payment Option
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {activeGroupGateways.map((gw) => {
                        const isSelected = activeGatewayObj?.id === gw.id;
                        const isPreferred = Boolean(gw.qrPreferred);
                        const hasQrTag =
                          Boolean(gw.qrImageUrl) ||
                          ["citybank", "cellfin", "bkash", "bkashmerchant"].includes(
                            gw.code.toLowerCase()
                          );
                        return (
                          <button
                            key={gw.id}
                            type="button"
                            onClick={() => handleSelectGateway(gw)}
                            className={`min-h-[50px] px-3 py-2 text-xs sm:text-sm font-bold rounded-xl border transition-all cursor-pointer flex flex-col items-start justify-center gap-0.5 text-left ${
                              isSelected
                                ? "border-[#6D28D9] bg-[#F5F3FF] text-[#4C1D95] shadow-xs"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 w-full min-w-0">
                              {gw.category === "crypto" ? (
                                <Coins className="w-3.5 h-3.5 shrink-0" />
                              ) : gw.category === "international" ? (
                                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                              ) : hasQrTag ? (
                                <QrCode className="w-3.5 h-3.5 shrink-0" />
                              ) : null}
                              <span className="truncate">{gw.name}</span>
                            </div>
                            {(isPreferred || hasQrTag) && (
                              <span
                                className={`text-[10px] font-semibold ${
                                  isSelected
                                    ? "text-emerald-700"
                                    : isPreferred
                                    ? "text-emerald-700"
                                    : "text-slate-500"
                                }`}
                              >
                                {isPreferred ? "Preferred · 0% Fee" : "Bangla QR · 0% Fee"}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 64-District Agent Directory */}
                {selectedGroup === "agent" && (
                  <DistrictAgentPicker
                    mode="cash_in"
                    agents={agents}
                    districts={districts}
                    loading={loadingAgents}
                    selectedAgent={selectedAgent}
                    selectedChannel={effectiveAgentChannel}
                    onSelectChannel={setSelectedAgentChannel}
                    onSelectAgent={(agent) => {
                      setSelectedAgentId(agent.id);
                      setSelectedAgentChannel("");
                    }}
                    onChatAgent={(agent) => onChatAgent?.("agent", agent.id)}
                    onCopyPhone={handleCopyAccount}
                  />
                )}

                {/* Gateway Instructions & Receiving Account Card */}
                {activeGatewayObj && (() => {
                  const codeLower = activeGatewayObj.code.toLowerCase();
                  const isQrSupported =
                    Boolean(activeGatewayObj.qrImageUrl) ||
                    Boolean(activeGatewayObj.qrPreferred) ||
                    ["citybank", "cellfin", "bkash", "bkashmerchant"].includes(
                      codeLower
                    );
                  return (
                    <div className="space-y-3">
                      {isQrSupported && (
                        <div
                          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                            activeGatewayObj.qrPreferred
                              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                              : "border-amber-300 bg-amber-50/80 text-slate-900"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldCheck
                              className={`w-4 h-4 shrink-0 ${
                                activeGatewayObj.qrPreferred ? "text-emerald-700" : "text-amber-700"
                              }`}
                            />
                            <p className="text-xs font-bold leading-snug">
                              {activeGatewayObj.qrPreferred
                                ? "Preferred · Bangla QR দিয়ে পেমেন্ট করলে কোনো ফী কাটবে না (0% Fee)"
                                : codeLower === "bkash" || codeLower === "bkashmerchant"
                                ? "Bangla QR / Merchant পেমেন্টে কোনো ফী কাটবে না (0% Fee) · City Bank ও CellFin প্রিফার্ড"
                                : "Bangla QR পেমেন্টে কোনো ফী কাটবে না (0% Fee)"}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full border border-emerald-300 bg-white text-[10px] font-mono font-bold text-emerald-800 shrink-0">
                            {activeGatewayObj.qrPreferred ? "PREFERRED · 0% FEE" : "0% FEE QR"}
                          </span>
                        </div>
                      )}

                      {isQrSupported && (
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-4 flex flex-col sm:flex-row items-center gap-4">
                          {activeGatewayObj.qrImageUrl ? (
                            <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs shrink-0">
                              <img
                                src={activeGatewayObj.qrImageUrl}
                                alt={`${activeGatewayObj.name} Bangla QR Code`}
                                referrerPolicy="no-referrer"
                                className="w-40 h-40 sm:w-44 sm:h-44 object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-40 h-40 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-center p-3 shrink-0">
                              <QrCode className="w-8 h-8 text-slate-400 mb-1.5" />
                              <p className="text-[11px] font-semibold text-slate-600">
                                {activeGatewayObj.name} Bangla QR
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                Admin শীঘ্রই QR আপলোড করবেন; নিচের আইডি/নম্বর ব্যবহার করুন
                              </p>
                            </div>
                          )}

                          <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                {activeGatewayObj.name} Bangla QR Scan &amp; Pay
                              </p>
                              <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                                QR পেমেন্টে কোনো চার্জ/ফী কাটবে না (0% Fee)
                              </p>
                            </div>

                            {activeGatewayObj.qrInstructionsBn && (
                              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2.5 text-xs text-slate-800 leading-relaxed text-left">
                                {activeGatewayObj.qrInstructionsBn}
                              </div>
                            )}

                            {activeGatewayObj.qrImageUrl && (
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <a
                                  href={activeGatewayObj.qrImageUrl}
                                  download={`${activeGatewayObj.code}-Bangla-QR.png`}
                                  className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0E2B86] hover:bg-[#173BB0] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download Bangla QR
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {activeGatewayObj.accountValue && (
                        <div className="rounded-2xl bg-gradient-to-r from-[#07153B] to-[#0E2457] text-white p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] text-[#FACC15] font-semibold">
                              {activeGatewayObj.accountLabel || `${activeGatewayObj.name} Account`}
                            </p>
                            <p className="mt-1 font-mono text-sm sm:text-base font-bold text-white break-all">
                              {activeGatewayObj.accountValue}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(activeGatewayObj.accountValue)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-[#FACC15] hover:bg-amber-300 rounded-full shrink-0 cursor-pointer transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </button>
                        </div>
                      )}

                      {activeGatewayObj.instructions && (
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3 text-xs text-slate-700 leading-relaxed">
                          {activeGatewayObj.instructions}
                        </div>
                      )}

                      {activeGatewayObj.mode === "auto_api" && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                          <span className="text-xs font-semibold text-slate-700">
                            {useManualForAuto
                              ? "Submitting manual Transaction ID / Receipt"
                              : "Using Instant Automated Checkout"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setUseManualForAuto((prev) => !prev);
                              setCheckoutResult(null);
                            }}
                            className="text-xs font-bold text-[#1D4ED8] underline underline-offset-2 cursor-pointer"
                          >
                            {useManualForAuto ? "Switch to Auto Checkout" : "Have TrxID? Submit Manually"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {depositPresets.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-2">Quick Amount</p>
                    <div className="flex flex-wrap gap-2">
                      {depositPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDepAmount(String(preset))}
                          className={`min-h-[40px] px-4 py-2 rounded-full border text-xs font-mono font-bold tabular-nums cursor-pointer transition-all ${
                            Number(depAmount) === preset
                              ? "border-[#6D28D9] bg-[#6D28D9] text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {formatTaka(preset, sym)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Amount ({sym})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      required
                      min={effectiveMin}
                      max={effectiveMax}
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {activeGatewayObj?.category === "crypto"
                        ? "Sender Wallet Address"
                        : activeGatewayObj?.category === "bank"
                        ? "Sender Bank Account"
                        : activeGatewayObj?.category === "international"
                        ? "Payer Email / Cardholder Contact"
                        : selectedGroup === "agent"
                        ? "Your Phone Number"
                        : "Sender Number / Account"}
                    </label>
                    <input
                      type="text"
                      required
                      value={depSender}
                      onChange={(e) => setDepSender(e.target.value)}
                      placeholder={
                        activeGatewayObj?.category === "crypto"
                          ? "TRC-20 Address"
                          : activeGatewayObj?.category === "bank"
                          ? "Bank Account Number"
                          : activeGatewayObj?.category === "international"
                          ? "you@example.com"
                          : "017XXXXXXXX"
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                    />
                  </div>
                </div>

                {activeGatewayObj && numericAmount > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 font-medium">
                      Gateway Fee:{" "}
                      {activeGatewayObj.feePercent <= 0 ? (
                        <strong className="text-emerald-700">
                          0% (কোনো ফী কাটবে না)
                        </strong>
                      ) : (
                        <strong className="text-slate-900">
                          {activeGatewayObj.feePercent}%
                        </strong>
                      )}
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      You Receive: {formatTaka(numericAmount, sym)}
                    </span>
                  </div>
                )}

                {foreignEquivalent && numericAmount > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      Payable in{" "}
                      <strong className="text-slate-900">{foreignEquivalent.currency}</strong> (1{" "}
                      {foreignEquivalent.currency} = {sym}
                      {foreignEquivalent.rate})
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums text-sm">
                      {foreignEquivalent.amount.toFixed(2)} {foreignEquivalent.currency}
                    </span>
                  </div>
                )}

                {!isAutoMode && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      {activeGatewayObj?.category === "crypto"
                        ? "Transaction Hash / TxID"
                        : activeGatewayObj?.category === "bank"
                        ? "Bank Reference / TrxID"
                        : selectedGroup === "agent"
                        ? "Agent Cash-In Reference / TrxID"
                        : "Transaction ID (TrxID)"}
                    </label>
                    <input
                      type="text"
                      required
                      value={depTrxId}
                      onChange={(e) => setDepTrxId(e.target.value.toUpperCase())}
                      placeholder={
                        selectedGroup === "agent" ? "e.g. AGT92K81M" : "e.g. BKA8H2910K"
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFF] px-3.5 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] focus:bg-white"
                    />
                  </div>
                )}

                {checkoutResult && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-emerald-900">
                          {checkoutResult.gatewayName} Checkout Session Ready
                        </p>
                        <p className="text-xs text-emerald-800 mt-0.5">{checkoutResult.message}</p>
                      </div>
                      <span className="font-mono text-xs font-bold text-emerald-900 shrink-0">
                        {checkoutResult.invoiceRef}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {checkoutResult.checkoutUrl && (
                        <a
                          href={checkoutResult.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#0E2B86] hover:bg-[#173BB0] px-4 py-2 text-xs font-bold text-white"
                        >
                          Open {checkoutResult.gatewayName} Checkout
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(checkoutResult.invoiceRef)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Reference
                      </button>
                    </div>
                  </div>
                )}

                {smsAutoFetchState && (
                  <div
                    className={`rounded-xl border p-3.5 flex items-start gap-3 text-xs ${
                      smsAutoFetchState.status === "verified"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : smsAutoFetchState.status === "checking"
                        ? "border-indigo-300 bg-indigo-50 text-indigo-950"
                        : "border-amber-300 bg-amber-50 text-amber-950"
                    }`}
                  >
                    {smsAutoFetchState.status === "verified" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : smsAutoFetchState.status === "checking" ? (
                      <RefreshCw className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5 animate-spin" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">
                        {smsAutoFetchState.status === "checking"
                          ? `Auto-verifying ${smsAutoFetchState.gateway} TrxID ${smsAutoFetchState.trxId} (${smsAutoFetchState.secondsLeft}s)...`
                          : smsAutoFetchState.status === "verified"
                          ? `Verified Automatically · ${smsAutoFetchState.trxId}`
                          : `Queued for Manual Review · ${smsAutoFetchState.trxId}`}
                      </p>
                      <p className="mt-0.5 opacity-90">{smsAutoFetchState.message}</p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={depSubmitting || (selectedGroup === "agent" && !selectedAgent)}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#8B2CF5] via-[#6D28D9] to-[#1D4ED8] hover:brightness-110 text-white py-3 text-sm font-bold shadow-[0_10px_24px_rgba(109,40,217,0.28)] transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isAutoMode && <Zap className="w-4 h-4 text-[#FACC15]" />}
                  {depSubmitting
                    ? isAutoMode
                      ? "Initializing Checkout..."
                      : "Submitting Deposit..."
                    : isAutoMode && activeGatewayObj
                    ? `Proceed to ${activeGatewayObj.name} Checkout`
                    : selectedGroup === "agent" && selectedAgent
                    ? `Submit Cash-In via @${selectedAgent.username} (${selectedAgent.district})`
                    : "Submit Deposit for Verification"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Info Highlight & Gift Box Banner */}
        <section className="rounded-[20px] bg-gradient-to-r from-[#EEF2FF] via-[#E9EEFF] to-[#E3E7FF] border border-[#D4DFFF] px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 shadow-[0_6px_18px_rgba(37,99,235,0.06)]">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Info className="w-4 h-4" />
            </span>
            <ul className="space-y-1 text-xs sm:text-[13px] font-semibold text-[#0F172A]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                <span className="tabular-nums">
                  Minimum Deposit: {formatTaka(minDisplayAmount, sym)}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                <span>Instant Credit</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                <span>Secure &amp; Reliable</span>
              </li>
            </ul>
          </div>

          <DepositGiftBannerArt className="w-24 h-16 sm:w-32 sm:h-20 -my-1" />
        </section>

        {/* Recent Deposit Requests */}
        <section className="rounded-[22px] border border-slate-200/85 bg-white overflow-hidden shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
          <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0B1F66] to-[#1D4ED8] text-white flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white">Recent Deposit Requests</h3>
            <button
              type="button"
              onClick={loadDeposits}
              aria-label="Refresh deposit requests"
              className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="p-4 sm:p-5">
            {recentDeposits.length === 0 ? (
              <p className="py-6 text-center text-xs sm:text-sm text-slate-500">
                No deposit submissions yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentDeposits.slice(0, 8).map((p) => (
                  <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A]">
                        {p.gateway} · <span className="font-mono">{p.trxId}</span>
                      </p>
                      {p.agentUsername && (
                        <p className="mt-0.5 text-xs font-mono font-semibold text-[#1D4ED8]">
                          Agent: @{p.agentUsername}
                          {p.agentDistrict ? ` (${p.agentDistrict})` : ""}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500">{p.verificationNote}</p>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
                        {new Date(p.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <p className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                        +{formatTaka(p.amount, sym)}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                          p.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {p.status === "approved" ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : p.status === "pending" ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
