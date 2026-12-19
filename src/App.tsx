import { MotionConfig } from "motion/react";
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { EventPopupModal } from "./components/EventPopupModal";
import { LiveDrawOverlay } from "./components/LiveDrawOverlay";
import { LotteryOneMinuteAlertHost } from "./components/LotteryOneMinuteAlertHost";
import { PluginRuntimeHost } from "./components/PluginRuntimeHost";
import { RefundNoticeModal } from "./components/RefundNoticeModal";
import { ToastProvider, useToast } from "./components/ToastProvider";
import { TopNav, type NavTarget } from "./components/TopNav";
import { apiRequest, setStoredToken } from "./lib/api";
import {
  dispatchNativeBarNotification,
  hasDispatchedOneMinuteWarning,
  markOneMinuteWarningDispatched,
  registerLotteryServiceWorker,
  setNativeNotificationConfig,
} from "./lib/nativeNotifications";
import { emitRealtimeEvent } from "./lib/realtime";
import { syncClientSeoMetadata } from "./lib/seoClient";
import { AdminDashboard } from "./pages/AdminDashboard";
import { AuthModal } from "./pages/AuthModal";
import { HomePage } from "./pages/HomePage";
import { UserDashboard, type UserTab } from "./pages/UserDashboard";
import type {
  LiveDrawCompletedPayload,
  LiveDrawCountdownPayload,
  LotteryOneMinuteWarningPayload,
  LotteryRefundNoticePayload,
  PublicOverviewResponse,
  PublicUser,
  ShopItem,
  SocialTargetType,
  TicketRecord,
} from "./types/lottery";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyNamed<T extends ComponentType<any>>(loader: () => Promise<T>) {
  return lazy(async () => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const mod = await loader();
        return { default: mod };
      } catch (err: unknown) {
        lastErr = err;
        const msg = (err instanceof Error ? err.message : String(err)) || "";
        const isModuleFetchError =
          msg.includes("Failed to fetch dynamically imported module") ||
          msg.includes("error loading dynamically imported module") ||
          msg.includes("Importing a module script failed") ||
          msg.includes("Loading chunk");

        if (!isModuleFetchError || attempt === 2) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 350));
      }
    }

    const msg = (lastErr instanceof Error ? lastErr.message : String(lastErr)) || "";
    if (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("error loading dynamically imported module") ||
      msg.includes("Importing a module script failed")
    ) {
      if (typeof window !== "undefined") {
        const reloadKey = "lw_dyn_reload_" + window.location.pathname;
        const last = Number(sessionStorage.getItem(reloadKey) || "0");
        if (Date.now() - last > 8000) {
          sessionStorage.setItem(reloadKey, String(Date.now()));
          window.location.reload();
          return new Promise<never>(() => {});
        }
      }
    }

    throw lastErr;
  });
}

const CustomerSupportWidget = lazyNamed(
  () => import("./components/support/CustomerSupportWidget").then((m) => m.CustomerSupportWidget)
);
const AdminInboxChatPage = lazyNamed(
  () => import("./pages/admin/AdminInboxChatPage").then((m) => m.AdminInboxChatPage)
);
const AdminReferralUserDetailsPage = lazyNamed(
  () =>
    import("./pages/admin/AdminReferralUserDetailsPage").then(
      (m) => m.AdminReferralUserDetailsPage
    )
);
const AdminSmsStorePage = lazyNamed(
  () => import("./pages/admin/AdminSmsStorePage").then((m) => m.AdminSmsStorePage)
);
const AdminUserDetailsPage = lazyNamed(
  () => import("./pages/admin/AdminUserDetailsPage").then((m) => m.AdminUserDetailsPage)
);
const AdminMicroTaskProofDetailsPage = lazyNamed(
  () =>
    import("./pages/admin/AdminMicroTaskProofDetailsPage").then(
      (m) => m.AdminMicroTaskProofDetailsPage
    )
);
const AgentDashboard = lazyNamed(
  () => import("./pages/AgentDashboard").then((m) => m.AgentDashboard)
);
const CampaignDetailsPage = lazyNamed(
  () => import("./pages/CampaignDetailsPage").then((m) => m.CampaignDetailsPage)
);
const ChatPage = lazyNamed(() => import("./pages/ChatPage").then((m) => m.ChatPage));
const CommunityChatPage = lazyNamed(
  () => import("./pages/chat/CommunityChatPage").then((m) => m.CommunityChatPage)
);
const DirectMessagePage = lazyNamed(
  () => import("./pages/chat/DirectMessagePage").then((m) => m.DirectMessagePage)
);
const InstallerPage = lazyNamed(
  () => import("./pages/InstallerPage").then((m) => m.InstallerPage)
);
const LotteryDetailsPage = lazyNamed(
  () => import("./pages/lottery/LotteryDetailsPage").then((m) => m.LotteryDetailsPage)
);
const OtpSecurityPage = lazyNamed(
  () => import("./pages/profile/OtpSecurityPage").then((m) => m.OtpSecurityPage)
);
const ReferralPage = lazyNamed(
  () => import("./pages/profile/ReferralPage").then((m) => m.ReferralPage)
);
const ReferralInvitePage = lazyNamed(
  () => import("./pages/ReferralInvitePage").then((m) => m.ReferralInvitePage)
);
const VideoPromotionPage = lazyNamed(
  () => import("./pages/profile/VideoPromotionPage").then((m) => m.VideoPromotionPage)
);
const DailyTaskPage = lazyNamed(
  () => import("./pages/rewards/DailyTaskPage").then((m) => m.DailyTaskPage)
);
const LuckyWheelPage = lazyNamed(
  () => import("./pages/rewards/LuckyWheelPage").then((m) => m.LuckyWheelPage)
);
const ShopPage = lazyNamed(() => import("./pages/shop/ShopPage").then((m) => m.ShopPage));
const BlogPage = lazyNamed(() => import("./pages/BlogPage").then((m) => m.BlogPage));
const WinnersHallPage = lazyNamed(
  () => import("./pages/WinnersHallPage").then((m) => m.WinnersHallPage)
);
const AgentNetworkPage = lazyNamed(
  () => import("./pages/AgentNetworkPage").then((m) => m.AgentNetworkPage)
);
const AndroidAppPage = lazyNamed(
  () => import("./pages/AndroidAppPage").then((m) => m.AndroidAppPage)
);
const RepresentativePortalPage = lazyNamed(
  () => import("./pages/support/RepresentativePortalPage").then((m) => m.RepresentativePortalPage)
);
const DepositPage = lazyNamed(
  () => import("./pages/wallet/DepositPage").then((m) => m.DepositPage)
);
const WalletPage = lazyNamed(
  () => import("./pages/wallet/WalletPage").then((m) => m.WalletPage)
);
const WithdrawPage = lazyNamed(
  () => import("./pages/wallet/WithdrawPage").then((m) => m.WithdrawPage)
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center bg-[#060D1E] text-slate-300 text-sm px-6 py-16">
      Loading page...
    </div>
  );
}

type ActiveScreen =
  | "home"
  | "lottery-details"
  | "campaign"
  | "shop"
  | "shop-product"
  | "shop-cart"
  | "shop-checkout"
  | "lucky-wheel"
  | "daily-task"
  | "wallet"
  | "wallet-deposit"
  | "wallet-withdraw"
  | "dashboard"
  | "referrals"
  | "profile-otp"
  | "profile-video-promo"
  | "chat"
  | "chat-community"
  | "chat-direct"
  | "admin"
  | "admin-inbox-chat"
  | "admin-referral-user"
  | "admin-user-details"
  | "admin-micro-task-proof"
  | "admin-sms-store"
  | "agent"
  | "support-rep"
  | "install"
  | "blog"
  | "winners"
  | "agent-network"
  | "app"
  | "referral-invite";

interface DirectTargetRef {
  targetType: SocialTargetType;
  targetId: string;
}

interface AdminInboxTargetRef {
  userId: string;
  conversationKey?: string | null;
}

interface RouteState {
  screen: ActiveScreen;
  nav: NavTarget;
  campaignSlug: string | null;
  inviteCode?: string | null;
  shopProductId?: string | null;
  directTarget?: DirectTargetRef | null;
  adminInboxTarget?: AdminInboxTargetRef | null;
  adminReferralUserId?: string | null;
  adminUserDetailsId?: string | null;
  adminMicroTaskProofId?: string | null;
  inAppParent?: boolean;
}

function getDefaultNavForScreen(screen: ActiveScreen): NavTarget {
  if (screen === "campaign") return "profile";
  if (
    screen === "shop" ||
    screen === "shop-product" ||
    screen === "shop-cart" ||
    screen === "shop-checkout"
  ) {
    return "shop";
  }
  if (screen === "chat" || screen === "chat-community" || screen === "chat-direct") return "chat";
  if (screen === "wallet" || screen === "wallet-deposit" || screen === "wallet-withdraw") {
    return "wallet";
  }
  if (
    screen === "dashboard" ||
    screen === "referrals" ||
    screen === "profile-otp" ||
    screen === "profile-video-promo"
  ) {
    return "profile";
  }
  if (
    screen === "admin" ||
    screen === "admin-inbox-chat" ||
    screen === "admin-referral-user" ||
    screen === "admin-user-details" ||
    screen === "admin-micro-task-proof" ||
    screen === "admin-sms-store"
  ) {
    return "admin";
  }
  if (screen === "agent") return "agent";
  return "home";
}

function parseRoutePath(rawPath: string): {
  screen: ActiveScreen;
  campaignSlug: string | null;
  inviteCode?: string | null;
  shopProductId?: string | null;
  directTarget?: DirectTargetRef | null;
  adminInboxTarget?: AdminInboxTargetRef | null;
  adminReferralUserId?: string | null;
  adminUserDetailsId?: string | null;
  adminMicroTaskProofId?: string | null;
} {
  const normalized = rawPath.replace(/^#/, "").trim() || "/";

  if (/^\/(?:shop-panel|shop)\/cart(?:\/|\?|$)/i.test(normalized)) {
    return {
      screen: "shop-cart",
      campaignSlug: null,
      shopProductId: null,
    };
  }
  if (/^\/(?:shop-panel|shop)\/checkout(?:\/|\?|$)/i.test(normalized)) {
    return {
      screen: "shop-checkout",
      campaignSlug: null,
      shopProductId: null,
    };
  }
  const matchShopProduct = normalized.match(/^\/(?:shop-panel|shop)\/(?:product|item)\/([^/?#]+)/i);
  if (matchShopProduct) {
    return {
      screen: "shop-product",
      campaignSlug: null,
      shopProductId: decodeURIComponent(matchShopProduct[1]),
    };
  }
  const matchShopSlug = normalized.match(/^\/(?:shop-panel|shop)\/([^/?#]+)/i);
  if (matchShopSlug) {
    return {
      screen: "shop-product",
      campaignSlug: null,
      shopProductId: decodeURIComponent(matchShopSlug[1]),
    };
  }
  if (/^\/(?:shop-panel|shop)(?:\/|\?|$)/i.test(normalized)) {
    const queryIdx = normalized.indexOf("?");
    const searchStr = queryIdx >= 0 ? normalized.slice(queryIdx + 1) : window.location.search || "";
    const prodParam = new URLSearchParams(searchStr).get("product");
    if (prodParam && prodParam.trim()) {
      return {
        screen: "shop-product",
        campaignSlug: null,
        shopProductId: prodParam.trim(),
      };
    }
    return { screen: "shop", campaignSlug: null, shopProductId: null };
  }
  if (/^\/lucky-wheel(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "lucky-wheel", campaignSlug: null };
  }
  if (/^\/daily-task(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "daily-task", campaignSlug: null };
  }
  if (/^\/wallet\/deposit(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "wallet-deposit", campaignSlug: null };
  }
  if (/^\/wallet\/withdraw(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "wallet-withdraw", campaignSlug: null };
  }
  if (/^\/wallet(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "wallet", campaignSlug: null };
  }
  const matchDirect = normalized.match(/^\/chat\/direct\/(user|agent)\/([^/?#]+)/i);
  if (matchDirect) {
    return {
      screen: "chat-direct",
      campaignSlug: null,
      directTarget: {
        targetType: matchDirect[1].toLowerCase() as SocialTargetType,
        targetId: decodeURIComponent(matchDirect[2]),
      },
    };
  }
  if (/^\/chat\/community(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "chat-community", campaignSlug: null };
  }
  if (/^\/chat(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "chat", campaignSlug: null };
  }
  if (/^\/(?:referrals|profile\/referrals)(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "referrals", campaignSlug: null };
  }
  if (/^\/my-lottery(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "dashboard", campaignSlug: null };
  }
  if (/^\/profile\/otp(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "profile-otp", campaignSlug: null };
  }
  if (/^\/profile\/video-promotion(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "profile-video-promo", campaignSlug: null };
  }
  if (/^\/profile(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "dashboard", campaignSlug: null };
  }
  const matchAdminInboxChat = normalized.match(/^\/admin\/inbox\/user\/([^/?#]+)/i);
  if (matchAdminInboxChat) {
    const queryIdx = normalized.indexOf("?");
    const searchStr = queryIdx >= 0 ? normalized.slice(queryIdx + 1) : window.location.search || "";
    const threadParam = new URLSearchParams(searchStr).get("thread");
    return {
      screen: "admin-inbox-chat",
      campaignSlug: null,
      adminInboxTarget: {
        userId: decodeURIComponent(matchAdminInboxChat[1]),
        conversationKey: threadParam || null,
      },
    };
  }
  const matchAdminReferralUser = normalized.match(/^\/admin\/referrals\/user\/([^/?#]+)/i);
  if (matchAdminReferralUser) {
    return {
      screen: "admin-referral-user",
      campaignSlug: null,
      adminReferralUserId: decodeURIComponent(matchAdminReferralUser[1]),
    };
  }
  const matchAdminUserDetails = normalized.match(/^\/admin\/users\/([^/?#]+)/i);
  if (matchAdminUserDetails) {
    return {
      screen: "admin-user-details",
      campaignSlug: null,
      adminUserDetailsId: decodeURIComponent(matchAdminUserDetails[1]),
    };
  }
  const matchAdminMicroTaskProof = normalized.match(
    /^\/admin\/micro-tasks\/submissions\/([^/?#]+)/i
  );
  if (matchAdminMicroTaskProof) {
    return {
      screen: "admin-micro-task-proof",
      campaignSlug: null,
      adminMicroTaskProofId: decodeURIComponent(matchAdminMicroTaskProof[1]),
    };
  }
  if (/^\/admin\/sms-store(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "admin-sms-store", campaignSlug: null };
  }
  if (/^\/admin(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "admin", campaignSlug: null };
  }
  if (/^\/agent(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "agent", campaignSlug: null };
  }
  if (/^\/support\/(?:rep|representative)(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "support-rep", campaignSlug: null };
  }
  if (/^\/install(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "install", campaignSlug: null };
  }
  if (/^\/(?:app|apk|download(?:-app)?)(?:\/|\?|$)/i.test(normalized)) {
    return { screen: "app", campaignSlug: null };
  }
  const matchInvite = normalized.match(/^\/(?:invite|ref|join)\/([^/?#]+)/i);
  if (matchInvite) {
    return {
      screen: "referral-invite",
      campaignSlug: null,
      inviteCode: decodeURIComponent(matchInvite[1])
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "")
        .slice(0, 24),
    };
  }
  const matchLottery = normalized.match(/^\/lottery\/([^/?#]+)/i);
  if (matchLottery) {
    return { screen: "lottery-details", campaignSlug: decodeURIComponent(matchLottery[1]) };
  }
  const matchCampaign = normalized.match(/^\/campaign\/([^/?#]+)/i);
  if (matchCampaign) {
    return { screen: "campaign", campaignSlug: decodeURIComponent(matchCampaign[1]) };
  }
  return { screen: "home", campaignSlug: null };
}

function extractRefQueryParam(): string {
  try {
    if ((window.location.pathname || "").startsWith("/wallet/deposit")) {
      return "";
    }
    const searchParams = new URLSearchParams(window.location.search || "");
    let refParam = searchParams.get("ref") || "";
    if (!refParam && window.location.hash.includes("?")) {
      const hashQuery = window.location.hash.slice(window.location.hash.indexOf("?") + 1);
      refParam = new URLSearchParams(hashQuery).get("ref") || "";
    }
    return refParam.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
  } catch {
    return "";
  }
}

function parseCurrentRoute(historyState?: unknown): RouteState {
  const hash = window.location.hash || "";
  if (hash.startsWith("#/")) {
    const parsed = parseRoutePath(hash);
    return {
      screen: parsed.screen,
      nav: getDefaultNavForScreen(parsed.screen),
      campaignSlug: parsed.campaignSlug,
      inviteCode: parsed.inviteCode || null,
      shopProductId: parsed.shopProductId || null,
      directTarget: parsed.directTarget || null,
      adminInboxTarget: parsed.adminInboxTarget || null,
      adminReferralUserId: parsed.adminReferralUserId || null,
      adminUserDetailsId: parsed.adminUserDetailsId || null,
      adminMicroTaskProofId: parsed.adminMicroTaskProofId || null,
    };
  }

  const pathname = window.location.pathname || "/";
  if (pathname && pathname !== "/") {
    const parsed = parseRoutePath(pathname);
    return {
      screen: parsed.screen,
      nav: getDefaultNavForScreen(parsed.screen),
      campaignSlug: parsed.campaignSlug,
      inviteCode: parsed.inviteCode || null,
      shopProductId: parsed.shopProductId || null,
      directTarget: parsed.directTarget || null,
      adminInboxTarget: parsed.adminInboxTarget || null,
      adminReferralUserId: parsed.adminReferralUserId || null,
      adminUserDetailsId: parsed.adminUserDetailsId || null,
      adminMicroTaskProofId: parsed.adminMicroTaskProofId || null,
    };
  }

  const queryRef = extractRefQueryParam();
  if (queryRef) {
    return {
      screen: "referral-invite",
      nav: "home",
      campaignSlug: null,
      inviteCode: queryRef,
      shopProductId: null,
      directTarget: null,
      adminInboxTarget: null,
      adminReferralUserId: null,
      adminUserDetailsId: null,
      adminMicroTaskProofId: null,
    };
  }

  if (
    historyState &&
    typeof historyState === "object" &&
    "screen" in historyState &&
    typeof (historyState as { screen?: unknown }).screen === "string"
  ) {
    const st = historyState as RouteState;
    return {
      screen: st.screen,
      nav: st.nav || getDefaultNavForScreen(st.screen),
      campaignSlug: st.campaignSlug || null,
      inviteCode: st.inviteCode || null,
      shopProductId: st.shopProductId || null,
      directTarget: st.directTarget || null,
      adminInboxTarget: st.adminInboxTarget || null,
      adminReferralUserId: st.adminReferralUserId || null,
      adminUserDetailsId: st.adminUserDetailsId || null,
      adminMicroTaskProofId: st.adminMicroTaskProofId || null,
      inAppParent: st.inAppParent,
    };
  }

  return {
    screen: "home",
    nav: "home",
    campaignSlug: null,
    inviteCode: null,
    shopProductId: null,
    directTarget: null,
    adminInboxTarget: null,
    adminReferralUserId: null,
    adminUserDetailsId: null,
    adminMicroTaskProofId: null,
  };
}

function buildAppUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanPath}${window.location.search || ""}`;
}

function AppShell() {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [splashSlowHint, setSplashSlowHint] = useState(false);
  const overviewRetryTimerRef = useRef<number | null>(null);
  const overviewAttemptRef = useRef(0);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>("home");
  const [activeNav, setActiveNav] = useState<NavTarget>("home");
  const [selectedCampaignSlug, setSelectedCampaignSlug] = useState<string | null>(null);
  const [selectedShopProductId, setSelectedShopProductId] = useState<string | null>(null);
  const [selectedBlogPostId, setSelectedBlogPostId] = useState<string | null>(null);
  const [activeShopProductMeta, setActiveShopProductMeta] = useState<ShopItem | null>(null);
  const [shopOriginScreen, setShopOriginScreen] = useState<"home" | "dashboard">("home");
  const [pendingShopCheckoutAuth, setPendingShopCheckoutAuth] = useState(false);
  const [shopCheckoutResumeTick, setShopCheckoutResumeTick] = useState(0);
  const [adminInitialTab, setAdminInitialTab] = useState<
    | "overview"
    | "inbox"
    | "referrals"
    | "users"
    | "micro-tasks"
    | "sms-forwarder"
    | "shop-orders"
    | "shop-add-product"
    | "shop-coupons"
  >("overview");
  const [adminMicroTasksInitialSection, setAdminMicroTasksInitialSection] = useState<
    "tasks" | "proofs"
  >("tasks");
  const [adminInboxTarget, setAdminInboxTarget] = useState<AdminInboxTargetRef | null>(null);
  const [adminReferralUserId, setAdminReferralUserId] = useState<string | null>(null);
  const [adminUserDetailsId, setAdminUserDetailsId] = useState<string | null>(null);
  const [adminMicroTaskProofId, setAdminMicroTaskProofId] = useState<string | null>(null);
  const [dashboardTab, setDashboardTab] = useState<UserTab>("overview");
  const [newlyGeneratedTickets, setNewlyGeneratedTickets] = useState<TicketRecord[]>([]);
  const [pendingNavTarget, setPendingNavTarget] = useState<NavTarget | null>(null);
  const [pendingDirectPartner, setPendingDirectPartner] = useState<{
    targetType: SocialTargetType;
    targetId: string;
  } | null>(null);
  const [activeInviteCode, setActiveInviteCode] = useState<string | null>(null);
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: "login" | "register";
    registerMethod?: "one_click" | "manual";
    lockedReferralCode?: string | null;
  }>({
    open: false,
    mode: "login",
  });
  const [liveDrawCountdown, setLiveDrawCountdown] = useState<LiveDrawCountdownPayload | null>(null);
  const [liveDrawCompleted, setLiveDrawCompleted] = useState<LiveDrawCompletedPayload | null>(null);
  const [oneMinuteWarning, setOneMinuteWarning] = useState<LotteryOneMinuteWarningPayload | null>(null);
  const [refundNoticeQueue, setRefundNoticeQueue] = useState<LotteryRefundNoticePayload[]>([]);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);
  const [popupEventOpen, setPopupEventOpen] = useState(false);
  const [popupDismissedVersion, setPopupDismissedVersion] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const referralPromptHandledRef = useRef(false);
  const handledCompletedDrawsRef = useRef<Set<string>>(new Set());
  const handledRefundEventsRef = useRef<Set<string>>(new Set());
  const handledOneMinuteWarningsRef = useRef<Set<string>>(new Set());
  const countdownFallbackTimerRef = useRef<number | null>(null);
  const userRef = useRef<PublicUser | null>(null);
  userRef.current = user;
  const activeScreenRef = useRef<ActiveScreen>(activeScreen);
  activeScreenRef.current = activeScreen;

  // Register Service Worker early for native-app-like mobile notification bar delivery
  useEffect(() => {
    void registerLotteryServiceWorker();
  }, []);

  const triggerOneMinuteLotteryAlert = useCallback(
    (payload: LotteryOneMinuteWarningPayload, force = false) => {
      const dedupeKey = payload.warningId || `${payload.lotteryId}_${payload.endAt}`;
      if (
        !force &&
        (handledOneMinuteWarningsRef.current.has(dedupeKey) ||
          hasDispatchedOneMinuteWarning(dedupeKey))
      ) {
        return;
      }
      handledOneMinuteWarningsRef.current.add(dedupeKey);
      markOneMinuteWarningDispatched(dedupeKey);

      setOneMinuteWarning(payload);
      setDashboardRefreshKey((k) => k + 1);

      const targetSlug = payload.lotterySlug || payload.lotteryId;
      void dispatchNativeBarNotification({
        title: payload.title || `1 Minute Left — ${payload.lotteryName}`,
        body: payload.message,
        tag: dedupeKey,
        url: `/lottery/${encodeURIComponent(targetSlug)}`,
        lotterySlug: targetSlug,
        requireInteraction: true,
        vibrate: [240, 100, 240, 100, 320],
      });
    },
    []
  );

  // Capture ?ref=CODE or /invite/:code from referral links and persist locked referral code
  useEffect(() => {
    if (!sessionChecked || referralPromptHandledRef.current) return;
    try {
      // Skip payment return redirects (/wallet/deposit?ref=...) which carry an invoice reference
      if ((window.location.pathname || "").startsWith("/wallet/deposit")) {
        referralPromptHandledRef.current = true;
        return;
      }
      const parsed = parseCurrentRoute(window.history.state);
      const cleanRef = parsed.inviteCode || extractRefQueryParam();
      referralPromptHandledRef.current = true;
      if (cleanRef) {
        localStorage.setItem("lw_pending_ref_code", cleanRef);
        localStorage.setItem("lw_pending_ref_locked", "1");
        setActiveInviteCode(cleanRef);
        if (activeScreenRef.current !== "referral-invite") {
          setActiveScreen("referral-invite");
          setActiveNav("home");
          window.history.replaceState(
            {
              screen: "referral-invite",
              nav: "home",
              campaignSlug: null,
              inviteCode: cleanRef,
            },
            "",
            `/invite/${encodeURIComponent(cleanRef)}`
          );
        }
      }
    } catch {
      // Ignore storage or URL parse issues
    }
  }, [sessionChecked]);

  const pushRoute = useCallback(
    (
      screen: ActiveScreen,
      nav: NavTarget,
      path: string,
      options?: {
        replace?: boolean;
        inAppParent?: boolean;
        campaignSlug?: string | null;
        inviteCode?: string | null;
        shopProductId?: string | null;
        directTarget?: DirectTargetRef | null;
        adminInboxTarget?: AdminInboxTargetRef | null;
        adminReferralUserId?: string | null;
        adminUserDetailsId?: string | null;
        adminMicroTaskProofId?: string | null;
      }
    ) => {
      const nextUrl = buildAppUrl(path);
      const nextState: RouteState = {
        screen,
        nav,
        campaignSlug: options?.campaignSlug ?? null,
        inviteCode: options?.inviteCode ?? null,
        shopProductId: options?.shopProductId ?? null,
        directTarget: options?.directTarget ?? null,
        adminInboxTarget: options?.adminInboxTarget ?? null,
        adminReferralUserId: options?.adminReferralUserId ?? null,
        adminUserDetailsId: options?.adminUserDetailsId ?? null,
        adminMicroTaskProofId: options?.adminMicroTaskProofId ?? null,
        inAppParent: options?.inAppParent,
      };
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (options?.replace || (currentFull === nextUrl && !window.location.hash)) {
        window.history.replaceState(nextState, "", nextUrl);
      } else {
        window.history.pushState(nextState, "", nextUrl);
      }
      setActiveScreen(screen);
      setActiveNav(nav);
    },
    []
  );

  // Hydrate initial route on launch so direct product links (/shop/product/:id), invite links (/invite/:code), & public deep links work immediately
  useEffect(() => {
    const initial = parseCurrentRoute(window.history.state);
    const preserveDirectDeepLink =
      initial.screen === "shop" ||
      initial.screen === "shop-product" ||
      initial.screen === "shop-cart" ||
      initial.screen === "shop-checkout" ||
      initial.screen === "campaign" ||
      initial.screen === "lottery-details" ||
      initial.screen === "lucky-wheel" ||
      initial.screen === "daily-task" ||
      initial.screen === "referrals" ||
      initial.screen === "referral-invite" ||
      initial.screen === "chat" ||
      initial.screen === "support-rep" ||
      initial.screen === "install" ||
      initial.screen === "app";

    if (preserveDirectDeepLink) {
      if (initial.campaignSlug) setSelectedCampaignSlug(initial.campaignSlug);
      if (initial.inviteCode) {
        setActiveInviteCode(initial.inviteCode);
        try {
          localStorage.setItem("lw_pending_ref_code", initial.inviteCode);
          localStorage.setItem("lw_pending_ref_locked", "1");
        } catch {
          // ignore storage failure
        }
      }
      if (initial.shopProductId) setSelectedShopProductId(initial.shopProductId);
      if (initial.directTarget) setPendingDirectPartner(initial.directTarget);
      setActiveScreen(initial.screen);
      setActiveNav(initial.nav);
      window.history.replaceState(
        initial,
        "",
        initial.screen === "referral-invite" && initial.inviteCode
          ? `/invite/${encodeURIComponent(initial.inviteCode)}`
          : `${window.location.pathname}${window.location.search}`
      );
      return;
    }

    window.history.replaceState(
      { screen: "home", nav: "home", campaignSlug: null, shopProductId: null },
      "",
      buildAppUrl("/")
    );
  }, []);

  const loadPublicOverview = useCallback(async (isAutoRetry = false) => {
    if (overviewRetryTimerRef.current !== null) {
      window.clearTimeout(overviewRetryTimerRef.current);
      overviewRetryTimerRef.current = null;
    }
    try {
      const data = await apiRequest<PublicOverviewResponse>("/api/public/overview", {
        timeoutMs: 18_000,
      });
      overviewAttemptRef.current = 0;
      setOverviewError(null);
      setOverview(data);
      setNativeNotificationConfig({
        pushLogoUrl: data.settings?.notificationFlags?.pushLogoUrl ?? null,
        nativePushBarAlerts: data.settings?.notificationFlags?.nativePushBarAlerts ?? true,
        notificationsEnabled: data.settings?.notificationFlags?.notificationsEnabled ?? true,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load lottery portal.";
      if (!isAutoRetry && overviewAttemptRef.current < 3) {
        const delayMs = (overviewAttemptRef.current + 1) * 1800;
        overviewAttemptRef.current += 1;
        overviewRetryTimerRef.current = window.setTimeout(() => {
          void loadPublicOverview(true);
        }, delayMs);
        return;
      }
      if (overviewAttemptRef.current < 3) {
        overviewAttemptRef.current += 1;
        const delayMs = overviewAttemptRef.current * 2200;
        overviewRetryTimerRef.current = window.setTimeout(() => {
          void loadPublicOverview(true);
        }, delayMs);
      } else {
        setOverviewError(msg);
        showToast(msg, "error");
      }
    }
  }, [showToast]);

  const restoreSession = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: PublicUser }>("/api/auth/me");
      setUser(res.user);
      if (
        (res.user.role === "agent" || res.user.role === "sub_agent") &&
        /^\/agent(?:\/|\?|$)/i.test(window.location.pathname || "")
      ) {
        pushRoute("agent", "agent", "/agent", { replace: true });
      }
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setSessionChecked(true);
    }
  }, [pushRoute]);

  useEffect(() => {
    loadPublicOverview();
    restoreSession();
    // On fresh self-hosted servers where FORCE_INSTALL_REDIRECT=true, guide the owner directly to /install
    apiRequest<{ forceRedirect?: boolean }>("/api/installer/status")
      .then((res) => {
        if (res?.forceRedirect && !/^\/install(?:\/|\?|$)/i.test(window.location.pathname || "")) {
          pushRoute("install", "home", "/install", { replace: true });
        }
      })
      .catch(() => {
        // Ignore installer probe error
      });
  }, [loadPublicOverview, restoreSession, pushRoute]);

  // Global real-time WebSocket subscription for live 3-second pre-draw countdowns & official draw reveals
  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    let hasConnectedBefore = false;

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      // Authenticated via HttpOnly lw_session cookie on same-origin WebSocket upgrade.
      const wsUrl = `${protocol}//${window.location.host}/ws/chat`;

      try {
        socket = new WebSocket(wsUrl);
      } catch {
        reconnectTimer = window.setTimeout(connect, 1500);
        return;
      }

      socket.onopen = () => {
        if (hasConnectedBefore) {
          emitRealtimeEvent("ws:reconnected", { at: Date.now() });
          void loadPublicOverview();
        }
        hasConnectedBefore = true;
      };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data || "{}")) as {
            event?: string;
            payload?: unknown;
          };
          if (parsed.event) {
            emitRealtimeEvent(parsed.event, parsed.payload);
          }

          if (parsed.event === "lottery:one_minute_warning" && parsed.payload) {
            const payload = parsed.payload as LotteryOneMinuteWarningPayload;
            triggerOneMinuteLotteryAlert(payload);
          } else if (parsed.event === "lottery:draw_countdown" && parsed.payload) {
            const payload = parsed.payload as LiveDrawCountdownPayload;
            if (countdownFallbackTimerRef.current) {
              window.clearTimeout(countdownFallbackTimerRef.current);
            }
            setOneMinuteWarning((prev) =>
              prev && prev.lotteryId === payload.lotteryId ? null : prev
            );
            setLiveDrawCompleted(null);
            setLiveDrawCountdown(payload);
            // Safety fallback if draw completion fails to arrive
            countdownFallbackTimerRef.current = window.setTimeout(() => {
              setLiveDrawCountdown((prev) =>
                prev && prev.drawEventId === payload.drawEventId ? null : prev
              );
              loadPublicOverview();
            }, 15000);
          } else if (parsed.event === "lottery:draw_completed" && parsed.payload) {
            const payload = parsed.payload as LiveDrawCompletedPayload;
            const dedupeKey = payload.drawEventId || payload.result?.id;
            if (dedupeKey && handledCompletedDrawsRef.current.has(dedupeKey)) {
              return;
            }
            if (dedupeKey) {
              handledCompletedDrawsRef.current.add(dedupeKey);
              if (handledCompletedDrawsRef.current.size > 50) {
                const first = handledCompletedDrawsRef.current.values().next().value;
                if (first) handledCompletedDrawsRef.current.delete(first);
              }
            }
            if (countdownFallbackTimerRef.current) {
              window.clearTimeout(countdownFallbackTimerRef.current);
              countdownFallbackTimerRef.current = null;
            }
            setOneMinuteWarning((prev) =>
              prev && prev.lotteryId === payload.lotteryId ? null : prev
            );
            setLiveDrawCompleted(payload);
            setDashboardRefreshKey((k) => k + 1);
            const userWon = Boolean(
              userRef.current &&
                Array.isArray(payload.winners) &&
                payload.winners.some((w) => w.userId === userRef.current?.id)
            );
            void dispatchNativeBarNotification({
              title: userWon ? `🎉 You Won! ${payload.lotteryName} Result` : `Draw Concluded: ${payload.lotteryName}`,
              body: userWon
                ? `Congratulations! Your ticket won in "${payload.lotteryName}". Open to claim your prize!`
                : `Official results for "${payload.lotteryName}" are published. Winning numbers: ${payload.result?.winningNumbers?.join(", ") || "Drawn"}.`,
              tag: `draw_${payload.lotteryId}_${payload.result?.id}`,
              url: `/lottery/${encodeURIComponent(payload.lotterySlug || payload.lotteryId)}`,
              requireInteraction: true,
              vibrate: userWon ? [300, 100, 300, 100, 400] : [200, 80, 200],
              playSound: true,
            });
            void loadPublicOverview();
            void restoreSession();
          } else if (parsed.event === "notification:new" && parsed.payload) {
            const notif = parsed.payload as {
              id?: string;
              title?: string;
              message: string;
              type?: "info" | "success" | "warning" | "win";
              url?: string;
              tag?: string;
              category?: string;
            };
            const isTabVisible =
              typeof document !== "undefined" && document.visibilityState === "visible";
            const isViewingSameMessageScreen =
              isTabVisible &&
              ((notif.category === "community_message" &&
                activeScreenRef.current === "chat-community") ||
                (notif.category === "direct_message" &&
                  (activeScreenRef.current === "chat-direct" ||
                    activeScreenRef.current === "admin-inbox-chat")));

            if (!isViewingSameMessageScreen) {
              const toastType =
                notif.type === "win" || notif.type === "success" ? "success" : "info";
              const toastText =
                notif.category && notif.title
                  ? `${notif.title}: ${notif.message}`
                  : notif.message;
              showToast(toastText, toastType);
              void dispatchNativeBarNotification({
                title: notif.title || "Notification",
                body: notif.message,
                tag: notif.tag || notif.id || `notif_${Date.now()}`,
                url: notif.url || "/",
                actionTitle:
                  notif.category === "shop_order"
                    ? "View Order"
                    : notif.category
                    ? "Open Message"
                    : "Open",
                requireInteraction: true,
                vibrate: notif.type === "win" ? [300, 100, 300, 100, 400] : [220, 90, 220],
                playSound: true,
              });
            }
            setDashboardRefreshKey((k) => k + 1);
            void restoreSession();
          } else if (parsed.event === "notification:broadcast" && parsed.payload) {
            const b = parsed.payload as {
              title: string;
              message: string;
              url?: string;
            };
            showToast(b.message, "info");
            void dispatchNativeBarNotification({
              title: b.title,
              body: b.message,
              tag: `broadcast_${Date.now()}`,
              url: b.url || "/",
              requireInteraction: true,
              vibrate: [240, 100, 240],
              playSound: true,
            });
            setDashboardRefreshKey((k) => k + 1);
            void restoreSession();
          } else if (parsed.event === "lottery:refund_notice" && parsed.payload) {
            const payload = parsed.payload as LotteryRefundNoticePayload;
            const dedupeKey = payload.refundEventId || payload.notificationId;
            if (dedupeKey && handledRefundEventsRef.current.has(dedupeKey)) {
              return;
            }
            if (dedupeKey) {
              handledRefundEventsRef.current.add(dedupeKey);
              if (handledRefundEventsRef.current.size > 50) {
                const first = handledRefundEventsRef.current.values().next().value;
                if (first) handledRefundEventsRef.current.delete(first);
              }
            }
            setRefundNoticeQueue((prev) => [...prev, payload]);
            setDashboardRefreshKey((k) => k + 1);
            void loadPublicOverview();
            void restoreSession();
          } else if (parsed.event === "lottery:overview_updated") {
            setDashboardRefreshKey((k) => k + 1);
            void loadPublicOverview();
            void restoreSession();
          }
        } catch {
          // Ignore malformed WebSocket frames
        }
      };

      socket.onclose = () => {
        if (!active) return;
        reconnectTimer = window.setTimeout(connect, 1500);
      };

      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          // Ignore close error
        }
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (countdownFallbackTimerRef.current) {
        window.clearTimeout(countdownFallbackTimerRef.current);
        countdownFallbackTimerRef.current = null;
      }
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close();
      }
    };
  }, [loadPublicOverview, restoreSession, triggerOneMinuteLotteryAlert, user?.id]);

  // Client-side 1-second backup watcher for 1-minute lottery closing notifications (handles waking background tabs)
  useEffect(() => {
    if (!overview || !Array.isArray(overview.lotteries) || overview.lotteries.length === 0) return;
    const sym = overview.settings?.currencySymbol || "৳";

    const checkClosingSoon = () => {
      const now = Date.now();
      for (const lot of overview.lotteries) {
        if (lot.status !== "active") continue;
        const endMs = new Date(lot.endAt).getTime();
        if (!Number.isFinite(endMs)) continue;
        const remainingMs = endMs - now;
        if (remainingMs > 5_000 && remainingMs <= 60_500) {
          const remainingTickets = Math.max(0, lot.totalTickets - lot.soldTickets);
          const remainingSeconds = Math.max(1, Math.min(60, Math.ceil(remainingMs / 1000)));
          const warningId = `warn_1m_${lot.id}_${endMs}`;
          triggerOneMinuteLotteryAlert({
            warningId,
            lotteryId: lot.id,
            lotterySlug: lot.slug,
            lotteryName: lot.name,
            category: lot.category,
            prizeAmount: lot.prizeAmount,
            entryFee: lot.entryFee,
            soldTickets: lot.soldTickets,
            totalTickets: lot.totalTickets,
            remainingTickets,
            currencySymbol: sym,
            remainingSeconds,
            endAt: lot.endAt,
            title: `1 Minute Left — ${lot.name}`,
            message:
              remainingTickets > 0
                ? `লটারি শেষ হতে আর মাত্র ১ মিনিট বাকি! Prize: ${sym}${lot.prizeAmount.toLocaleString()} · ${remainingTickets} tickets left. Tap now before time runs out!`
                : `লটারি শেষ হতে আর মাত্র ১ মিনিট বাকি! Prize: ${sym}${lot.prizeAmount.toLocaleString()} · All tickets sold — live draw begins in ${remainingSeconds}s!`,
          });
        }
      }
    };

    checkClosingSoon();
    const timer = window.setInterval(checkClosingSoon, 1000);
    return () => window.clearInterval(timer);
  }, [overview, triggerOneMinuteLotteryAlert]);

  // Listen to BOTH popstate (History API & mobile Back button/swipe) and hashchange
  useEffect(() => {
    const syncFromBrowser = (event?: Event) => {
      const state = event && "state" in event ? (event as PopStateEvent).state : window.history.state;
      const parsed = parseCurrentRoute(state);
      if (parsed.campaignSlug) {
        setSelectedCampaignSlug(parsed.campaignSlug);
      }
      setActiveInviteCode(parsed.inviteCode || null);
      setSelectedShopProductId(parsed.shopProductId || null);
      if (parsed.directTarget) {
        setPendingDirectPartner(parsed.directTarget);
      }
      if (parsed.adminInboxTarget) {
        setAdminInboxTarget(parsed.adminInboxTarget);
      }
      if (parsed.adminReferralUserId) {
        setAdminReferralUserId(parsed.adminReferralUserId);
      }
      if (parsed.adminUserDetailsId) {
        setAdminUserDetailsId(parsed.adminUserDetailsId);
      }
      if (parsed.adminMicroTaskProofId) {
        setAdminMicroTaskProofId(parsed.adminMicroTaskProofId);
      }
      if (/^\/my-lottery(?:\/|\?|$)/i.test(window.location.pathname || "")) {
        setDashboardTab("tickets");
      }
      setActiveScreen(parsed.screen);
      setActiveNav(parsed.nav);
    };

    window.addEventListener("popstate", syncFromBrowser);
    window.addEventListener("hashchange", syncFromBrowser);
    return () => {
      window.removeEventListener("popstate", syncFromBrowser);
      window.removeEventListener("hashchange", syncFromBrowser);
    };
  }, []);

  const openCommunityPage = useCallback(() => {
    const current = parseCurrentRoute(window.history.state);
    if (current.screen !== "chat") {
      window.history.replaceState(
        { screen: "chat", nav: "chat", campaignSlug: null },
        "",
        buildAppUrl("/chat")
      );
    }
    pushRoute("chat-community", "chat", "/chat/community", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const leaveCommunityToChat = useCallback(() => {
    pushRoute("chat", "chat", "/chat", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openDirectMessagePage = useCallback(
    (targetType: SocialTargetType, targetId: string) => {
      const directTarget: DirectTargetRef = { targetType, targetId };
      setPendingDirectPartner(directTarget);
      const current = parseCurrentRoute(window.history.state);
      if (current.screen !== "chat") {
        window.history.replaceState(
          { screen: "chat", nav: "chat", campaignSlug: null },
          "",
          buildAppUrl("/chat")
        );
      }
      pushRoute(
        "chat-direct",
        "chat",
        `/chat/direct/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
        { inAppParent: true, directTarget }
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const openReferralsPage = useCallback(() => {
    const current = parseCurrentRoute(window.history.state);
    if (current.screen !== "chat") {
      window.history.replaceState(
        { screen: "chat", nav: "chat", campaignSlug: null },
        "",
        buildAppUrl("/chat")
      );
    }
    pushRoute("referrals", "chat", "/referrals", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute]);

  const openDepositPage = useCallback(() => {
    if (!user) {
      setPendingNavTarget("wallet");
      setAuthModal({ open: true, mode: "login" });
      return;
    }
    const current = parseCurrentRoute(window.history.state);
    if (current.screen !== "wallet") {
      window.history.replaceState(
        { screen: "wallet", nav: "wallet", campaignSlug: null },
        "",
        buildAppUrl("/wallet")
      );
    }
    pushRoute("wallet-deposit", "wallet", "/wallet/deposit", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute, user]);

  const openWithdrawPage = useCallback(() => {
    if (!user) {
      setPendingNavTarget("wallet");
      setAuthModal({ open: true, mode: "login" });
      return;
    }
    const current = parseCurrentRoute(window.history.state);
    if (current.screen !== "wallet") {
      window.history.replaceState(
        { screen: "wallet", nav: "wallet", campaignSlug: null },
        "",
        buildAppUrl("/wallet")
      );
    }
    pushRoute("wallet-withdraw", "wallet", "/wallet/withdraw", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute, user]);

  const openShopPage = useCallback(
    (origin: "home" | "dashboard" = "home") => {
      setShopOriginScreen(origin);
      setSelectedShopProductId(null);
      pushRoute("shop", "shop", "/shop", { shopProductId: null });
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const openShopProductPage = useCallback(
    (productId: string | null) => {
      if (!productId) {
        setSelectedShopProductId(null);
        pushRoute("shop", "shop", "/shop", { shopProductId: null });
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }
      setSelectedShopProductId(productId);
      pushRoute("shop-product", "shop", `/shop/product/${encodeURIComponent(productId)}`, {
        shopProductId: productId,
      });
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const openShopCartPage = useCallback(() => {
    setSelectedShopProductId(null);
    pushRoute("shop-cart", "shop", "/shop/cart", { shopProductId: null });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openShopCheckoutPage = useCallback(() => {
    setSelectedShopProductId(null);
    pushRoute("shop-checkout", "shop", "/shop/checkout", { shopProductId: null });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openAdminInboxChat = useCallback(
    (target: AdminInboxTargetRef) => {
      setAdminInboxTarget(target);
      setAdminInitialTab("inbox");
      const current = parseCurrentRoute(window.history.state);
      if (current.screen !== "admin") {
        window.history.replaceState(
          { screen: "admin", nav: "admin", campaignSlug: null },
          "",
          buildAppUrl("/admin")
        );
      }
      const query = target.conversationKey
        ? `?thread=${encodeURIComponent(target.conversationKey)}`
        : "";
      pushRoute(
        "admin-inbox-chat",
        "admin",
        `/admin/inbox/user/${encodeURIComponent(target.userId)}${query}`,
        { inAppParent: true, adminInboxTarget: target }
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const backToAdminInbox = useCallback(() => {
    setAdminInitialTab("inbox");
    pushRoute("admin", "admin", "/admin", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openAdminReferralUserDetails = useCallback(
    (userId: string) => {
      setAdminReferralUserId(userId);
      setAdminInitialTab("referrals");
      const current = parseCurrentRoute(window.history.state);
      if (current.screen !== "admin") {
        window.history.replaceState(
          { screen: "admin", nav: "admin", campaignSlug: null },
          "",
          buildAppUrl("/admin")
        );
      }
      pushRoute(
        "admin-referral-user",
        "admin",
        `/admin/referrals/user/${encodeURIComponent(userId)}`,
        { inAppParent: true, adminReferralUserId: userId }
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const backToAdminReferrals = useCallback(() => {
    setAdminInitialTab("referrals");
    pushRoute("admin", "admin", "/admin", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openAdminUserDetails = useCallback(
    (userId: string) => {
      setAdminUserDetailsId(userId);
      setAdminInitialTab("users");
      const current = parseCurrentRoute(window.history.state);
      if (current.screen !== "admin") {
        window.history.replaceState(
          { screen: "admin", nav: "admin", campaignSlug: null },
          "",
          buildAppUrl("/admin")
        );
      }
      pushRoute(
        "admin-user-details",
        "admin",
        `/admin/users/${encodeURIComponent(userId)}`,
        { inAppParent: true, adminUserDetailsId: userId }
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const backToAdminUsers = useCallback(() => {
    setAdminInitialTab("users");
    pushRoute("admin", "admin", "/admin", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openAdminMicroTaskProofDetails = useCallback(
    (submissionId: string) => {
      setAdminMicroTaskProofId(submissionId);
      setAdminInitialTab("micro-tasks");
      setAdminMicroTasksInitialSection("proofs");
      const current = parseCurrentRoute(window.history.state);
      if (current.screen !== "admin") {
        window.history.replaceState(
          { screen: "admin", nav: "admin", campaignSlug: null },
          "",
          buildAppUrl("/admin")
        );
      }
      pushRoute(
        "admin-micro-task-proof",
        "admin",
        `/admin/micro-tasks/submissions/${encodeURIComponent(submissionId)}`,
        { inAppParent: true, adminMicroTaskProofId: submissionId }
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [pushRoute]
  );

  const backToAdminMicroTasks = useCallback(() => {
    setAdminInitialTab("micro-tasks");
    setAdminMicroTasksInitialSection("proofs");
    pushRoute("admin", "admin", "/admin", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openAdminSmsStore = useCallback(() => {
    setAdminInitialTab("sms-forwarder");
    const current = parseCurrentRoute(window.history.state);
    if (current.screen !== "admin") {
      window.history.replaceState(
        { screen: "admin", nav: "admin", campaignSlug: null },
        "",
        buildAppUrl("/admin")
      );
    }
    pushRoute("admin-sms-store", "admin", "/admin/sms-store", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const backToAdminSmsForwarder = useCallback(() => {
    setAdminInitialTab("sms-forwarder");
    pushRoute("admin", "admin", "/admin", { replace: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pushRoute]);

  const openFeatureRoute = useCallback(
    (screen: "shop" | "lucky-wheel" | "daily-task" | "blog" | "winners" | "agent-network" | "app") => {
      if (screen === "shop") {
        openShopPage("home");
        return;
      }
      if (screen === "blog") {
        setSelectedBlogPostId(null);
      }
      pushRoute(screen, "home", `/${screen}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [openShopPage, pushRoute]
  );

  const openOtpPage = useCallback(() => {
    if (!user) {
      setPendingNavTarget("profile");
      setAuthModal({ open: true, mode: "login" });
      return;
    }
    pushRoute("profile-otp", "profile", "/profile/otp", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute, user]);

  const openVideoPromoPage = useCallback(() => {
    if (!user) {
      setPendingNavTarget("profile");
      setAuthModal({ open: true, mode: "login" });
      return;
    }
    pushRoute("profile-video-promo", "profile", "/profile/video-promotion", { inAppParent: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute, user]);

  const backToProfileOverview = useCallback(() => {
    setDashboardTab("overview");
    pushRoute("dashboard", "profile", "/profile", { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pushRoute]);

  const openLotteryDetailsBySlugOrId = useCallback(
    (idOrSlug: string) => {
      const matched = overview?.lotteries.find(
        (l) => l.id === idOrSlug || l.slug === idOrSlug
      );
      const slug = matched?.slug || idOrSlug;
      setSelectedCampaignSlug(slug);
      pushRoute("lottery-details", "home", `/lottery/${encodeURIComponent(slug)}`, {
        campaignSlug: slug,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [overview, pushRoute]
  );

  // Navigate directly to lottery details or message thread when user taps a mobile notification bar alert
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== "LOTTERY_NOTIFICATION_CLICKED") return;
      if (typeof data.lotterySlug === "string" && data.lotterySlug.trim()) {
        openLotteryDetailsBySlugOrId(data.lotterySlug.trim());
        return;
      }
      if (typeof data.url === "string" && data.url.startsWith("/") && data.url !== "/") {
        const cleanUrl = data.url;
        if (cleanUrl === "/chat/community") {
          pushRoute("chat-community", "chat", "/chat/community");
        } else if (cleanUrl.startsWith("/chat/direct/")) {
          const parts = cleanUrl.split("/").filter(Boolean);
          if (parts.length >= 4) {
            const tType = parts[2] === "agent" ? "agent" : "user";
            const tId = decodeURIComponent(parts[3]);
            setPendingDirectPartner({ targetType: tType, targetId: tId });
            pushRoute("chat-direct", "chat", cleanUrl, {
              directTarget: { targetType: tType, targetId: tId },
            });
          }
        } else if (cleanUrl.startsWith("/admin/inbox/")) {
          const uId = decodeURIComponent(cleanUrl.slice("/admin/inbox/".length));
          if (uId) {
            setAdminInboxTarget({ userId: uId });
            pushRoute("admin-inbox-chat", "admin", cleanUrl, {
              adminInboxTarget: { userId: uId },
            });
          }
        } else if (cleanUrl === "/admin/shop-orders") {
          setAdminInitialTab("shop-orders");
          pushRoute("admin", "admin", "/admin");
        } else if (cleanUrl === "/admin") {
          pushRoute("admin", "admin", "/admin");
        } else if (cleanUrl === "/agent") {
          pushRoute("agent", "agent", "/agent");
        } else if (cleanUrl === "/support/rep") {
          pushRoute("support-rep", "home", "/support/rep");
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleSwMessage);
  }, [openLotteryDetailsBySlugOrId, pushRoute]);

  const openMyLotteryPage = useCallback(
    (generatedTickets?: TicketRecord[]) => {
      if (!user && !generatedTickets?.length) {
        setDashboardTab("tickets");
        setPendingNavTarget("profile");
        setAuthModal({ open: true, mode: "login" });
        return;
      }
      if (generatedTickets && generatedTickets.length > 0) {
        setNewlyGeneratedTickets(generatedTickets);
      }
      setDashboardTab("tickets");
      pushRoute("dashboard", "profile", "/my-lottery");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [pushRoute, user]
  );

  const openCampaignBySlugOrId = useCallback(
    (idOrSlug: string) => {
      const matched = overview?.lotteries.find(
        (l) => l.id === idOrSlug || l.slug === idOrSlug
      );
      const slug = matched?.slug || idOrSlug;
      setSelectedCampaignSlug(slug);
      pushRoute("campaign", "profile", `/campaign/${encodeURIComponent(slug)}`, {
        campaignSlug: slug,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [overview, pushRoute]
  );

  const handleNavigate = (target: NavTarget) => {
    if (target === "home") {
      pushRoute("home", "home", "/");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target === "shop") {
      openShopPage("home");
      return;
    }

    if (target === "chat") {
      pushRoute("chat", "chat", "/chat");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target === "wallet") {
      if (!user) {
        setPendingNavTarget("wallet");
        setAuthModal({ open: true, mode: "login" });
        return;
      }
      pushRoute("wallet", "wallet", "/wallet");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target === "profile") {
      if (!user) {
        setDashboardTab("overview");
        setPendingNavTarget("profile");
        setAuthModal({ open: true, mode: "login" });
        return;
      }
      setDashboardTab("overview");
      pushRoute("dashboard", "profile", "/profile");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target === "admin") {
      if (!user) {
        setAuthModal({ open: true, mode: "login" });
        return;
      }
      if (user.role !== "admin" && user.role !== "moderator") {
        showToast("Administrator access required.", "error");
        return;
      }
      pushRoute("admin", "admin", "/admin");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target === "agent") {
      if (!user) {
        setAuthModal({ open: true, mode: "login" });
        return;
      }
      if (user.role !== "agent" && user.role !== "sub_agent") {
        showToast("Agent account access required.", "error");
        return;
      }
      pushRoute("agent", "agent", "/agent");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout network error
    }
    setStoredToken(null);
    setUser(null);
    pushRoute("home", "home", "/", { replace: true });
    showToast("Signed out successfully.", "info");
  };

  const activePopupConfig = overview?.settings?.popupEvent || null;
  const popupVersionKey = activePopupConfig
    ? `${activePopupConfig.updatedAt || "v1"}::${activePopupConfig.title}`
    : "";

  useEffect(() => {
    if (!activePopupConfig || !activePopupConfig.enabled) {
      setPopupEventOpen(false);
      return;
    }
    if (
      activeScreen === "admin" ||
      activeScreen === "admin-inbox-chat" ||
      activeScreen === "admin-referral-user" ||
      activeScreen === "admin-user-details" ||
      activeScreen === "admin-micro-task-proof" ||
      activeScreen === "admin-sms-store" ||
      activeScreen === "agent" ||
      activeScreen === "support-rep" ||
      activeScreen === "shop" ||
      activeScreen === "shop-product" ||
      activeScreen === "shop-cart" ||
      activeScreen === "shop-checkout" ||
      activeScreen === "chat-direct" ||
      activeScreen === "chat-community" ||
      activeScreen === "referral-invite" ||
      authModal.open ||
      Boolean(liveDrawCountdown) ||
      Boolean(liveDrawCompleted) ||
      refundNoticeQueue.length > 0
    ) {
      return;
    }

    const now = Date.now();
    if (activePopupConfig.startsAt) {
      const startMs = Date.parse(activePopupConfig.startsAt);
      if (Number.isFinite(startMs) && now < startMs) return;
    }
    if (activePopupConfig.endsAt) {
      const endMs = Date.parse(activePopupConfig.endsAt);
      if (Number.isFinite(endMs) && now > endMs) return;
    }

    if (popupDismissedVersion === popupVersionKey) return;
    if (activePopupConfig.showOncePerSession) {
      try {
        if (window.sessionStorage.getItem("lw_popup_event_dismissed") === popupVersionKey) {
          return;
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
    }

    const delayMs = Math.max(0, Number(activePopupConfig.delaySeconds || 0)) * 1000;
    const timer = window.setTimeout(() => {
      setPopupEventOpen(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    activePopupConfig,
    activeScreen,
    authModal.open,
    liveDrawCountdown,
    liveDrawCompleted,
    popupDismissedVersion,
    popupVersionKey,
    refundNoticeQueue.length,
  ]);

  const handleDismissPopupEvent = useCallback(() => {
    setPopupEventOpen(false);
    if (popupVersionKey) {
      setPopupDismissedVersion(popupVersionKey);
      if (activePopupConfig?.showOncePerSession) {
        try {
          window.sessionStorage.setItem("lw_popup_event_dismissed", popupVersionKey);
        } catch {
          // Ignore sessionStorage restrictions
        }
      }
    }
  }, [activePopupConfig?.showOncePerSession, popupVersionKey]);

  const handlePopupEventAction = useCallback(
    (target: string) => {
      handleDismissPopupEvent();
      const cleaned = (target || "#campaigns").trim();
      if (cleaned.startsWith("#")) {
        pushRoute("home", "home", "/");
        window.setTimeout(() => {
          const el = document.querySelector(cleaned);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }, 80);
        return;
      }
      if (cleaned === "/lucky-wheel") {
        openFeatureRoute("lucky-wheel");
        return;
      }
      if (cleaned === "/daily-task") {
        openFeatureRoute("daily-task");
        return;
      }
      if (cleaned === "/shop") {
        openFeatureRoute("shop");
        return;
      }
      if (cleaned === "/wallet/deposit") {
        openDepositPage();
        return;
      }
      if (cleaned === "/profile/video-promotion") {
        openVideoPromoPage();
        return;
      }
      pushRoute("home", "home", "/");
    },
    [handleDismissPopupEvent, openDepositPage, openFeatureRoute, openVideoPromoPage, pushRoute]
  );

  useEffect(() => {
    if (!overview) return;
    const activeCamp =
      selectedCampaignSlug &&
      (activeScreen === "lottery-details" || activeScreen === "campaign")
        ? overview.lotteries.find(
            (l) =>
              l.slug.toLowerCase() === selectedCampaignSlug.toLowerCase() ||
              l.id.toLowerCase() === selectedCampaignSlug.toLowerCase()
          ) || null
        : null;
    syncClientSeoMetadata({
      screen: activeScreen,
      overview,
      activeCampaign: activeCamp,
      activeProduct: activeScreen === "shop-product" ? activeShopProductMeta : null,
      shopProductId: selectedShopProductId,
    });
  }, [activeScreen, overview, selectedCampaignSlug, activeShopProductMeta, selectedShopProductId]);

  const [splashProgress, setSplashProgress] = useState(15);
  useEffect(() => {
    if (overview) return;
    const timer = setInterval(() => {
      setSplashProgress((prev) => {
        if (prev >= 95) return 95;
        return prev + Math.floor(Math.random() * 15) + 5;
      });
    }, 200);
    const slowTimer = window.setTimeout(() => {
      setSplashSlowHint(true);
    }, 8000);
    return () => {
      clearInterval(timer);
      window.clearTimeout(slowTimer);
    };
  }, [overview]);

  if (!overview) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#070514] text-white px-6 py-10 overflow-hidden font-sans select-none">
        {/* Background glowing gradients & stars */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-32 -left-32 w-96 h-96 bg-purple-600/30 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-blue-600/30 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-indigo-900/20 rounded-full blur-[120px]" />
        </div>

        {/* Top Header Section */}
        <div className="relative z-10 flex flex-col items-center text-center mt-4">
          <div className="w-16 h-16 mb-2 flex items-center justify-center filter drop-shadow-[0_0_15px_rgba(234,179,8,0.6)] animate-bounce">
            <span className="text-5xl">👑</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-md">
            Lottery <span className="text-yellow-400">Winner</span>
          </h1>
          <div className="flex items-center gap-3 mt-1.5 opacity-90">
            <div className="w-12 h-[1px] bg-gradient-to-r from-transparent to-yellow-400/80" />
            <span className="text-xs uppercase tracking-widest text-yellow-300 font-semibold">Play • Win • Earn</span>
            <div className="w-12 h-[1px] bg-gradient-to-l from-transparent to-yellow-400/80" />
          </div>
        </div>

        {/* Centerpiece Mockup Graphic */}
        <div className="relative z-10 my-auto flex flex-col items-center justify-center w-full max-w-sm">
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(139,92,246,0.3)] border border-purple-500/30 bg-gradient-to-b from-purple-900/40 to-slate-950/80 backdrop-blur-md flex items-center justify-center p-3">
            <img 
              src="/assets/aistudio/file_0000000061a48211bbd812eeabf34d07_633be4a5.png" 
              alt="Lottery Winner Splash" 
              className="w-full h-full object-cover rounded-2xl shadow-inner filter saturate-110"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
        </div>

        {/* Bottom Loading & Progress Section */}
        <div className="relative z-10 w-full max-w-xs flex flex-col items-center gap-4 mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium tracking-wide text-slate-200">
              {overviewError ? (
                <span className="text-rose-300">Connection interrupted</span>
              ) : (
                <>
                  Loading <span className="text-yellow-400 font-semibold">Lottery Winner</span> Portal...
                </>
              )}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-3 bg-slate-900/80 rounded-full overflow-hidden p-0.5 border border-purple-500/30 shadow-inner">
            <div 
              className="h-full bg-gradient-to-r from-purple-600 via-pink-500 to-yellow-400 rounded-full transition-all duration-300 ease-out shadow-[0_0_12px_rgba(236,72,153,0.7)]"
              style={{ width: `${Math.min(100, splashProgress)}%` }}
            />
          </div>

          {(overviewError || splashSlowHint) && (
            <div className="w-full rounded-xl border border-amber-400/25 bg-slate-900/80 px-3 py-2.5 text-center space-y-2">
              <p className="text-xs text-slate-300 leading-relaxed">
                {overviewError
                  ? overviewError
                  : "Server is warming up or network is slow. You can retry below."}
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    overviewAttemptRef.current = 0;
                    setOverviewError(null);
                    setSplashProgress(35);
                    void loadPublicOverview(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-[#070514] text-xs font-bold hover:bg-amber-300 cursor-pointer transition-colors"
                >
                  Retry Now
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3.5 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer transition-colors"
                >
                  Reload Page
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 mt-1 text-xs text-yellow-300/80 font-medium tracking-wide">
            <span>⭐</span>
            <span>Your Luck, Our Platform 🚀</span>
          </div>
        </div>
      </div>
    );
  }

  const resolvedCampaignSlug =
    selectedCampaignSlug ||
    overview.lotteries.find((l) => l.status === "active")?.slug ||
    overview.lotteries[0]?.slug ||
    "mega-progressive-jackpot";

  const isFullScreenAdminInbox =
    activeScreen === "admin-inbox-chat" &&
    Boolean(user && (user.role === "admin" || user.role === "moderator"));
  const isFullScreenChat =
    activeScreen === "chat-community" ||
    activeScreen === "chat-direct" ||
    isFullScreenAdminInbox;
  const isFullScreenShop =
    activeScreen === "shop" ||
    activeScreen === "shop-product" ||
    activeScreen === "shop-cart" ||
    activeScreen === "shop-checkout";
  const isSeparateAdmin =
    (activeScreen === "admin" ||
      activeScreen === "admin-referral-user" ||
      activeScreen === "admin-user-details" ||
      activeScreen === "admin-micro-task-proof" ||
      activeScreen === "admin-sms-store") &&
    Boolean(user && (user.role === "admin" || user.role === "moderator"));
  const isSeparateAgent =
    activeScreen === "agent" &&
    Boolean(user && (user.role === "agent" || user.role === "sub_agent"));
  const isSeparateSupportRep = activeScreen === "support-rep";
  const isSeparateInstaller = activeScreen === "install";
  const isFullScreenFeature =
    activeScreen === "blog" ||
    activeScreen === "winners" ||
    activeScreen === "agent-network" ||
    activeScreen === "app" ||
    activeScreen === "referral-invite";
  const hideConsumerChrome =
    isFullScreenChat ||
    isFullScreenShop ||
    isFullScreenFeature ||
    isSeparateAdmin ||
    isSeparateAgent ||
    isSeparateSupportRep ||
    isSeparateInstaller;

  return (
    <div
      className={
        isFullScreenChat || isSeparateSupportRep
          ? "h-[100dvh] w-full flex flex-col bg-slate-100 text-slate-900 overflow-hidden"
          : isFullScreenShop
          ? "min-h-screen w-full flex flex-col bg-[#F8FAFC] text-slate-900"
          : isSeparateAdmin || isSeparateAgent
          ? "min-h-screen w-full flex flex-col bg-[#F6F8FB] text-slate-900"
          : "min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0"
      }
    >
      {!hideConsumerChrome && (
        <>
          <PluginRuntimeHost
            plugins={overview.activePlugins || []}
            winners={overview.winners}
            currencySymbol={overview.settings.currencySymbol}
            onOpenDeposit={openDepositPage}
            onOpenPath={(targetPath) => {
              if (targetPath === "/lucky-wheel") openFeatureRoute("lucky-wheel");
              else if (targetPath === "/daily-task") openFeatureRoute("daily-task");
              else if (targetPath === "/shop") openFeatureRoute("shop");
              else if (targetPath === "/profile/video-promotion") openVideoPromoPage();
              else openDepositPage();
            }}
          />
          <TopNav
            siteName={overview.settings.siteName}
            user={user}
            activeNav={activeNav}
            onNavigate={handleNavigate}
            onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            onLogout={handleLogout}
          />
        </>
      )}

      {activeScreen === "home" && (
        <HomePage
          overview={overview}
          user={user}
          onSelectLottery={(id) => openLotteryDetailsBySlugOrId(id)}
          onOpenMyLottery={() => openMyLotteryPage()}
          onOpenShop={() => openFeatureRoute("shop")}
          onOpenWheel={() => openFeatureRoute("lucky-wheel")}
          onOpenTasks={() => openFeatureRoute("daily-task")}
          onOpenBlog={(postId) => {
            setSelectedBlogPostId(postId || null);
            openFeatureRoute("blog");
          }}
          onOpenWinners={() => openFeatureRoute("winners")}
          onOpenAgentNetwork={() => openFeatureRoute("agent-network")}
          onOpenAppPage={() => openFeatureRoute("app")}
        />
      )}

      {activeScreen !== "home" && (
        <Suspense fallback={<RouteLoadingFallback />}>
      {activeScreen === "app" && (
        <AndroidAppPage
          overview={overview}
          onBackHome={() => handleNavigate("home")}
        />
      )}

      {activeScreen === "referral-invite" && (
        <ReferralInvitePage
          inviteCode={activeInviteCode || ""}
          user={user}
          settings={overview.settings}
          onSignUpWithCode={(code) => {
            if (code) {
              try {
                localStorage.setItem("lw_pending_ref_code", code);
                localStorage.setItem("lw_pending_ref_locked", "1");
              } catch {
                // ignore
              }
            }
            setAuthModal({
              open: true,
              mode: "register",
              registerMethod: "manual",
              lockedReferralCode: code || null,
            });
          }}
          onSignIn={() => {
            setAuthModal({
              open: true,
              mode: "login",
            });
          }}
          onBackHome={() => {
            window.history.replaceState({ screen: "home", nav: "home", campaignSlug: null }, "", "/");
            setActiveScreen("home");
            setActiveNav("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenDashboard={() => {
            setDashboardTab("overview");
            pushRoute("dashboard", "profile", "/profile");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}

      {activeScreen === "blog" && (
        <BlogPage
          currencySymbol={overview.settings.currencySymbol}
          user={user}
          initialPostId={selectedBlogPostId}
          onBackHome={() => handleNavigate("home")}
          onOpenShop={() => openFeatureRoute("shop")}
          onOpenProfile={() => handleNavigate("profile")}
          onOpenChat={() => handleNavigate("chat")}
          onOpenWallet={() => openDepositPage()}
          onRequireAuth={(mode) => setAuthModal({ open: true, mode })}
        />
      )}

      {activeScreen === "winners" && (
        <WinnersHallPage
          overview={overview}
          currencySymbol={overview.settings.currencySymbol}
          user={user}
          onBackHome={() => handleNavigate("home")}
        />
      )}

      {activeScreen === "agent-network" && (
        <AgentNetworkPage
          currencySymbol={overview.settings.currencySymbol}
          siteName={overview.settings.siteName}
          user={user}
          agentProgram={overview.agentProgram}
          onBackHome={() => handleNavigate("home")}
          onOpenAgentPortal={() => handleNavigate("agent")}
          onRequireAuth={() => setAuthModal({ open: true, mode: "login" })}
          onRefreshPublic={loadPublicOverview}
        />
      )}

      {activeScreen === "lottery-details" && (
        <LotteryDetailsPage
          lotterySlugOrId={resolvedCampaignSlug}
          currencySymbol={overview.settings.currencySymbol}
          user={user}
          onBackHome={() => handleNavigate("home")}
          onRequireAuth={() => setAuthModal({ open: true, mode: "login" })}
          onPurchaseSuccess={(updatedUser) => {
            setUser(updatedUser);
            loadPublicOverview();
          }}
          onOpenMyLottery={(generatedTickets) => openMyLotteryPage(generatedTickets)}
        />
      )}

      {(activeScreen === "shop" ||
        activeScreen === "shop-product" ||
        activeScreen === "shop-cart" ||
        activeScreen === "shop-checkout") && (
        <ShopPage
          user={user}
          siteName={overview.settings.siteName}
          currencySymbol={overview.settings.currencySymbol}
          productId={activeScreen === "shop-product" ? selectedShopProductId : null}
          isCartPage={activeScreen === "shop-cart"}
          isCheckoutPage={activeScreen === "shop-checkout"}
          backLabel={shopOriginScreen === "dashboard" && user ? "Back to Panel" : "Back to Home"}
          checkoutResumeTick={shopCheckoutResumeTick}
          onBackExit={() => {
            if (shopOriginScreen === "dashboard" && user) {
              handleNavigate("profile");
            } else {
              handleNavigate("home");
            }
          }}
          onSelectProduct={(nextProductId) => openShopProductPage(nextProductId)}
          onOpenCartPage={openShopCartPage}
          onExitCartPage={() => openShopPage(shopOriginScreen)}
          onOpenCheckoutPage={openShopCheckoutPage}
          onExitCheckoutPage={() => openShopPage(shopOriginScreen)}
          onOpenWalletDeposit={openDepositPage}
          onOpenWheel={() => openFeatureRoute("lucky-wheel")}
          onOpenAgentPortal={() => handleNavigate("agent")}
          onOpenAdminShop={(adminShopTab) => {
            setAdminInitialTab(adminShopTab);
            handleNavigate("admin");
          }}
          onRequireAuth={(mode, forCheckout) => {
            if (forCheckout) {
              setPendingShopCheckoutAuth(true);
            }
            setAuthModal({ open: true, mode });
          }}
          onUserUpdated={(u) => setUser(u)}
          onRefreshPublic={loadPublicOverview}
          onActiveProductMetaChange={setActiveShopProductMeta}
        />
      )}

      {activeScreen === "lucky-wheel" && (
        <LuckyWheelPage
          user={user}
          currencySymbol={overview.settings.currencySymbol}
          onBackHome={() => handleNavigate("home")}
          onOpenShop={() => openFeatureRoute("shop")}
          onRequireAuth={(mode) => setAuthModal({ open: true, mode })}
          onUserUpdated={(u) => setUser(u)}
        />
      )}

      {activeScreen === "daily-task" && (
        <DailyTaskPage
          user={user}
          currencySymbol={overview.settings.currencySymbol}
          onBackHome={() => handleNavigate("home")}
          onOpenShop={() => openFeatureRoute("shop")}
          onOpenWheel={() => openFeatureRoute("lucky-wheel")}
          onRequireAuth={(mode) => setAuthModal({ open: true, mode })}
          onUserUpdated={(u) => setUser(u)}
        />
      )}

      {activeScreen === "campaign" && (
        <CampaignDetailsPage
          campaignSlugOrId={resolvedCampaignSlug}
          currencySymbol={overview.settings.currencySymbol}
          user={user}
          onSelectCampaignSlug={(slug) => openCampaignBySlugOrId(slug)}
          onBackHome={() => handleNavigate("home")}
          onRequireAuth={() => setAuthModal({ open: true, mode: "login" })}
          onPurchaseSuccess={(updatedUser) => {
            setUser(updatedUser);
            loadPublicOverview();
          }}
        />
      )}

      {activeScreen === "chat" && (
        <ChatPage
          user={user}
          onOpenAuth={() => setAuthModal({ open: true, mode: "login" })}
          onUserUpdated={setUser}
          onOpenCommunity={openCommunityPage}
          onOpenReferrals={openReferralsPage}
          onOpenDirectMessage={openDirectMessagePage}
        />
      )}

      {activeScreen === "chat-community" && (
        <CommunityChatPage
          user={user}
          onOpenAuth={() => setAuthModal({ open: true, mode: "login" })}
          onUserUpdated={setUser}
          onOpenDirectMessage={openDirectMessagePage}
          onBackToChat={leaveCommunityToChat}
        />
      )}

      {activeScreen === "chat-direct" && pendingDirectPartner && (
        <DirectMessagePage
          user={user}
          targetType={pendingDirectPartner.targetType}
          targetId={pendingDirectPartner.targetId}
          onOpenAuth={() => setAuthModal({ open: true, mode: "login" })}
          onUserUpdated={setUser}
          onBackToChat={leaveCommunityToChat}
        />
      )}

      {activeScreen === "referrals" && (
        <ReferralPage
          user={user}
          settings={overview.settings}
          backLabel="Back to Chat"
          onBack={leaveCommunityToChat}
          onOpenAuth={() => setAuthModal({ open: true, mode: "login" })}
        />
      )}

      {activeScreen === "wallet" && user && (
        <WalletPage
          user={user}
          settings={overview.settings}
          onUserUpdated={setUser}
          onOpenDashboard={() => handleNavigate("profile")}
          onOpenDeposit={openDepositPage}
          onOpenWithdraw={openWithdrawPage}
          onPlayNow={() => handleNavigate("home")}
        />
      )}

      {activeScreen === "wallet-deposit" && user && (
        <DepositPage
          user={user}
          settings={overview.settings}
          paymentGateways={overview.paymentGateways}
          onUserUpdated={setUser}
          onChatAgent={(type, id) => openDirectMessagePage(type, id)}
        />
      )}

      {activeScreen === "wallet-withdraw" && user && (
        <WithdrawPage
          user={user}
          settings={overview.settings}
          paymentGateways={overview.paymentGateways}
          onUserUpdated={setUser}
        />
      )}

      {activeScreen === "dashboard" && user && (
        <UserDashboard
          user={user}
          settings={overview.settings}
          lotteries={overview.lotteries}
          publishedResults={overview.results}
          requestedTab={dashboardTab}
          refreshKey={dashboardRefreshKey}
          newlyGeneratedTickets={newlyGeneratedTickets}
          onClearNewlyGeneratedTickets={() => setNewlyGeneratedTickets([])}
          onTabChange={(nextTab) => {
            setDashboardTab(nextTab);
            setActiveNav(nextTab === "wallet" ? "wallet" : "profile");
          }}
          onUserUpdated={setUser}
          onSelectLottery={(id) => openLotteryDetailsBySlugOrId(id)}
          onOpenDraws={(slugOrId) => openCampaignBySlugOrId(slugOrId)}
          onRefreshPublic={loadPublicOverview}
          onOpenDeposit={openDepositPage}
          onOpenWithdraw={openWithdrawPage}
          onOpenChat={() => handleNavigate("chat")}
          onOpenOtp={openOtpPage}
          onOpenVideoPromo={openVideoPromoPage}
          onOpenBlog={(postId) => {
            setSelectedBlogPostId(postId ?? null);
            pushRoute("blog", "home", "/blog");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onLogout={handleLogout}
        />
      )}

      {activeScreen === "profile-otp" && user && (
        <OtpSecurityPage
          user={user}
          onBackToProfile={backToProfileOverview}
        />
      )}

      {activeScreen === "profile-video-promo" && user && (
        <VideoPromotionPage
          user={user}
          settings={overview.settings}
          onBackToProfile={backToProfileOverview}
        />
      )}

      {activeScreen === "admin" &&
        user &&
        (user.role === "admin" || user.role === "moderator") && (
          <AdminDashboard
            currentUser={user}
            siteName={overview.settings.siteName}
            initialTab={adminInitialTab}
            onRefreshPublic={loadPublicOverview}
            onExitToSite={() => handleNavigate("home")}
            onOpenShop={() => openShopPage("home")}
            onLogout={handleLogout}
            onOpenInboxConversation={openAdminInboxChat}
            onOpenReferralUserDetails={openAdminReferralUserDetails}
            onOpenUserDetails={openAdminUserDetails}
            microTasksInitialSection={adminMicroTasksInitialSection}
            onOpenMicroTaskProofDetails={openAdminMicroTaskProofDetails}
            onOpenSmsStore={openAdminSmsStore}
            onOpenSupportRepPortal={() => {
              pushRoute("support-rep", "home", "/support/rep");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )}

      {activeScreen === "admin-inbox-chat" &&
        user &&
        (user.role === "admin" || user.role === "moderator") &&
        adminInboxTarget && (
          <AdminInboxChatPage
            currentAdmin={user}
            userId={adminInboxTarget.userId}
            conversationKey={adminInboxTarget.conversationKey}
            currencySymbol={overview.settings.currencySymbol}
            onBackToInbox={backToAdminInbox}
          />
        )}

      {activeScreen === "admin-referral-user" &&
        user &&
        (user.role === "admin" || user.role === "moderator") &&
        adminReferralUserId && (
          <AdminReferralUserDetailsPage
            userId={adminReferralUserId}
            currencySymbol={overview.settings.currencySymbol}
            onBack={backToAdminReferrals}
            onSelectUser={openAdminReferralUserDetails}
          />
        )}

      {activeScreen === "admin-user-details" &&
        user &&
        (user.role === "admin" || user.role === "moderator") &&
        adminUserDetailsId && (
          <AdminUserDetailsPage
            currentAdmin={user}
            userId={adminUserDetailsId}
            currencySymbol={overview.settings.currencySymbol}
            onBack={backToAdminUsers}
            onSelectUser={openAdminUserDetails}
            onOpenInboxChat={(uid) => openAdminInboxChat({ userId: uid })}
            onOpenReferralDetails={openAdminReferralUserDetails}
            onRefreshParent={loadPublicOverview}
          />
        )}

      {activeScreen === "admin-micro-task-proof" &&
        user &&
        (user.role === "admin" || user.role === "moderator") &&
        adminMicroTaskProofId && (
          <AdminMicroTaskProofDetailsPage
            currentAdmin={user}
            submissionId={adminMicroTaskProofId}
            currencySymbol={overview.settings.currencySymbol}
            onBack={backToAdminMicroTasks}
            onSelectSubmission={openAdminMicroTaskProofDetails}
            onOpenUserDetails={openAdminUserDetails}
            onOpenInboxChat={(uid) => openAdminInboxChat({ userId: uid })}
            onRefreshParent={loadPublicOverview}
          />
        )}

      {activeScreen === "admin-sms-store" &&
        user &&
        (user.role === "admin" || user.role === "moderator") && (
          <AdminSmsStorePage onBack={backToAdminSmsForwarder} />
        )}

      {activeScreen === "agent" &&
        user &&
        (user.role === "agent" || user.role === "sub_agent") && (
          <AgentDashboard
            currentUser={user}
            siteName={overview.settings.siteName}
            onUserUpdated={setUser}
            onExitToSite={() => handleNavigate("home")}
            onOpenShop={() => openShopPage("home")}
            onOpenShopProduct={(productId) => openShopProductPage(productId)}
            onLogout={handleLogout}
          />
        )}

      {activeScreen === "support-rep" && (
        <RepresentativePortalPage
          siteName={overview.settings.siteName}
          currencySymbol={overview.settings.currencySymbol}
          onExitToSite={() => handleNavigate("home")}
        />
      )}

      {activeScreen === "install" && (
        <InstallerPage
          onInstalledSuccess={(adminUser) => {
            setUser(adminUser);
            void loadPublicOverview();
          }}
          onGoHome={() => {
            pushRoute("home", "home", "/", { replace: true });
            void loadPublicOverview();
          }}
          onGoAdmin={() => {
            if (user && (user.role === "admin" || user.role === "moderator")) {
              pushRoute("admin", "admin", "/admin", { replace: true });
            } else {
              pushRoute("home", "home", "/", { replace: true });
              setAuthModal({ open: true, mode: "login" });
            }
          }}
        />
      )}
        </Suspense>
      )}

      <Suspense fallback={null}>
      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        initialRegisterMethod={authModal.registerMethod}
        lockedReferralCode={authModal.lockedReferralCode}
        siteName={overview.settings.siteName}
        signupBonusEnabled={overview.settings.signupBonusEnabled}
        signupBonus={overview.settings.signupBonus}
        currencySymbol={overview.settings.currencySymbol}
        securityFlags={overview.settings.securityFlags}
        referralFlags={overview.settings.referralFlags}
        onClose={() => {
          setPendingNavTarget(null);
          setPendingShopCheckoutAuth(false);
          setAuthModal((prev) => ({
            ...prev,
            open: false,
            registerMethod: undefined,
            lockedReferralCode: undefined,
          }));
        }}
        onAuthenticated={(loggedUser) => {
          setUser(loggedUser);
          const pending = pendingNavTarget;
          const wasShopCheckout = pendingShopCheckoutAuth;
          setPendingNavTarget(null);
          setPendingShopCheckoutAuth(false);

          // If visitor logged in or signed up during Shop checkout, keep them on Shop / Product / Checkout & resume immediately
          if (
            wasShopCheckout ||
            activeScreen === "shop" ||
            activeScreen === "shop-product" ||
            activeScreen === "shop-checkout"
          ) {
            if (wasShopCheckout) {
              setShopCheckoutResumeTick((t) => t + 1);
            }
            return;
          }

          // Admin / Moderator accounts always enter the separate standalone Admin Panel on login
          if (loggedUser.role === "admin" || loggedUser.role === "moderator") {
            pushRoute("admin", "admin", "/admin");
            window.scrollTo({ top: 0, behavior: "auto" });
            return;
          }
          // Agent / Sub-Agent accounts always enter the separate standalone Agent Dashboard on login
          if (loggedUser.role === "agent" || loggedUser.role === "sub_agent") {
            pushRoute("agent", "agent", "/agent");
            window.scrollTo({ top: 0, behavior: "auto" });
            return;
          }
          if (pending === "wallet") {
            pushRoute("wallet", "wallet", "/wallet");
          } else if (pending === "profile") {
            pushRoute("dashboard", "profile", dashboardTab === "tickets" ? "/my-lottery" : "/profile");
          } else if (
            activeScreen !== "campaign" &&
            activeScreen !== "lottery-details" &&
            activeScreen !== "lucky-wheel" &&
            activeScreen !== "daily-task" &&
            activeScreen !== "wallet" &&
            activeScreen !== "chat" &&
            activeScreen !== "chat-community" &&
            activeScreen !== "chat-direct" &&
            activeScreen !== "referrals"
          ) {
            setDashboardTab("overview");
            pushRoute("dashboard", "profile", "/profile");
          }
        }}
      />

      <LotteryOneMinuteAlertHost
        warning={oneMinuteWarning}
        onDismiss={() => setOneMinuteWarning(null)}
        onOpenLottery={(slugOrId) => openLotteryDetailsBySlugOrId(slugOrId)}
      />

      <LiveDrawOverlay
        countdown={liveDrawCountdown}
        completed={liveDrawCompleted}
        currentUser={user}
        onClose={() => {
          setLiveDrawCountdown(null);
          setLiveDrawCompleted(null);
        }}
        onViewLotteryDetails={(slugOrId) => {
          setLiveDrawCountdown(null);
          setLiveDrawCompleted(null);
          openLotteryDetailsBySlugOrId(slugOrId);
        }}
      />

      <RefundNoticeModal
        notice={refundNoticeQueue[0] || null}
        onClose={() => {
          setRefundNoticeQueue((prev) => prev.slice(1));
        }}
        onOpenNotifications={() => {
          setRefundNoticeQueue((prev) => prev.slice(1));
          setDashboardTab("notifications");
          pushRoute("dashboard", "profile", "/profile");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <EventPopupModal
        open={
          popupEventOpen &&
          !isSeparateAdmin &&
          !isSeparateAgent &&
          !isSeparateSupportRep &&
          !isSeparateInstaller &&
          !isFullScreenAdminInbox &&
          !isFullScreenShop
        }
        config={activePopupConfig}
        siteName={overview.settings.siteName}
        onCancel={handleDismissPopupEvent}
        onAction={handlePopupEventAction}
      />

      {!isSeparateAdmin &&
        !isSeparateAgent &&
        !isSeparateSupportRep &&
        !isSeparateInstaller &&
        !isFullScreenAdminInbox && (
          <CustomerSupportWidget user={user} siteName={overview.settings.siteName} />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </MotionConfig>
  );
}
