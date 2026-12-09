import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  History,
  Inbox,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Package,
  PackagePlus,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  TicketPercent,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import deskSettingsHeroImg from "../assets/images/desk_settings_hero_shield_1795856721971.jpg";
import subAgentHeroImg from "../assets/images/subagent_network_hero_emblem_1795856212765.jpg";
import { AgentCashInTab } from "../components/agent/AgentCashInTab";
import { AgentCashOutTab } from "../components/agent/AgentCashOutTab";
import { AgentDeskOverview } from "../components/agent/AgentDeskOverview";
import { AgentDirectTransferTab } from "../components/agent/AgentDirectTransferTab";
import { AgentHistoryTab } from "../components/agent/AgentHistoryTab";
import { AgentInboxTab } from "../components/agent/AgentInboxTab";
import { AgentShopPanelWorkspace } from "../components/agent/AgentShopPanelWorkspace";
import { AgentSmsForwarderTab } from "../components/agent/AgentSmsForwarderTab";
import { ShopCouponsWorkspace } from "../components/shop/ShopCouponsWorkspace";
import { formatTaka } from "../components/LotteryVisuals";
import { useToast } from "../components/ToastProvider";
import { UserAvatar } from "../components/UserAvatar";
import { apiRequest } from "../lib/api";
import { useRealtimeEvents } from "../lib/realtime";
import type {
  AgentGatewayConfig,
  AgentHistoryItem,
  AgentInboxThread,
  AgentPaymentGatewayKey,
  AgentPaymentGateways,
  AgentPlayerLookupResult,
  AgentPortalOverviewResponse,
  DistrictAgent,
  PaymentRecord,
  PublicUser,
  WithdrawalRecord,
} from "../types/lottery";

type AgentTab =
  | "overview"
  | "cash-in"
  | "cash-out"
  | "transfer"
  | "sms-forwarder"
  | "history"
  | "inbox"
  | "add-product"
  | "manage-products"
  | "shop-orders"
  | "shop-coupons"
  | "sub-agents"
  | "settings";

type HistoryFilter = "all" | "cash_in" | "cash_out" | "direct_transfer" | "commission";

interface AgentDashboardProps {
  currentUser: PublicUser;
  siteName?: string;
  onUserUpdated?: (user: PublicUser) => void;
  onExitToSite: () => void;
  onOpenShop?: () => void;
  onOpenShopProduct?: (productId: string) => void;
  onLogout: () => void;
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

const AGENT_GATEWAY_KEYS: AgentPaymentGatewayKey[] = [
  "bKash",
  "Nagad",
  "Rocket",
  "Upay",
  "TapTap",
  "Bank",
];

const PAYMENT_CHANNELS = ["bKash", "Nagad", "Rocket", "Upay", "TapTap", "Bank"];

function buildDefaultAgentGateways(agent?: DistrictAgent | null): Record<AgentPaymentGatewayKey, AgentGatewayConfig> {
  const existing = agent?.paymentGateways || {};
  const activeChannels = agent?.channels || ["bKash", "Nagad"];
  const fallbackPhone = agent?.phone || "";
  const map = {} as Record<AgentPaymentGatewayKey, AgentGatewayConfig>;
  for (const key of AGENT_GATEWAY_KEYS) {
    const entry = existing[key];
    map[key] = {
      enabled: entry ? Boolean(entry.enabled) : activeChannels.includes(key),
      number: entry?.number || (key !== "Bank" && activeChannels.includes(key) ? fallbackPhone : ""),
      accountType: entry?.accountType || (key === "Bank" ? "Bank Account" : "Personal"),
      instructions: entry?.instructions || "",
    };
  }
  return map;
}

function compressAgentAvatarPreservingAspect(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (JPG, PNG, or WebP)."));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the selected image."));
    };
    img.onload = () => {
      try {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Image processing unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error("Image compression failed."));
      }
    };
    img.src = objectUrl;
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function csvCell(value: unknown): string {
  const s = String(value ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export function AgentDashboard({
  currentUser,
  siteName = "Lottery Winner",
  onUserUpdated,
  onExitToSite,
  onOpenShop,
  onOpenShopProduct,
  onLogout,
}: AgentDashboardProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<AgentTab>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<AgentPortalOverviewResponse | null>(null);
  const [shopPendingBadge, setShopPendingBadge] = useState(0);
  const [shopOrdersPendingBadge, setShopOrdersPendingBadge] = useState(0);

  // Cash-In / Cash-Out queue filters & processing
  const [cashInFilter, setCashInFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [cashInQuery, setCashInQuery] = useState("");
  const [cashOutFilter, setCashOutFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [cashOutQuery, setCashOutQuery] = useState("");
  const [actionNotes, setActionNotes] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // OTP-Verified Direct Player Cash-Out Desk state
  const [lookupInput, setLookupInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookedUpPlayer, setLookedUpPlayer] = useState<AgentPlayerLookupResult | null>(null);
  const [otpCashOutAmount, setOtpCashOutAmount] = useState("");
  const [otpCashOutGateway, setOtpCashOutGateway] = useState("bKash");
  const [otpCashOutCode, setOtpCashOutCode] = useState("");
  const [otpCashOutNote, setOtpCashOutNote] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSentAt, setOtpSentAt] = useState<number | null>(null);
  const [otpCountdownSec, setOtpCountdownSec] = useState(0);
  const [executingOtpCashOut, setExecutingOtpCashOut] = useState(false);
  const [lastOtpReceipt, setLastOtpReceipt] = useState<{
    withdrawalId: string;
    playerUsername: string;
    amount: number;
    commission: number;
    playerNewBalance: number;
    agentNewBalance: number;
  } | null>(null);

  // Quick Float Cash-In Transfer state
  const [transferPlayer, setTransferPlayer] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferGateway, setTransferGateway] = useState("bKash");
  const [transferNote, setTransferNote] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);

  // Unified History Tab state
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [historyQuery, setHistoryQuery] = useState("");

  // Agent Inbox Chat state
  const [selectedThreadKey, setSelectedThreadKey] = useState<string | null>(null);
  const [mobileInboxViewingThread, setMobileInboxViewingThread] = useState(false);
  const [inboxQuery, setInboxQuery] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  // Sub-Agent Management & Creation Modal state
  const [subQuery, setSubQuery] = useState("");
  const [subStatusFilter, setSubStatusFilter] = useState<
    "all" | "online" | "offline" | "suspended"
  >("all");
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subFullName, setSubFullName] = useState("");
  const [subUsername, setSubUsername] = useState("");
  const [subPhone, setSubPhone] = useState("");
  const [subDistrict, setSubDistrict] = useState("");
  const [subCommission, setSubCommission] = useState("2.5");
  const [subLoginEmail, setSubLoginEmail] = useState("");
  const [subLoginPassword, setSubLoginPassword] = useState("");
  const [subSaving, setSubSaving] = useState(false);
  const [subBusyId, setSubBusyId] = useState<string | null>(null);

  // Agent Desk Profile Settings state
  const avatarCacheKey = `lw_agent_avatar_cache_${currentUser.id}`;
  const [profileFullName, setProfileFullName] = useState("");
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(() => {
    try {
      return window.localStorage.getItem(avatarCacheKey) || currentUser.avatarUrl || "";
    } catch {
      return currentUser.avatarUrl || "";
    }
  });
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const profileAvatarDirtyRef = useRef(false);
  const profileFormDirtyRef = useRef(false);
  const [profilePassword, setProfilePassword] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileDistrict, setProfileDistrict] = useState("");
  const [profileDivision, setProfileDivision] = useState("Dhaka");
  const [profileChannels, setProfileChannels] = useState<string[]>(["bKash", "Nagad"]);
  const [profileGateways, setProfileGateways] = useState<Record<AgentPaymentGatewayKey, AgentGatewayConfig>>(() =>
    buildDefaultAgentGateways(null)
  );
  const [profileSaving, setProfileSaving] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, []);

  const loadAgentPortal = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await apiRequest<AgentPortalOverviewResponse>("/api/agent/overview");
        setData(res);
        if (typeof res.stats?.pendingShopOrders === "number") {
          setShopOrdersPendingBadge(res.stats.pendingShopOrders);
        }
        if (onUserUpdated) {
          onUserUpdated(res.user);
        }
        if (!profileFormDirtyRef.current) {
          setProfileFullName(res.agent.fullName || "");
          setProfilePhone(res.agent.phone || "");
          setProfileDistrict(res.agent.district || "");
          setProfileDivision(res.agent.division || "Dhaka");
          setProfileChannels(
            res.agent.channels && res.agent.channels.length > 0
              ? res.agent.channels
              : ["bKash", "Nagad"]
          );
          setProfileGateways(buildDefaultAgentGateways(res.agent));
        }
        if (!profileAvatarDirtyRef.current) {
          const serverAvatar = res.agent.avatarUrl || res.user.avatarUrl || "";
          let cachedAvatar = "";
          try {
            cachedAvatar = window.localStorage.getItem(avatarCacheKey) || "";
          } catch {
            cachedAvatar = "";
          }
          // Prefer server avatar if it is a custom uploaded photo or cache is empty; keep cache if server is still SVG while user just saved
          if (serverAvatar && !serverAvatar.startsWith("data:image/svg+xml")) {
            setProfileAvatarUrl(serverAvatar);
            try {
              window.localStorage.setItem(avatarCacheKey, serverAvatar);
            } catch {
              // ignore storage quota
            }
          } else if (cachedAvatar) {
            setProfileAvatarUrl(cachedAvatar);
          } else {
            setProfileAvatarUrl(serverAvatar);
          }
        }
        if (res.inboxThreads.length > 0) {
          setSelectedThreadKey((prev) =>
            prev && res.inboxThreads.some((t) => t.conversationKey === prev)
              ? prev
              : res.inboxThreads[0].conversationKey
          );
        }
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Could not load Agent Dashboard.",
            "error"
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [avatarCacheKey, onUserUpdated, showToast]
  );

  useEffect(() => {
    void loadAgentPortal(false);
    const interval = window.setInterval(() => {
      void loadAgentPortal(true);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [loadAgentPortal]);

  useRealtimeEvents(
    [
      "shop:catalog_updated",
      "shop:orders_updated",
      "agent:sms_updated",
      "agent:portal_updated",
      "ws:reconnected",
    ],
    () => {
      void loadAgentPortal(true);
    }
  );

  // Countdown timer for sent 5-minute Cash-Out OTP
  useEffect(() => {
    if (!otpSentAt) {
      setOtpCountdownSec(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((otpSentAt + 300_000 - Date.now()) / 1000));
      setOtpCountdownSec(remaining);
      if (remaining === 0) setOtpSentAt(null);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [otpSentAt]);

  const sym = data?.settings.currencySymbol || "৳";
  const agent = data?.agent;
  const stats = data?.stats;
  const isMasterAgent = (agent?.tier || "agent") === "agent";

  // Cash-In computed metrics & filters
  const cashInCounts = useMemo(() => {
    const list = data?.cashInRequests || [];
    const pending = list.filter((p) => p.status === "pending");
    const approved = list.filter((p) => p.status === "approved");
    const rejected = list.filter((p) => p.status === "rejected");
    return {
      all: list.length,
      pending: pending.length,
      approved: approved.length,
      rejected: rejected.length,
      pendingValue: pending.reduce((sum, p) => sum + p.amount, 0),
    };
  }, [data?.cashInRequests]);

  const filteredCashIn = useMemo(() => {
    const list = data?.cashInRequests || [];
    const q = cashInQuery.trim().toLowerCase();
    return list.filter((p) => {
      if (cashInFilter !== "all" && p.status !== cashInFilter) return false;
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.trxId.toLowerCase().includes(q) ||
        p.senderNumber.toLowerCase().includes(q) ||
        p.gateway.toLowerCase().includes(q)
      );
    });
  }, [data?.cashInRequests, cashInFilter, cashInQuery]);

  // Cash-Out computed metrics & filters
  const cashOutCounts = useMemo(() => {
    const list = data?.cashOutRequests || [];
    const pending = list.filter((w) => w.status === "pending");
    const approved = list.filter((w) => w.status === "approved");
    const rejected = list.filter((w) => w.status === "rejected");
    return {
      all: list.length,
      pending: pending.length,
      approved: approved.length,
      rejected: rejected.length,
      pendingValue: pending.reduce((sum, w) => sum + w.amount, 0),
    };
  }, [data?.cashOutRequests]);

  const filteredCashOut = useMemo(() => {
    const list = data?.cashOutRequests || [];
    const q = cashOutQuery.trim().toLowerCase();
    return list.filter((w) => {
      if (cashOutFilter !== "all" && w.status !== cashOutFilter) return false;
      if (!q) return true;
      return (
        w.username.toLowerCase().includes(q) ||
        w.targetAccount.toLowerCase().includes(q) ||
        w.gateway.toLowerCase().includes(q) ||
        (w.adminNote || "").toLowerCase().includes(q)
      );
    });
  }, [data?.cashOutRequests, cashOutFilter, cashOutQuery]);

  // Unified History metrics & filters
  const historyList: AgentHistoryItem[] = useMemo(() => data?.history || [], [data?.history]);

  const historyCounts = useMemo(() => {
    return {
      all: historyList.length,
      cash_in: historyList.filter((h) => h.type === "cash_in").length,
      cash_out: historyList.filter((h) => h.type === "cash_out").length,
      direct_transfer: historyList.filter((h) => h.type === "direct_transfer").length,
      commission: historyList.filter((h) => h.type === "commission").length,
    };
  }, [historyList]);

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return historyList.filter((item) => {
      if (historyFilter !== "all" && item.type !== historyFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.playerUsername || "").toLowerCase().includes(q) ||
        (item.gateway || "").toLowerCase().includes(q) ||
        (item.reference || "").toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [historyList, historyFilter, historyQuery]);

  // Inbox threads search & active thread
  const filteredThreads = useMemo(() => {
    const list = data?.inboxThreads || [];
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.playerFullName.toLowerCase().includes(q) ||
        t.playerUsername.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
    );
  }, [data?.inboxThreads, inboxQuery]);

  const activeThread: AgentInboxThread | null = useMemo(() => {
    if (!data?.inboxThreads?.length) return null;
    return (
      data.inboxThreads.find((t) => t.conversationKey === selectedThreadKey) ||
      data.inboxThreads[0]
    );
  }, [data?.inboxThreads, selectedThreadKey]);

  // Sub-Agents search, status filter & metrics
  const filteredSubAgents = useMemo(() => {
    const list = data?.subAgents || [];
    const q = subQuery.trim().toLowerCase();
    return list.filter((s) => {
      const isSusp = s.status === "suspended";
      if (subStatusFilter === "online" && (isSusp || !s.isOnline)) return false;
      if (subStatusFilter === "offline" && (isSusp || s.isOnline)) return false;
      if (subStatusFilter === "suspended" && !isSusp) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.district.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.loginEmail || "").toLowerCase().includes(q)
      );
    });
  }, [data?.subAgents, subQuery, subStatusFilter]);

  const subAgentStats = useMemo(() => {
    const list = data?.subAgents || [];
    return {
      total: list.length,
      online: list.filter((s) => s.isOnline && s.status !== "suspended").length,
      active: list.filter((s) => s.status !== "suspended").length,
      orders: list.reduce((sum, s) => sum + (s.totalOrders || 0), 0),
    };
  }, [data?.subAgents]);

  // Handlers
  const handleToggleOnline = async () => {
    if (!agent) return;
    setTogglingOnline(true);
    try {
      const nextOnline = !agent.isOnline;
      await apiRequest("/api/agent/profile", {
        method: "PUT",
        body: { isOnline: nextOnline },
      });
      showToast(
        nextOnline ? "Agent Desk is now Online for player orders." : "Agent Desk set to Offline.",
        "info"
      );
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not toggle status.", "error");
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleLookupPlayer = useCallback(
    async (explicitQuery?: string) => {
      const q = (explicitQuery ?? lookupInput).trim();
      if (!q) {
        setLookupError("Enter a player username, email, or phone number.");
        return;
      }
      setLookupBusy(true);
      setLookupError(null);
      setLastOtpReceipt(null);
      try {
        const res = await apiRequest<{ success: boolean; player: AgentPlayerLookupResult }>(
          `/api/agent/players/lookup?q=${encodeURIComponent(q)}`
        );
        setLookedUpPlayer(res.player);
        setLookupInput(res.player.username);
        setOtpSentAt(null);
        setOtpCashOutCode("");
      } catch (err: unknown) {
        setLookedUpPlayer(null);
        setLookupError(err instanceof Error ? err.message : "Player not found.");
      } finally {
        setLookupBusy(false);
      }
    },
    [lookupInput]
  );

  const handleRequestPlayerOtp = async () => {
    if (!lookedUpPlayer) {
      showToast("Search and select a player first.", "error");
      return;
    }
    const amt = Number(otpCashOutAmount);
    if (!Number.isFinite(amt) || amt < 10) {
      showToast("Enter a valid Cash-Out amount (min 10) before sending OTP.", "error");
      return;
    }
    if (amt > lookedUpPlayer.balance) {
      showToast(
        `Amount exceeds @${lookedUpPlayer.username}'s available balance (${formatTaka(lookedUpPlayer.balance, sym)}).`,
        "error"
      );
      return;
    }
    setSendingOtp(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        expiresInSeconds: number;
      }>("/api/agent/cash-out/request-otp", {
        method: "POST",
        body: {
          playerIdentifier: lookedUpPlayer.username,
          amount: amt,
        },
      });
      setOtpSentAt(Date.now());
      showToast(res.message, "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not send OTP to player.", "error");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleExecuteOtpCashOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookedUpPlayer) {
      showToast("Search a player username first.", "error");
      return;
    }
    const amt = Number(otpCashOutAmount);
    if (!Number.isFinite(amt) || amt < 10) {
      showToast("Enter a valid Cash-Out amount (min 10).", "error");
      return;
    }
    if (amt > lookedUpPlayer.balance) {
      showToast("Insufficient player wallet balance.", "error");
      return;
    }
    const cleanedOtp = otpCashOutCode.replace(/\D/g, "");
    if (cleanedOtp.length !== 6) {
      showToast("6-digit Player OTP is strictly required to complete Cash-Out.", "error");
      return;
    }

    setExecutingOtpCashOut(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message: string;
        withdrawalId: string;
        playerUsername: string;
        playerNewBalance: number;
        amount: number;
        commission: number;
        agentNewBalance: number;
      }>("/api/agent/cash-out/direct", {
        method: "POST",
        body: {
          playerIdentifier: lookedUpPlayer.username,
          amount: amt,
          otpCode: cleanedOtp,
          gateway: otpCashOutGateway,
          note: otpCashOutNote.trim(),
        },
      });
      showToast(res.message, "success");
      setLookedUpPlayer((prev) =>
        prev ? { ...prev, balance: res.playerNewBalance } : prev
      );
      setLastOtpReceipt({
        withdrawalId: res.withdrawalId,
        playerUsername: res.playerUsername,
        amount: res.amount,
        commission: res.commission,
        playerNewBalance: res.playerNewBalance,
        agentNewBalance: res.agentNewBalance,
      });
      setOtpCashOutAmount("");
      setOtpCashOutCode("");
      setOtpCashOutNote("");
      setOtpSentAt(null);
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "OTP Cash-Out failed.", "error");
    } finally {
      setExecutingOtpCashOut(false);
    }
  };

  const handleProcessCashIn = async (payment: PaymentRecord, action: "approve" | "reject") => {
    setBusyOrderId(payment.id);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/agent/cash-in/${payment.id}/process`,
        {
          method: "POST",
          body: { action, note: (actionNotes[payment.id] || "").trim() },
        }
      );
      showToast(res.message, action === "approve" ? "success" : "info");
      setActionNotes((prev) => {
        const next = { ...prev };
        delete next[payment.id];
        return next;
      });
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Cash-In processing failed.", "error");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleProcessCashOut = async (wd: WithdrawalRecord, action: "approve" | "reject") => {
    setBusyOrderId(wd.id);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/agent/cash-out/${wd.id}/process`,
        {
          method: "POST",
          body: { action, note: (actionNotes[wd.id] || "").trim() },
        }
      );
      showToast(res.message, action === "approve" ? "success" : "info");
      setActionNotes((prev) => {
        const next = { ...prev };
        delete next[wd.id];
        return next;
      });
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Cash-Out processing failed.", "error");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleQuickTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferBusy(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        "/api/agent/quick-transfer",
        {
          method: "POST",
          body: {
            playerIdentifier: transferPlayer.trim(),
            amount: Number(transferAmount),
            gateway: transferGateway,
            note: transferNote.trim(),
          },
        }
      );
      showToast(res.message, "success");
      setTransferPlayer("");
      setTransferAmount("");
      setTransferNote("");
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Transfer failed.", "error");
    } finally {
      setTransferBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyDraft.trim()) return;
    setReplyBusy(true);
    try {
      await apiRequest(`/api/agent/inbox/${activeThread.playerId}/reply`, {
        method: "POST",
        body: { message: replyDraft.trim() },
      });
      setReplyDraft("");
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not send reply.", "error");
    } finally {
      setReplyBusy(false);
    }
  };

  const handleCreateSubAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubSaving(true);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        "/api/agent/sub-agents",
        {
          method: "POST",
          body: {
            fullName: subFullName.trim(),
            username: subUsername.trim(),
            phone: subPhone.trim(),
            district: subDistrict.trim(),
            commissionRate: Number(subCommission) || 2.5,
            loginEmail: subLoginEmail.trim() || undefined,
            loginPassword: subLoginPassword.trim() || undefined,
          },
        }
      );
      showToast(res.message, "success");
      setSubModalOpen(false);
      setSubFullName("");
      setSubUsername("");
      setSubPhone("");
      setSubDistrict("");
      setSubLoginEmail("");
      setSubLoginPassword("");
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not create Sub-Agent.", "error");
    } finally {
      setSubSaving(false);
    }
  };

  const handleUpdateSubAgent = async (
    subId: string,
    payload: { isOnline?: boolean; status?: "active" | "suspended" }
  ) => {
    setSubBusyId(subId);
    try {
      await apiRequest(`/api/agent/sub-agents/${subId}`, {
        method: "PUT",
        body: payload,
      });
      showToast("Sub-Agent status updated.", "success");
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Update failed.", "error");
    } finally {
      setSubBusyId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const enabledGateways = AGENT_GATEWAY_KEYS.filter((k) => profileGateways[k]?.enabled);
    if (enabledGateways.length === 0) {
      showToast("Please enable at least one payment gateway (e.g. bKash or Nagad).", "error");
      return;
    }
    setProfileSaving(true);
    try {
      const payloadGateways: AgentPaymentGateways = {};
      for (const k of AGENT_GATEWAY_KEYS) {
        const cfg = profileGateways[k];
        payloadGateways[k] = {
          enabled: Boolean(cfg?.enabled),
          number: (cfg?.number || "").trim(),
          accountType: (cfg?.accountType || (k === "Bank" ? "Bank Account" : "Personal")).trim(),
          instructions: (cfg?.instructions || "").trim(),
        };
      }
      const res = await apiRequest<{ success: boolean; message: string; agent: DistrictAgent }>("/api/agent/profile", {
        method: "PUT",
        body: {
          fullName: profileFullName.trim(),
          avatarUrl: profileAvatarUrl.trim(),
          password: profilePassword.trim() || undefined,
          phone: profilePhone.trim(),
          district: profileDistrict.trim(),
          division: profileDivision,
          channels: enabledGateways,
          paymentGateways: payloadGateways,
        },
      });
      profileAvatarDirtyRef.current = false;
      profileFormDirtyRef.current = false;
      if (res.agent?.avatarUrl) {
        setProfileAvatarUrl(res.agent.avatarUrl);
        try {
          window.localStorage.setItem(avatarCacheKey, res.agent.avatarUrl);
        } catch {
          // ignore storage quota
        }
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              agent: res.agent,
              user: {
                ...prev.user,
                fullName: res.agent.fullName,
                avatarUrl: res.agent.avatarUrl,
                phone: res.agent.phone,
              },
            }
          : prev
      );
      setProfileChannels(enabledGateways);
      setProfilePassword("");
      showToast("Agent Desk profile & payment gateways updated.", "success");
      await loadAgentPortal(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save profile.", "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleExportHistoryCsv = () => {
    if (filteredHistory.length === 0) {
      showToast("No history rows to export.", "info");
      return;
    }
    const headers = [
      "Date",
      "Category",
      "Title",
      "Player",
      "Gateway",
      "Reference",
      "Direction",
      "Amount",
      "Status",
      "OTP Verified",
      "Note",
    ];
    const rows = filteredHistory.map((item) => [
      item.createdAt,
      item.type,
      item.title,
      item.playerUsername ? `@${item.playerUsername}` : "",
      item.gateway || "",
      item.reference || "",
      item.direction,
      item.amount,
      item.status,
      item.otpVerified ? "Yes" : "No",
      item.note,
    ]);
    const csv = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join(
      "\n"
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `agent-history-${agent?.username || "desk"}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredHistory.length} history records to CSV.`, "success");
  };

  const copyValue = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const navItems: Array<{
    id: AgentTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    hidden?: boolean;
  }> = [
    { id: "overview", label: "Agent Overview", icon: BarChart3 },
    {
      id: "cash-in",
      label: "Cash-In Orders",
      icon: ArrowDownLeft,
      badge: stats?.pendingCashIn,
    },
    {
      id: "cash-out",
      label: "Cash-Out Desk",
      icon: ArrowUpRight,
      badge: stats?.pendingCashOut,
    },
    { id: "transfer", label: "Direct Cash-In", icon: Wallet },
    { id: "sms-forwarder", label: "SMS Forwarder", icon: Smartphone },
    {
      id: "history",
      label: "History",
      icon: History,
    },
    {
      id: "inbox",
      label: "Player Inbox",
      icon: Inbox,
      badge: stats?.unreadMessagesCount,
    },
    {
      id: "add-product",
      label: "Shop: Add Product",
      icon: PackagePlus,
    },
    {
      id: "manage-products",
      label: "Shop: Manage Products",
      icon: Layers,
      badge: shopPendingBadge,
    },
    {
      id: "shop-orders",
      label: "Shop: Orders",
      icon: Package,
      badge: shopOrdersPendingBadge || stats?.pendingShopOrders,
    },
    {
      id: "shop-coupons",
      label: "Shop: Coupon Codes",
      icon: TicketPercent,
    },
    {
      id: "sub-agents",
      label: "Sub-Agents",
      icon: Users,
      badge: stats?.subAgentsCount,
      hidden: !isMasterAgent,
    },
    { id: "settings", label: "Desk Settings", icon: Settings },
  ];

  const activeNavMeta = navItems.find((n) => n.id === tab) || navItems[0];

  const selectTab = (next: AgentTab) => {
    setTab(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const jumpToOtpCashOutForPlayer = (username: string) => {
    setLookupInput(username);
    selectTab("cash-out");
    void handleLookupPlayer(username);
  };

  // Live preview calculations for OTP Direct Cash-Out
  const parsedOtpAmount = Number(otpCashOutAmount) || 0;
  const estOtpCommission =
    parsedOtpAmount > 0 && stats
      ? Math.round(parsedOtpAmount * (stats.commissionRate / 100) * 100) / 100
      : 0;
  const estAgentCredit = Math.round((parsedOtpAmount + estOtpCommission) * 100) / 100;
  const otpDigitsCount = otpCashOutCode.replace(/\D/g, "").length;
  const canSubmitOtpCashOut =
    Boolean(lookedUpPlayer) &&
    lookedUpPlayer?.status === "active" &&
    parsedOtpAmount >= 10 &&
    parsedOtpAmount <= (lookedUpPlayer?.balance ?? 0) &&
    otpDigitsCount === 6 &&
    !executingOtpCashOut;

  const siteWords = siteName.trim().split(/\s+/);
  const siteFirstWord = siteWords[0] || "Lottery";
  const siteRestWords = siteWords.slice(1).join(" ");

  const renderSidebar = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#050C26] text-slate-100">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between gap-3 border-b border-blue-400/20 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-yellow-300 to-amber-500 text-[#071128] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(250,204,21,0.35)]">
            <Crown className="w-4 h-4 stroke-[2.3]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-white tracking-tight truncate">{siteName}</p>
            <p className="text-[11px] text-amber-300/85 font-medium">
              {isMasterAgent ? "Master Agent Portal" : "Sub-Agent Portal"}
            </p>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close agent menu"
            className="w-9 h-9 rounded-lg border border-blue-400/25 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Agent Float Summary Strip */}
      <div className="px-4 py-3.5 border-b border-blue-400/20 bg-[#04091E]">
        <p className="text-[11px] text-slate-400">Available Float Balance</p>
        <p className="mt-0.5 font-mono text-lg font-extrabold text-[#FACC15] tabular-nums">
          {formatTaka(stats?.floatBalance ?? currentUser.balance, sym)}
        </p>
        <p className="mt-1 text-[11px] text-sky-200/75 truncate">
          {agent?.district || "District"} · Commission {stats?.commissionRate ?? 4.5}%
        </p>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Agent Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems
          .filter((item) => !item.hidden)
          .map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full min-h-[42px] flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-amber-400/20 to-indigo-500/20 text-white font-bold border border-amber-400/45 shadow-[0_0_12px_rgba(250,204,21,0.12)]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-[#FACC15]" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      active ? "text-[#FACC15]" : "text-amber-300"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* Bottom Profile & Exit Actions */}
      <div className="p-4 border-t border-blue-400/20 space-y-3 shrink-0 bg-[#04091E]">
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            src={previewObjectUrl || profileAvatarUrl || agent?.avatarUrl || currentUser.avatarUrl}
            name={agent?.fullName || currentUser.fullName}
            size="sm"
            className="w-8 h-8 border border-white/15 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {agent?.fullName || currentUser.fullName}
            </p>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              @{agent?.username || currentUser.username}
            </p>
          </div>
        </div>
        {onOpenShop && (
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onOpenShop();
            }}
            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 hover:bg-amber-400/20 px-2.5 text-xs font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Open Separate Shop Panel
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onExitToSite();
            }}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-300" />
            Storefront
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onLogout();
            }}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 text-xs font-medium text-rose-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full flex bg-[#F6F8FB] text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 sticky top-0 h-screen border-r border-slate-800/70 z-20">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Agent Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Sticky Royal Header */}
        <header className="sticky top-0 z-30 h-16 bg-gradient-to-r from-[#050B27]/95 via-[#0A1647]/95 to-[#050B27]/95 backdrop-blur-md border-b border-blue-400/25 text-white px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shadow-[0_6px_24px_rgba(4,8,30,0.45)]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open agent menu"
              className="lg:hidden w-10 h-10 rounded-xl border border-blue-400/35 bg-[#0E1E59]/85 hover:border-amber-400/60 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15] shrink-0 drop-shadow-[0_0_8px_rgba(250,204,21,0.45)]" />
            <div className="min-w-0">
              <p className="text-base sm:text-lg font-extrabold leading-tight tracking-tight truncate">
                <span className="text-white">{siteFirstWord}</span>
                {siteRestWords && (
                  <span className="text-[#FACC15]"> {siteRestWords}</span>
                )}
              </p>
              <p className="text-[11px] text-sky-200/80 truncate">
                Agent Console · {activeNavMeta.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleOnline()}
              disabled={togglingOnline || !agent}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-bold rounded-xl border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                agent?.isOnline
                  ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  : "border-blue-400/30 bg-[#0D1B4D]/85 text-slate-200 hover:border-blue-400/55"
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{agent?.isOnline ? "Online" : "Offline"}</span>
              <span className="hidden md:inline">{agent?.isOnline ? "· Desk" : "· Desk"}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadAgentPortal(false)}
              disabled={refreshing}
              aria-label="Refresh agent portal"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-bold text-white bg-[#0D1B4D]/85 border border-blue-400/30 hover:border-amber-400/55 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => selectTab("cash-out")}
              aria-label="Open OTP Cash-Out"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-extrabold text-[#071128] bg-gradient-to-r from-yellow-300 via-amber-400 to-yellow-400 hover:from-yellow-200 hover:to-amber-300 rounded-xl whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_14px_rgba(251,191,36,0.28)] transition-all"
            >
              <KeyRound className="w-3.5 h-3.5 stroke-[2.3]" />
              <span className="hidden sm:inline">OTP Cash-Out</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {loading && !data ? (
            <div className="space-y-6 animate-pulse">
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="h-32 bg-[#071A17]" />
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-slate-200">
                  {[0, 1, 2, 3].map((k) => (
                    <div key={k} className="p-5 space-y-2">
                      <div className="h-3 w-24 rounded bg-slate-200" />
                      <div className="h-7 w-28 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : data && agent && stats ? (
            <>
              {/* ==================== OVERVIEW / DESK TAB ==================== */}
              {tab === "overview" && (
                <AgentDeskOverview
                  agent={agent}
                  user={data.user}
                  stats={stats}
                  cashInRequests={data.cashInRequests}
                  cashOutRequests={data.cashOutRequests}
                  history={historyList}
                  currencySymbol={sym}
                  avatarSrc={previewObjectUrl || profileAvatarUrl || agent.avatarUrl || currentUser.avatarUrl}
                  isMasterAgent={isMasterAgent}
                  shopPendingBadge={shopPendingBadge}
                  shopOrdersPendingBadge={shopOrdersPendingBadge}
                  refreshing={refreshing}
                  togglingOnline={togglingOnline}
                  busyOrderId={busyOrderId}
                  transferPlayer={transferPlayer}
                  transferAmount={transferAmount}
                  transferGateway={transferGateway}
                  transferNote={transferNote}
                  transferBusy={transferBusy}
                  onChangeTransferPlayer={setTransferPlayer}
                  onChangeTransferAmount={setTransferAmount}
                  onChangeTransferGateway={setTransferGateway}
                  onChangeTransferNote={setTransferNote}
                  onSubmitQuickTransfer={handleQuickTransfer}
                  onProcessCashIn={(pay, action) => void handleProcessCashIn(pay, action)}
                  onProcessCashOut={(wd, action) => void handleProcessCashOut(wd, action)}
                  onRefresh={() => void loadAgentPortal(false)}
                  onToggleOnline={() => void handleToggleOnline()}
                  onSelectTab={(nextTab) => selectTab(nextTab)}
                  onLogout={onLogout}
                />
              )}

              {/* ==================== REDESIGNED CASH-IN ORDERS TAB ==================== */}
              {tab === "cash-in" && (
                <AgentCashInTab
                  currencySymbol={sym}
                  commissionRate={stats.commissionRate}
                  approvedCashInCount={stats.approvedCashInCount}
                  totalCashInVolume={stats.totalCashInVolume}
                  cashInCounts={cashInCounts}
                  cashInFilter={cashInFilter}
                  cashInQuery={cashInQuery}
                  filteredCashIn={filteredCashIn}
                  actionNotes={actionNotes}
                  busyOrderId={busyOrderId}
                  copiedId={copiedId}
                  onChangeFilter={setCashInFilter}
                  onChangeQuery={setCashInQuery}
                  onChangeActionNote={(id, note) =>
                    setActionNotes((prev) => ({
                      ...prev,
                      [id]: note,
                    }))
                  }
                  onCopyTrxId={copyValue}
                  onProcessCashIn={(pay, action) => void handleProcessCashIn(pay, action)}
                  onSelectTab={(nextTab) => selectTab(nextTab)}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ==================== REDESIGNED CASH-OUT TAB (OTP DESK + QUEUE) ==================== */}
              {tab === "cash-out" && (
                <AgentCashOutTab
                  currencySymbol={sym}
                  floatBalance={stats.floatBalance}
                  commissionRate={stats.commissionRate}
                  approvedCashOutCount={stats.approvedCashOutCount}
                  totalCashOutVolume={stats.totalCashOutVolume}
                  cashOutCounts={cashOutCounts}
                  agentChannels={agent.channels}
                  paymentChannelsFallback={PAYMENT_CHANNELS}
                  lookupInput={lookupInput}
                  lookupBusy={lookupBusy}
                  lookupError={lookupError}
                  lookedUpPlayer={lookedUpPlayer}
                  otpCashOutAmount={otpCashOutAmount}
                  otpCashOutGateway={otpCashOutGateway}
                  otpCashOutCode={otpCashOutCode}
                  otpCashOutNote={otpCashOutNote}
                  sendingOtp={sendingOtp}
                  otpCountdownSec={otpCountdownSec}
                  executingOtpCashOut={executingOtpCashOut}
                  parsedOtpAmount={parsedOtpAmount}
                  estOtpCommission={estOtpCommission}
                  estAgentCredit={estAgentCredit}
                  otpDigitsCount={otpDigitsCount}
                  canSubmitOtpCashOut={canSubmitOtpCashOut}
                  lastOtpReceipt={lastOtpReceipt}
                  cashOutFilter={cashOutFilter}
                  cashOutQuery={cashOutQuery}
                  filteredCashOut={filteredCashOut}
                  actionNotes={actionNotes}
                  busyOrderId={busyOrderId}
                  copiedId={copiedId}
                  onChangeLookupInput={setLookupInput}
                  onLookupPlayer={(q) => void handleLookupPlayer(q)}
                  onClearPlayer={() => {
                    setLookedUpPlayer(null);
                    setLookupInput("");
                    setOtpCashOutAmount("");
                    setOtpCashOutCode("");
                    setOtpSentAt(null);
                  }}
                  onChangeOtpAmount={setOtpCashOutAmount}
                  onChangeOtpGateway={setOtpCashOutGateway}
                  onChangeOtpCode={setOtpCashOutCode}
                  onChangeOtpNote={setOtpCashOutNote}
                  onRequestOtp={() => void handleRequestPlayerOtp()}
                  onExecuteOtpCashOut={handleExecuteOtpCashOut}
                  onChangeFilter={setCashOutFilter}
                  onChangeQuery={setCashOutQuery}
                  onChangeActionNote={(id, note) =>
                    setActionNotes((prev) => ({
                      ...prev,
                      [id]: note,
                    }))
                  }
                  onCopyAccount={copyValue}
                  onProcessCashOut={(wd, action) => void handleProcessCashOut(wd, action)}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ==================== DIRECT CASH-IN TRANSFER TAB ==================== */}
              {tab === "transfer" && (
                <AgentDirectTransferTab
                  currencySymbol={sym}
                  floatBalance={stats.floatBalance}
                  commissionRate={stats.commissionRate}
                  approvedCashInCount={stats.approvedCashInCount}
                  totalCashInVolume={stats.totalCashInVolume}
                  agentChannels={agent.channels}
                  paymentChannelsFallback={PAYMENT_CHANNELS}
                  transferPlayer={transferPlayer}
                  transferAmount={transferAmount}
                  transferGateway={transferGateway}
                  transferNote={transferNote}
                  transferBusy={transferBusy}
                  lookupBusy={lookupBusy}
                  lookupError={lookupError}
                  lookedUpPlayer={lookedUpPlayer}
                  recentDirectTransfers={historyList.filter(
                    (h) => h.type === "direct_transfer"
                  )}
                  onChangeTransferPlayer={setTransferPlayer}
                  onChangeTransferAmount={setTransferAmount}
                  onChangeTransferGateway={setTransferGateway}
                  onChangeTransferNote={setTransferNote}
                  onLookupPlayerForTransfer={async (explicitQuery?: string) => {
                    const q = (explicitQuery ?? transferPlayer).trim();
                    if (!q) {
                      showToast("Enter a player username first.", "error");
                      return;
                    }
                    setLookupBusy(true);
                    setLookupError(null);
                    try {
                      const res = await apiRequest<{
                        success: boolean;
                        player: AgentPlayerLookupResult;
                      }>(`/api/agent/players/lookup?q=${encodeURIComponent(q)}`);
                      setLookedUpPlayer(res.player);
                      setTransferPlayer(res.player.username);
                      showToast(
                        `Player @${res.player.username} verified successfully.`,
                        "success"
                      );
                    } catch (err: unknown) {
                      setLookedUpPlayer(null);
                      setLookupError(
                        err instanceof Error ? err.message : "Player not found."
                      );
                      showToast("Player not found.", "error");
                    } finally {
                      setLookupBusy(false);
                    }
                  }}
                  onClearPlayer={() => {
                    setLookedUpPlayer(null);
                    setTransferPlayer("");
                  }}
                  onSubmitQuickTransfer={handleQuickTransfer}
                  onSelectTab={(nextTab) => selectTab(nextTab)}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ==================== NEW UNIFIED HISTORY TAB ==================== */}
              {tab === "history" && (
                <AgentHistoryTab
                  currencySymbol={sym}
                  floatBalance={stats.floatBalance}
                  totalCashInVolume={stats.totalCashInVolume}
                  totalCashOutVolume={stats.totalCashOutVolume}
                  totalCommissionEarned={stats.totalCommissionEarned}
                  historyList={historyList}
                  filteredHistory={filteredHistory}
                  historyCounts={historyCounts}
                  historyFilter={historyFilter}
                  historyQuery={historyQuery}
                  onChangeHistoryFilter={setHistoryFilter}
                  onChangeHistoryQuery={setHistoryQuery}
                  onExportCsv={handleExportHistoryCsv}
                  onSelectTab={(nextTab) => selectTab(nextTab)}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ==================== REDESIGNED PLAYER INBOX TAB ==================== */}
              {tab === "inbox" && (
                <AgentInboxTab
                  currencySymbol={sym}
                  floatBalance={stats.floatBalance}
                  threads={data.inboxThreads}
                  filteredThreads={filteredThreads}
                  activeThread={activeThread}
                  unreadMessagesCount={stats.unreadMessagesCount}
                  inboxQuery={inboxQuery}
                  replyDraft={replyDraft}
                  replyBusy={replyBusy}
                  mobileInboxViewingThread={mobileInboxViewingThread}
                  onChangeInboxQuery={setInboxQuery}
                  onSelectThread={(conversationKey) => {
                    setSelectedThreadKey(conversationKey);
                    setMobileInboxViewingThread(true);
                  }}
                  onBackToThreads={() => setMobileInboxViewingThread(false)}
                  onChangeReplyDraft={setReplyDraft}
                  onSendReply={handleSendReply}
                  onJumpToDirectCashIn={(playerUsername) => {
                    setTransferPlayer(playerUsername);
                    selectTab("transfer");
                  }}
                  onJumpToOtpCashOut={jumpToOtpCashOutForPlayer}
                  onSelectTab={(nextTab) => selectTab(nextTab)}
                  formatDateTime={formatDateTime}
                />
              )}

              {/* ==================== REDESIGNED COSMIC SUB-AGENTS TAB ==================== */}
              {tab === "sub-agents" && isMasterAgent && (
                <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#050821] via-[#070B2A] to-[#04071D] p-2.5 sm:p-5 lg:p-6 border border-indigo-500/25 shadow-[0_24px_64px_rgba(3,5,24,0.65)] space-y-4 sm:space-y-5">
                  {/* Cosmic Sub-Agent Network Hero */}
                  <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0A0F3D] via-[#131352] to-[#1E1159] text-white border border-cyan-400/40 shadow-[0_0_36px_rgba(56,189,248,0.18)] p-3.5 sm:p-6 lg:p-7">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-violet-500/25 blur-3xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-cyan-400/15 blur-3xl"
                    />

                    <div className="relative z-10 space-y-3.5 sm:space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200">
                        <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-amber-300">
                          <Users className="w-4 h-4 text-[#FACC15] shrink-0" />
                          Master Agent Desk · @{agent.username}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-300">
                          {agent.district} District Coverage
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3 sm:gap-6">
                        <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2.5">
                          <h2 className="text-[22px] sm:text-3xl lg:text-[34px] font-black tracking-tight leading-[1.12] text-white">
                            Sub-Agent{" "}
                            <span className="text-[#FACC15] drop-shadow-[0_2px_12px_rgba(250,204,21,0.3)] block sm:inline">
                              Network &amp; Command
                            </span>
                          </h2>
                          <p className="text-[11.5px] sm:text-sm text-indigo-100/85 max-w-2xl leading-relaxed">
                            Create local Sub-Agents with dedicated Agent Portal credentials, monitor
                            real-time availability, manage commissions, and track combined district
                            order volume from one command center.
                          </p>
                        </div>

                        <div className="shrink-0">
                          <div className="relative w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-300/35 bg-[#090D2E] shadow-[0_0_36px_rgba(124,58,237,0.45)] flex items-center justify-center">
                            <img
                              src={subAgentHeroImg}
                              alt="Sub-Agent Network Command crest"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#090D2E]/40 via-transparent to-amber-400/10"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setSubModalOpen(true)}
                          className="min-h-[44px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_8px_24px_rgba(250,204,21,0.34)] transition-all"
                        >
                          <Plus className="w-4 h-4 shrink-0" />
                          <span>Add Sub-Agent</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSubStatusFilter("online")}
                          className="min-h-[44px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-[#1A256E] to-[#263696] hover:from-[#21308A] hover:to-[#3045B8] border border-indigo-400/45 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-all"
                        >
                          <Power className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Online Desk ({subAgentStats.online})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void loadAgentPortal(false)}
                          disabled={refreshing}
                          className="min-h-[44px] px-4 rounded-full bg-[#0D1E63] hover:bg-[#162C85] border border-blue-400/45 text-xs sm:text-sm font-bold text-sky-100 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-4 h-4 text-sky-300 ${refreshing ? "animate-spin" : ""}`}
                          />
                          <span>Sync Network</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* 4-Card Cosmic KPI Grid */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                    <button
                      type="button"
                      onClick={() => setSubStatusFilter("all")}
                      className="rounded-2xl bg-gradient-to-br from-[#231068] via-[#15124F] to-[#0D103D] border border-violet-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(76,29,149,0.28)] hover:border-violet-300/75 transition-all cursor-pointer"
                    >
                      <p className="text-[11px] sm:text-xs font-bold text-indigo-100">
                        Total Sub-Agents
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-white tabular-nums leading-none">
                        {subAgentStats.total}
                      </p>
                      <p className="mt-1.5 text-[10.5px] sm:text-xs text-indigo-200/75">
                        Under @{agent.username}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubStatusFilter("online")}
                      className="rounded-2xl bg-gradient-to-br from-[#054450] via-[#042B3A] to-[#06182D] border border-emerald-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(16,185,129,0.22)] hover:border-emerald-300/75 transition-all cursor-pointer"
                    >
                      <p className="text-[11px] sm:text-xs font-bold text-emerald-200">
                        Online Right Now
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-emerald-300 tabular-nums leading-none">
                        {subAgentStats.online}
                      </p>
                      <p className="mt-1.5 text-[10.5px] sm:text-xs text-emerald-100/75">
                        Accepting local orders
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubStatusFilter("suspended")}
                      className="rounded-2xl bg-gradient-to-br from-[#0B2373] via-[#091952] to-[#07113A] border border-sky-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(14,116,144,0.24)] hover:border-cyan-300/75 transition-all cursor-pointer"
                    >
                      <p className="text-[11px] sm:text-xs font-bold text-sky-200">
                        Active Accounts
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-cyan-200 tabular-nums leading-none">
                        {subAgentStats.active}
                      </p>
                      <p className="mt-1.5 text-[10.5px] sm:text-xs text-sky-100/75">
                        {subAgentStats.total - subAgentStats.active} suspended
                      </p>
                    </button>

                    <div className="rounded-2xl bg-gradient-to-br from-[#400B68] via-[#270A4D] to-[#130936] border border-fuchsia-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(162,28,175,0.24)]">
                      <p className="text-[11px] sm:text-xs font-bold text-amber-200">
                        Network Orders
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-[#FACC15] tabular-nums leading-none">
                        {subAgentStats.orders}
                      </p>
                      <p className="mt-1.5 text-[10.5px] sm:text-xs text-fuchsia-100/75">
                        Combined desk volume
                      </p>
                    </div>
                  </section>

                  {/* Sub-Agents Directory Container */}
                  <section className="rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-[#060926] overflow-hidden shadow-[0_18px_44px_rgba(4,7,32,0.45)]">
                    <div className="p-3.5 sm:p-5 border-b border-indigo-400/20 bg-gradient-to-r from-[#0C1240] via-[#131756] to-[#1A1250] text-white space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                            <Users className="w-4 h-4 text-[#FACC15] shrink-0" />
                            <span>Sub-Agent Roster ({filteredSubAgents.length})</span>
                          </h3>
                          <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                            Toggle real-time online status, copy portal login credentials, or
                            activate/suspend sub-agent accounts.
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
                          <div className="relative w-full sm:w-72">
                            <Search className="w-3.5 h-3.5 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={subQuery}
                              onChange={(e) => setSubQuery(e.target.value)}
                              placeholder="Search name, @username, area, email..."
                              className="w-full min-h-[40px] rounded-xl border border-indigo-400/35 bg-[#050922] pl-8 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setSubModalOpen(true)}
                            className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-[0_4px_14px_rgba(250,204,21,0.3)]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Sub-Agent
                          </button>
                        </div>
                      </div>

                      {/* Status Filter Bar */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {(
                          [
                            { id: "all", label: `All (${subAgentStats.total})` },
                            { id: "online", label: `Online (${subAgentStats.online})` },
                            {
                              id: "offline",
                              label: `Offline (${Math.max(
                                0,
                                subAgentStats.active - subAgentStats.online
                              )})`,
                            },
                            {
                              id: "suspended",
                              label: `Suspended (${Math.max(
                                0,
                                subAgentStats.total - subAgentStats.active
                              )})`,
                            },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setSubStatusFilter(f.id)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              subStatusFilter === f.id
                                ? "bg-[#FACC15] text-slate-950"
                                : "bg-white/10 border border-indigo-300/25 text-indigo-100 hover:bg-white/15"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredSubAgents.length === 0 ? (
                      <div className="p-10 text-center space-y-3 bg-[#060926]">
                        <Users className="w-9 h-9 text-indigo-400/60 mx-auto" />
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-white">
                            {data.subAgents.length === 0
                              ? "No Sub-Agents under your desk yet"
                              : "No Sub-Agents match your filter"}
                          </p>
                          <p className="text-xs text-indigo-200/75 max-w-md mx-auto">
                            Create local Sub-Agents with their own Agent Portal login credentials to
                            scale your district coverage.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSubModalOpen(true)}
                          className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Create First Sub-Agent
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 bg-[#060926]">
                        {filteredSubAgents.map((sub) => {
                          const isSuspended = sub.status === "suspended";
                          const isBusy = subBusyId === sub.id;
                          return (
                            <div
                              key={sub.id}
                              className="rounded-2xl border border-indigo-400/30 bg-gradient-to-b from-[#0E1547] to-[#080C2D] p-3.5 sm:p-5 space-y-3.5 hover:border-cyan-400/55 transition-all shadow-[0_10px_28px_rgba(3,5,24,0.45)]"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <UserAvatar
                                    src={sub.avatarUrl}
                                    name={sub.fullName}
                                    size="sm"
                                    className="w-11 h-11 border border-indigo-400/40 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm font-extrabold text-white truncate">
                                      {sub.fullName}
                                    </p>
                                    <p className="text-xs font-mono text-cyan-300/90 truncate">
                                      @{sub.username} · {sub.district}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 whitespace-nowrap ${
                                    isSuspended
                                      ? "text-rose-300"
                                      : sub.isOnline
                                      ? "text-emerald-300"
                                      : "text-indigo-300"
                                  }`}
                                >
                                  {isSuspended ? (
                                    <Ban className="w-3.5 h-3.5" />
                                  ) : sub.isOnline ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5" />
                                  )}
                                  {isSuspended ? "Suspended" : sub.isOnline ? "Online" : "Offline"}
                                </span>
                              </div>

                              <div className="grid grid-cols-3 divide-x divide-indigo-400/20 rounded-xl border border-indigo-400/25 bg-[#050922] text-center">
                                <div className="p-2.5">
                                  <p className="text-[11px] font-semibold text-indigo-200/75">
                                    Orders
                                  </p>
                                  <p className="mt-0.5 font-mono text-sm font-black text-white tabular-nums">
                                    {sub.totalOrders}
                                  </p>
                                </div>
                                <div className="p-2.5">
                                  <p className="text-[11px] font-semibold text-indigo-200/75">
                                    Rate
                                  </p>
                                  <p className="mt-0.5 font-mono text-sm font-black text-[#FACC15] tabular-nums">
                                    {sub.commissionRate ?? 2.5}%
                                  </p>
                                </div>
                                <div className="p-2.5">
                                  <p className="text-[11px] font-semibold text-indigo-200/75">
                                    Earned
                                  </p>
                                  <p className="mt-0.5 font-mono text-sm font-black text-emerald-300 tabular-nums">
                                    {formatTaka(sub.commissionEarned || 0, sym)}
                                  </p>
                                </div>
                              </div>

                              <div className="space-y-1.5 text-xs text-indigo-100/85">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-mono">
                                    <Phone className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                    {sub.phone}
                                  </span>
                                  <span className="text-indigo-200/80 truncate">
                                    {sub.channels.join(", ")}
                                  </span>
                                </div>
                                {sub.loginEmail && (
                                  <button
                                    type="button"
                                    onClick={() => copyValue(sub.id, sub.loginEmail!)}
                                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-indigo-200 hover:text-[#FACC15] cursor-pointer max-w-full"
                                  >
                                    <Mail className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                                    <span className="truncate">{sub.loginEmail}</span>
                                    {copiedId === sub.id ? (
                                      <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-indigo-300 shrink-0" />
                                    )}
                                  </button>
                                )}
                              </div>

                              <div className="pt-3 border-t border-indigo-400/20 flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy || isSuspended}
                                  onClick={() =>
                                    void handleUpdateSubAgent(sub.id, { isOnline: !sub.isOnline })
                                  }
                                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 transition-colors"
                                >
                                  <Power className="w-3.5 h-3.5 text-cyan-300" />
                                  {sub.isOnline ? "Set Offline" : "Set Online"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleUpdateSubAgent(sub.id, {
                                      status: isSuspended ? "active" : "suspended",
                                    })
                                  }
                                  className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 transition-colors ${
                                    isSuspended
                                      ? "border-emerald-400/45 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200"
                                      : "border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-rose-200"
                                  }`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  {isSuspended ? "Activate" : "Suspend"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* ==================== SHOP PANEL (ADD, MANAGE PRODUCTS & CUSTOMER ORDERS) ==================== */}
              {(tab === "add-product" || tab === "manage-products" || tab === "shop-orders") && (
                <AgentShopPanelWorkspace
                  currencySymbol={sym}
                  isMasterAgent={isMasterAgent}
                  currentUser={currentUser}
                  initialView={
                    tab === "add-product"
                      ? "add"
                      : tab === "shop-orders"
                      ? "orders"
                      : "manage"
                  }
                  onOpenShop={onOpenShop}
                  onOpenShopProduct={onOpenShopProduct}
                  onPendingCountChange={setShopPendingBadge}
                  onOrdersPendingCountChange={setShopOrdersPendingBadge}
                />
              )}

              {tab === "shop-coupons" && (
                <ShopCouponsWorkspace mode="agent" currencySymbol={sym} />
              )}

              {tab === "sms-forwarder" && (
                <AgentSmsForwarderTab
                  currencySymbol={sym}
                  agentUsername={agent?.username || currentUser.username}
                  onOrdersChanged={() => void loadAgentPortal(true)}
                />
              )}

              {/* ==================== DESK SETTINGS TAB ==================== */}
              {tab === "settings" && (
                <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#050821] via-[#070B2A] to-[#04071D] p-2.5 sm:p-5 lg:p-6 border border-indigo-500/25 shadow-[0_24px_64px_rgba(3,5,24,0.65)] space-y-4 sm:space-y-5">
                  {/* Cosmic Desk Settings Hero */}
                  <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0A0F3D] via-[#131352] to-[#1E1159] text-white border border-cyan-400/40 shadow-[0_0_36px_rgba(56,189,248,0.18)] p-3.5 sm:p-6 lg:p-7">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-violet-500/25 blur-3xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-cyan-400/15 blur-3xl"
                    />

                    <div className="relative z-10 space-y-3.5 sm:space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200">
                        <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-amber-300">
                          <Settings className="w-4 h-4 text-[#FACC15] shrink-0" />
                          Desk Settings &amp; Security · @{agent.username}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            agent.isOnline ? "text-emerald-300" : "text-amber-200"
                          }`}
                        >
                          {agent.isOnline ? "Desk Online for Players" : "Desk Currently Offline"}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-3 sm:gap-6">
                        <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2.5">
                          <h2 className="text-[22px] sm:text-3xl lg:text-[34px] font-black tracking-tight leading-[1.12] text-white">
                            Agent Desk{" "}
                            <span className="text-[#FACC15] drop-shadow-[0_2px_12px_rgba(250,204,21,0.3)] block sm:inline">
                              &amp; Payment Studio
                            </span>
                          </h2>
                          <p className="text-[11.5px] sm:text-sm text-indigo-100/85 max-w-2xl leading-relaxed">
                            Configure your agent profile photo, portal login security, district
                            service area, and live payment gateway numbers for bKash, Nagad, Rocket,
                            Upay, TapTap, and Bank transfers.
                          </p>
                        </div>

                        <div className="shrink-0">
                          <div className="relative w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-300/35 bg-[#090D2E] shadow-[0_0_36px_rgba(124,58,237,0.45)] flex items-center justify-center">
                            <img
                              src={deskSettingsHeroImg}
                              alt="Agent Desk Settings security shield"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#090D2E]/40 via-transparent to-amber-400/10"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleOnline()}
                          disabled={togglingOnline}
                          className={`min-h-[44px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-all disabled:opacity-50 ${
                            agent.isOnline
                              ? "bg-gradient-to-r from-[#059669] to-[#10B981] hover:brightness-110 text-white shadow-[0_8px_22px_rgba(16,185,129,0.3)]"
                              : "bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 shadow-[0_8px_24px_rgba(250,204,21,0.34)]"
                          }`}
                        >
                          <Power className="w-4 h-4 shrink-0" />
                          <span>{agent.isOnline ? "Desk Online (Tap to Pause)" : "Go Online Now"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void loadAgentPortal(false)}
                          disabled={refreshing}
                          className="min-h-[44px] px-4 rounded-full bg-[#0D1E63] hover:bg-[#162C85] border border-blue-400/45 text-xs sm:text-sm font-bold text-sky-100 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-4 h-4 text-sky-300 ${refreshing ? "animate-spin" : ""}`}
                          />
                          <span>Sync Profile</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                    <form
                      onSubmit={handleSaveProfile}
                      className="lg:col-span-7 rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-gradient-to-b from-[#0D1342] to-[#080C2D] p-3.5 sm:p-6 shadow-[0_18px_44px_rgba(4,7,32,0.55)] text-slate-100 space-y-5"
                    >
                      <div className="flex items-start gap-3 border-b border-indigo-400/20 pb-4">
                        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FACC15] to-[#F59E0B] text-slate-950 flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(250,204,21,0.3)]">
                          <ShieldCheck className="w-5 h-5" />
                        </span>
                        <div>
                          <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                            Agent Desk Profile &amp; Security
                          </h3>
                          <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                            Update your full name, avatar photo, login password, contact phone,
                            district, and accepted payment channels.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                            Full Name
                          </label>
                          <input
                            type="text"
                            required
                            value={profileFullName}
                            onChange={(e) => {
                              profileFormDirtyRef.current = true;
                              setProfileFullName(e.target.value);
                            }}
                            placeholder="e.g. Md Billal Hossain"
                            className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                            Profile Photo (Upload from Device)
                          </label>
                          <div className="flex items-center gap-3 rounded-xl border border-indigo-400/30 bg-[#050922] p-2">
                            <UserAvatar
                              src={previewObjectUrl || profileAvatarUrl || agent.avatarUrl}
                              name={profileFullName || agent.fullName}
                              size="xl"
                              objectFit="contain"
                              className="w-14 h-14 rounded-xl border border-indigo-400/40 bg-[#080C2D] shrink-0"
                            />
                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (file.size > 12 * 1024 * 1024) {
                                  showToast("Image file size must be under 12 MB.", "error");
                                  return;
                                }
                                const nextObjectUrl = URL.createObjectURL(file);
                                if (previewObjectUrlRef.current) {
                                  URL.revokeObjectURL(previewObjectUrlRef.current);
                                }
                                previewObjectUrlRef.current = nextObjectUrl;
                                setPreviewObjectUrl(nextObjectUrl);
                                profileAvatarDirtyRef.current = true;
                                profileFormDirtyRef.current = true;
                                try {
                                  const compressed = await compressAgentAvatarPreservingAspect(file);
                                  setProfileAvatarUrl(compressed);
                                  try {
                                    window.localStorage.setItem(avatarCacheKey, compressed);
                                  } catch {
                                    // ignore storage quota
                                  }
                                  showToast("Photo ready. Tap Save Desk Settings to apply.", "success");
                                } catch (err: unknown) {
                                  showToast(
                                    err instanceof Error ? err.message : "Could not process image.",
                                    "error"
                                  );
                                }
                              }}
                              className="w-full text-xs text-indigo-200 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-extrabold file:bg-[#FACC15] file:text-slate-950 hover:file:brightness-105 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                            Desk Phone / WhatsApp
                          </label>
                          <input
                            type="text"
                            required
                            value={profilePhone}
                            onChange={(e) => {
                              profileFormDirtyRef.current = true;
                              setProfilePhone(e.target.value);
                            }}
                            className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm font-mono text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                            New Login Password (Optional)
                          </label>
                          <input
                            type="password"
                            value={profilePassword}
                            onChange={(e) => setProfilePassword(e.target.value)}
                            placeholder="Leave blank to keep current"
                            className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                          District / Service Area
                        </label>
                        <input
                          type="text"
                          required
                          value={profileDistrict}
                          onChange={(e) => {
                            profileFormDirtyRef.current = true;
                            setProfileDistrict(e.target.value);
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                        />
                      </div>

                      <div className="space-y-3 pt-3 border-t border-indigo-400/20">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#FACC15] flex items-center gap-1.5">
                            <Wallet className="w-4 h-4 shrink-0" />
                            <span>Agent Payment Gateways &amp; Instructions</span>
                          </h3>
                          <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                            Configure separate account numbers, account types, and deposit
                            instructions for bKash, Nagad, Rocket, Upay, TapTap, and Bank.
                          </p>
                        </div>

                        <div className="space-y-3">
                          {AGENT_GATEWAY_KEYS.map((key) => {
                            const gw = profileGateways[key] || {
                              enabled: false,
                              number: "",
                              accountType: key === "Bank" ? "Bank Account" : "Personal",
                              instructions: "",
                            };
                            return (
                              <div
                                key={key}
                                className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
                                  gw.enabled
                                    ? "border-emerald-400/45 bg-emerald-950/35"
                                    : "border-indigo-400/25 bg-[#050922]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-sm font-extrabold text-white">{key}</span>
                                    <span aria-hidden="true" className="text-indigo-400/50">
                                      ·
                                    </span>
                                    <span
                                      className={`text-[11px] font-bold ${
                                        gw.enabled ? "text-emerald-300" : "text-indigo-300/60"
                                      }`}
                                    >
                                      {gw.enabled ? "Active for Players" : "Disabled"}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      profileFormDirtyRef.current = true;
                                      setProfileGateways((prev) => ({
                                        ...prev,
                                        [key]: {
                                          ...prev[key],
                                          enabled: !prev[key]?.enabled,
                                        },
                                      }));
                                    }}
                                    className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap transition-colors ${
                                      gw.enabled
                                        ? "bg-emerald-500/25 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/35"
                                        : "bg-[#10184D] border-indigo-400/35 text-indigo-100 hover:bg-[#19256E]"
                                    }`}
                                  >
                                    {gw.enabled ? "Enabled" : "Enable"}
                                  </button>
                                </div>

                                {gw.enabled && (
                                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                    <div className="sm:col-span-7">
                                      <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                                        {key === "Bank"
                                          ? "Bank Account / Routing Info"
                                          : `${key} Number`}
                                      </label>
                                      <input
                                        type="text"
                                        value={gw.number}
                                        onChange={(e) => {
                                          profileFormDirtyRef.current = true;
                                          const val = e.target.value;
                                          setProfileGateways((prev) => ({
                                            ...prev,
                                            [key]: { ...prev[key], number: val },
                                          }));
                                        }}
                                        placeholder={
                                          key === "Bank"
                                            ? "e.g. City Bank · A/C 123456789"
                                            : `e.g. 017XXXXXXXX`
                                        }
                                        className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#080C2D] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                                      />
                                    </div>

                                    <div className="sm:col-span-5">
                                      <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                                        Account Type
                                      </label>
                                      <select
                                        value={
                                          gw.accountType ||
                                          (key === "Bank" ? "Bank Account" : "Personal")
                                        }
                                        onChange={(e) => {
                                          profileFormDirtyRef.current = true;
                                          const val = e.target.value;
                                          setProfileGateways((prev) => ({
                                            ...prev,
                                            [key]: { ...prev[key], accountType: val },
                                          }));
                                        }}
                                        className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#080C2D] px-2.5 text-xs font-semibold text-white focus:outline-none focus:border-[#FACC15]"
                                      >
                                        {key === "Bank" ? (
                                          <>
                                            <option value="Bank Account" className="bg-[#080C2D]">
                                              Bank Account
                                            </option>
                                            <option value="NPSB / BEFTN" className="bg-[#080C2D]">
                                              NPSB / BEFTN
                                            </option>
                                          </>
                                        ) : (
                                          <>
                                            <option value="Personal" className="bg-[#080C2D]">
                                              Personal (Send Money)
                                            </option>
                                            <option value="Agent" className="bg-[#080C2D]">
                                              Agent (Cash Out)
                                            </option>
                                            <option value="Merchant" className="bg-[#080C2D]">
                                              Merchant (Payment)
                                            </option>
                                          </>
                                        )}
                                      </select>
                                    </div>

                                    <div className="sm:col-span-12">
                                      <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                                        Instructions for Players (Optional)
                                      </label>
                                      <input
                                        type="text"
                                        value={gw.instructions || ""}
                                        onChange={(e) => {
                                          profileFormDirtyRef.current = true;
                                          const val = e.target.value;
                                          setProfileGateways((prev) => ({
                                            ...prev,
                                            [key]: { ...prev[key], instructions: val },
                                          }));
                                        }}
                                        placeholder={`e.g. Send Money to this ${key} number and paste TrxID below.`}
                                        className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#080C2D] px-3 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={profileSaving}
                        className="w-full min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_10px_28px_rgba(250,204,21,0.34)] disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{profileSaving ? "Saving Desk Settings..." : "Save Desk Settings"}</span>
                      </button>
                    </form>

                    {/* Right Sidebar: Desk Identity & Configured Channels Summary */}
                    <aside className="lg:col-span-5 space-y-4">
                      <div className="rounded-2xl sm:rounded-3xl border border-cyan-400/35 bg-gradient-to-b from-[#0D1342] to-[#080C2D] p-3.5 sm:p-6 space-y-4 shadow-[0_18px_44px_rgba(4,7,32,0.55)] text-slate-100">
                        <div className="flex items-center gap-3.5 pb-4 border-b border-indigo-400/20">
                          <UserAvatar
                            src={previewObjectUrl || profileAvatarUrl || agent.avatarUrl}
                            name={agent.fullName}
                            size="lg"
                            objectFit="contain"
                            className="w-14 h-14 rounded-2xl border border-amber-300/40 bg-[#050922] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-base font-extrabold text-white truncate">
                              {agent.fullName}
                            </p>
                            <p className="text-xs font-mono text-cyan-300 truncate">
                              @{agent.username}
                            </p>
                          </div>
                        </div>

                        <div className="divide-y divide-indigo-400/15 text-xs">
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <span className="text-indigo-200/75">Role Tier</span>
                            <span className="font-bold text-white">
                              {isMasterAgent ? "Master Agent" : "Sub-Agent"}
                            </span>
                          </div>
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <span className="text-indigo-200/75">Login Email</span>
                            <span className="font-mono text-white truncate">
                              {currentUser.email}
                            </span>
                          </div>
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <span className="text-indigo-200/75">Commission Rate</span>
                            <span className="font-mono font-black text-[#FACC15] tabular-nums">
                              {stats.commissionRate}%
                            </span>
                          </div>
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <span className="text-indigo-200/75">Location</span>
                            <span className="inline-flex items-center gap-1 text-white font-semibold">
                              <MapPin className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                              {agent.district}, {agent.division}
                            </span>
                          </div>
                          <div className="py-2.5 flex items-center justify-between gap-2">
                            <span className="text-indigo-200/75">Desk Joined</span>
                            <span className="font-mono text-indigo-100 tabular-nums">
                              <Clock className="w-3 h-3 inline mr-1 text-indigo-300" />
                              {formatDateTime(agent.createdAt || currentUser.createdAt)}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-indigo-400/25 bg-[#050922] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#FACC15]">
                              Active Payment Channels
                            </span>
                            <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                              {
                                AGENT_GATEWAY_KEYS.filter(
                                  (k) => profileGateways[k]?.enabled && profileGateways[k]?.number
                                ).length
                              }{" "}
                              / {AGENT_GATEWAY_KEYS.length} Ready
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            {AGENT_GATEWAY_KEYS.map((key) => {
                              const gw = profileGateways[key];
                              const ready = Boolean(gw?.enabled && gw?.number?.trim());
                              return (
                                <div
                                  key={key}
                                  className={`rounded-xl border px-2.5 py-2 ${
                                    ready
                                      ? "border-emerald-400/35 bg-emerald-950/35 text-emerald-100"
                                      : "border-indigo-400/20 bg-[#080C2D] text-indigo-300/65"
                                  }`}
                                >
                                  <p className="font-bold text-white">{key}</p>
                                  <p className="font-mono truncate tabular-nums mt-0.5">
                                    {ready ? gw?.number : gw?.enabled ? "Number needed" : "Off"}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </aside>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Add Sub-Agent Modal */}
      {subModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#030518]/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-[#080C2D] overflow-hidden shadow-[0_24px_64px_rgba(3,5,24,0.8)] text-slate-100">
            <div className="px-5 py-4 bg-gradient-to-r from-[#0C1240] via-[#131756] to-[#1A1250] border-b border-indigo-400/20 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">Add Sub-Agent</h3>
                <p className="text-xs text-indigo-100/75 mt-0.5">
                  Sub-Agents can sign in through the standard login screen into their own Agent Desk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl border border-indigo-400/35 bg-[#050922] text-indigo-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubAgent} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={subFullName}
                    onChange={(e) => setSubFullName(e.target.value)}
                    placeholder="e.g. Hasan Mahmud"
                    className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={subUsername}
                    onChange={(e) => setSubUsername(e.target.value)}
                    placeholder="sub_hasan"
                    className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm font-mono text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={subPhone}
                    onChange={(e) => setSubPhone(e.target.value)}
                    placeholder="01712345678"
                    className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm font-mono text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-indigo-100 mb-1.5">
                    Area / District
                  </label>
                  <input
                    type="text"
                    required
                    value={subDistrict}
                    onChange={(e) => setSubDistrict(e.target.value)}
                    placeholder="Mirpur, Dhaka"
                    className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-400/25 bg-[#050922] p-4 space-y-3">
                <p className="text-xs font-extrabold text-[#FACC15]">
                  Portal Login Credentials (Optional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                      Login Email
                    </label>
                    <input
                      type="email"
                      value={subLoginEmail}
                      onChange={(e) => setSubLoginEmail(e.target.value)}
                      placeholder="sub@domain.com"
                      className="w-full min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#080C2D] px-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                      Login Password
                    </label>
                    <input
                      type="password"
                      value={subLoginPassword}
                      onChange={(e) => setSubLoginPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#080C2D] px-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-200 mb-1">
                      Commission (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={20}
                      value={subCommission}
                      onChange={(e) => setSubCommission(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-indigo-400/25 bg-[#080C2D] px-2.5 text-xs font-mono tabular-nums text-[#FACC15] focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={subSaving}
                  className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-[0_6px_18px_rgba(250,204,21,0.3)]"
                >
                  {subSaving ? "Creating..." : "Create Sub-Agent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
