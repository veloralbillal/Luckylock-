import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Image as ImageIcon,
  Inbox,
  Layers,
  Mail,
  MessageSquare,
  Package,
  PackagePlus,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import heroBagImg from "../../assets/images/shop_studio_hero_bag_1795854669187.jpg";
import kpiCatalogImg from "../../assets/images/kpi_catalog_bag_1795854670742.jpg";
import kpiSubmissionsImg from "../../assets/images/kpi_submissions_doc_1795854670743.jpg";
import kpiPendingImg from "../../assets/images/kpi_pending_clock_1795854670879.jpg";
import kpiLiveImg from "../../assets/images/kpi_live_rocket_1795854670896.jpg";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import {
  getDeliveryModeLabel,
  getFulfillmentStatusLabel,
  getShopCategoryLabel,
  getShopProductImage,
  resolveDeliveryMode,
  resolveShopCategory,
} from "../../lib/shopMedia";
import type {
  AgentShopProductsResponse,
  PublicUser,
  ShopCategory,
  ShopFulfillmentStatus,
  ShopItem,
  ShopOrderRecord,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

interface AgentShopPanelWorkspaceProps {
  currencySymbol: string;
  isMasterAgent: boolean;
  currentUser: PublicUser;
  initialView?: "add" | "manage" | "orders";
  onOpenShop?: () => void;
  onOpenShopProduct?: (productId: string) => void;
  onPendingCountChange?: (pendingCount: number) => void;
  onOrdersPendingCountChange?: (pendingOrdersCount: number) => void;
}

const CATEGORY_CARDS: Array<{
  id: ShopCategory;
  label: string;
  workflow: string;
  defaultImageKey: string;
  titlePlaceholder: string;
  badgePlaceholder: string;
}> = [
  {
    id: "digital",
    label: "Digital Product",
    workflow: "Attach digital file / license key — auto-emails buyer after Admin approval & payment",
    defaultImageKey: "digital",
    titlePlaceholder: "e.g. Premium UI Design Kit + PDF Guide",
    badgePlaceholder: "Digital · Auto Email",
  },
  {
    id: "physical",
    label: "Physical Product",
    workflow: "Physical item with shipping & courier tracking updates",
    defaultImageKey: "physical",
    titlePlaceholder: "e.g. Tournament Rosewood Carrom Board",
    badgePlaceholder: "Physical · Courier",
  },
  {
    id: "smm",
    label: "SMM Service",
    workflow: "Buyer sends target channel/post URL — manual fulfillment tracking",
    defaultImageKey: "smm",
    titlePlaceholder: "e.g. YouTube 4,000 Watch Hours Boost",
    badgePlaceholder: "SMM · Manual Status",
  },
  {
    id: "cyber_pack",
    label: "Cyber Pack",
    workflow: "Carrom / Free Fire / PUBG pack — delivered via Notification, Shop Inbox & Email",
    defaultImageKey: "cyber_freefire",
    titlePlaceholder: "e.g. Free Fire 2,180 Diamonds Cyber Pack",
    badgePlaceholder: "Cyber Pack · Free Fire",
  },
  {
    id: "on_demand",
    label: "On-Demand",
    workflow: "Custom service brief — reviewed & delivered upon Admin fulfillment",
    defaultImageKey: "digital",
    titlePlaceholder: "e.g. Custom Brand Logo & Banner Kit",
    badgePlaceholder: "On-Demand · Custom",
  },
];

const STUDIO_IMAGE_PRESETS = [
  { key: "digital", label: "Digital Studio" },
  { key: "physical", label: "Physical Hardware" },
  { key: "smm", label: "SMM Growth" },
  { key: "cyber_carrom", label: "Cyber Carrom" },
  { key: "cyber_freefire", label: "Cyber Free Fire" },
];

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

const PHYSICAL_STATUS_OPTIONS: Array<{ value: ShopFulfillmentStatus; label: string }> = [
  { value: "pending_admin", label: "Pending Review" },
  { value: "confirmed", label: "Order Confirmed" },
  { value: "packed", label: "Packed & Ready" },
  { value: "shipped", label: "Shipped via Courier" },
  { value: "out_for_delivery", label: "Out for Delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const SMM_STATUS_OPTIONS: Array<{ value: ShopFulfillmentStatus; label: string }> = [
  { value: "pending_admin", label: "Pending Review" },
  { value: "processing", label: "In Progress" },
  { value: "partial", label: "Partially Completed" },
  { value: "delivered", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const GENERAL_STATUS_OPTIONS: Array<{ value: ShopFulfillmentStatus; label: string }> = [
  { value: "pending_admin", label: "Pending Approval" },
  { value: "confirmed", label: "Approved / Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "delivered", label: "Approved & Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

function getStatusOptionsForCategory(cat: ShopCategory) {
  if (cat === "physical") return PHYSICAL_STATUS_OPTIONS;
  if (cat === "smm") return SMM_STATUS_OPTIONS;
  return GENERAL_STATUS_OPTIONS;
}

export function AgentShopPanelWorkspace({
  currencySymbol,
  isMasterAgent,
  currentUser,
  initialView = "manage",
  onOpenShop,
  onOpenShopProduct,
  onPendingCountChange,
  onOrdersPendingCountChange,
}: AgentShopPanelWorkspaceProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<AgentShopProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeView, setActiveView] = useState<"add" | "manage" | "orders">(initialView);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  // Product Form / Customization state
  const [editingProduct, setEditingProduct] = useState<ShopItem | null>(null);
  const [category, setCategory] = useState<ShopCategory>("digital");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [badgeText, setBadgeText] = useState("");
  const [imageKey, setImageKey] = useState("digital");
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customImageCleared, setCustomImageCleared] = useState(false);

  const [autoDeliveryTemplate, setAutoDeliveryTemplate] = useState("");
  const [digitalDownloadUrl, setDigitalDownloadUrl] = useState("");
  const [sellerNotes, setSellerNotes] = useState("");
  const [digitalFile, setDigitalFile] = useState<{
    fileName: string;
    mimeType: string;
    size: number;
    base64Data: string;
  } | null>(null);

  // Manage filter state
  const [statusFilter, setStatusFilter] = useState<
    "all" | "mine" | "pending_approval" | "approved" | "rejected"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ShopCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [inspectProduct, setInspectProduct] = useState<ShopItem | null>(null);

  // Desk Orders Approval & Fulfillment state
  const [orderFilter, setOrderFilter] = useState<"all" | "pending" | "completed" | "cancelled">(
    "all"
  );
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [deliveryDrafts, setDeliveryDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, ShopFulfillmentStatus>>({});
  const [channelPrefs, setChannelPrefs] = useState<
    Record<string, { email: boolean; shopInbox: boolean; notification: boolean }>
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const sym = data?.currencySymbol || currencySymbol || "৳";
  const activeCatMeta =
    CATEGORY_CARDS.find((c) => c.id === category) || CATEGORY_CARDS[0];

  const loadShopData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<AgentShopProductsResponse>("/api/agent/shop/products");
        setData(res);
        onPendingCountChange?.(res.summary.pendingApproval || 0);
        const computedPendingOrders =
          res.summary.pendingOrders ??
          (res.orders || []).filter(
            (o) =>
              o.fulfillmentStatus !== "delivered" &&
              o.fulfillmentStatus !== "auto_delivered" &&
              o.fulfillmentStatus !== "cancelled"
          ).length;
        onOrdersPendingCountChange?.(computedPendingOrders);
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Could not load Shop Panel.",
            "error"
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [onOrdersPendingCountChange, onPendingCountChange, showToast]
  );

  useEffect(() => {
    void loadShopData(false);
  }, [loadShopData]);

  useRealtimeEvents(
    ["shop:catalog_updated", "shop:orders_updated", "ws:reconnected"],
    () => {
      void loadShopData(true);
    }
  );

  const resetForm = useCallback(() => {
    setEditingProduct(null);
    setCategory("digital");
    setTitle("");
    setDescription("");
    setPrice("");
    setStock("");
    setBadgeText("");
    setImageKey("digital");
    setCustomImageUrl(null);
    setCustomImageCleared(false);
    setAutoDeliveryTemplate("");
    setDigitalDownloadUrl("");
    setSellerNotes("");
    setDigitalFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (coverInputRef.current) coverInputRef.current.value = "";
  }, []);

  const startCustomizeProduct = (item: ShopItem) => {
    const resolvedCat = resolveShopCategory(item);
    setEditingProduct(item);
    setCategory(resolvedCat);
    setTitle(item.title || "");
    setDescription(item.description || "");
    setPrice(String(item.price ?? ""));
    setStock(item.stock !== undefined && item.stock !== null ? String(item.stock) : "");
    setBadgeText(item.badgeText || "");
    setImageKey(item.imageKey || resolvedCat);
    setCustomImageUrl(item.customImageUrl || null);
    setCustomImageCleared(false);
    setAutoDeliveryTemplate(item.autoDeliveryTemplate || "");
    setDigitalDownloadUrl(item.digitalDownloadUrl || "");
    setSellerNotes(item.sellerNotes || "");
    setDigitalFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (coverInputRef.current) coverInputRef.current.value = "";
    setActiveView("add");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectCategory = (nextCat: ShopCategory) => {
    setCategory(nextCat);
    const meta = CATEGORY_CARDS.find((c) => c.id === nextCat);
    if (meta && !customImageUrl) {
      setImageKey(meta.defaultImageKey);
    }
  };

  const handleDigitalFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast("Digital file must be 5 MB or smaller.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        showToast("Could not read selected file.", "error");
        return;
      }
      setDigitalFile({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        base64Data: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCoverImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (JPG, PNG, WebP).", "error");
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("Product cover image must be under 10 MB.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (result.startsWith("data:image/")) {
        setCustomImageUrl(result);
        setCustomImageCleared(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      showToast("Product title must be at least 3 characters.", "error");
      return;
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      showToast("Enter a valid positive product price.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        category,
        title: title.trim(),
        description: description.trim(),
        price: numericPrice,
        stock: stock.trim() ? Number(stock) : null,
        badgeText: badgeText.trim(),
        imageKey,
        autoDeliveryTemplate: category === "digital" ? autoDeliveryTemplate.trim() : "",
        digitalDownloadUrl: category === "digital" ? digitalDownloadUrl.trim() : "",
        sellerNotes: sellerNotes.trim(),
        digitalFile:
          category === "digital" && digitalFile
            ? {
                fileName: digitalFile.fileName,
                mimeType: digitalFile.mimeType,
                base64Data: digitalFile.base64Data,
              }
            : null,
      };

      if (customImageUrl) {
        payload.customImageUrl = customImageUrl;
      } else if (editingProduct && customImageCleared) {
        payload.customImageUrl = "";
      }

      if (editingProduct) {
        const res = await apiRequest<{ success: boolean; message: string; product: ShopItem }>(
          `/api/agent/shop/products/${encodeURIComponent(editingProduct.id)}`,
          {
            method: "PUT",
            body: payload,
          }
        );
        showToast(res.message, "success");
      } else {
        const res = await apiRequest<{ success: boolean; message: string; product: ShopItem }>(
          "/api/agent/shop/products",
          {
            method: "POST",
            body: payload,
          }
        );
        showToast(res.message, "success");
      }

      resetForm();
      await loadShopData(true);
      setActiveView("manage");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not submit product to Admin.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubmission = async (item: ShopItem) => {
    setBusyProductId(item.id);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/agent/shop/products/${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      showToast(res.message, "info");
      if (editingProduct?.id === item.id) resetForm();
      if (inspectProduct?.id === item.id) setInspectProduct(null);
      await loadShopData(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not remove product.", "error");
    } finally {
      setBusyProductId(null);
    }
  };

  const getChannels = (orderId: string) =>
    channelPrefs[orderId] || { email: true, shopInbox: true, notification: true };

  const toggleChannel = (
    orderId: string,
    key: "email" | "shopInbox" | "notification"
  ) => {
    setChannelPrefs((prev) => {
      const cur = prev[orderId] || { email: true, shopInbox: true, notification: true };
      return {
        ...prev,
        [orderId]: { ...cur, [key]: !cur[key] },
      };
    });
  };

  const handleOrderAction = async (
    order: ShopOrderRecord,
    action: "approve_payment" | "set_status" | "send_update" | "deliver" | "cancel",
    explicitStatus?: ShopFulfillmentStatus
  ) => {
    const deliveredContent = (deliveryDrafts[order.id] || "").trim();
    const channels = getChannels(order.id);

    if (action === "send_update" && !deliveredContent) {
      showToast("Enter the update message to send to the buyer.", "error");
      return;
    }

    setBusyOrderId(order.id);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(
        `/api/agent/shop/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PUT",
          body: {
            action,
            status: explicitStatus || statusDrafts[order.id] || order.fulfillmentStatus,
            deliveredContent:
              deliveredContent ||
              (action === "deliver" ? "Approved & delivered by Agent Desk." : ""),
            adminNote: deliveredContent || undefined,
            notifyEmail: channels.email,
            notifyShopInbox: channels.shopInbox,
            notifyUserAlert: channels.notification,
          },
        }
      );
      showToast(res.message, action === "cancel" ? "info" : "success");
      setDeliveryDrafts((prev) => ({ ...prev, [order.id]: "" }));
      await loadShopData(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not process order.", "error");
    } finally {
      setBusyOrderId(null);
    }
  };

  const products = data?.products || [];
  const orders = data?.orders || [];
  const summary = data?.summary;

  const orderCounts = useMemo(() => {
    const pending = orders.filter(
      (o) =>
        o.fulfillmentStatus !== "delivered" &&
        o.fulfillmentStatus !== "auto_delivered" &&
        o.fulfillmentStatus !== "cancelled"
    ).length;
    const completed = orders.filter(
      (o) => o.fulfillmentStatus === "delivered" || o.fulfillmentStatus === "auto_delivered"
    ).length;
    const cancelled = orders.filter((o) => o.fulfillmentStatus === "cancelled").length;
    return { all: orders.length, pending, completed, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearchQuery.trim().toLowerCase();
    return orders.filter((ord) => {
      const status = ord.fulfillmentStatus || "pending_admin";
      if (orderFilter === "pending") {
        if (status === "delivered" || status === "auto_delivered" || status === "cancelled") {
          return false;
        }
      } else if (orderFilter === "completed") {
        if (status !== "delivered" && status !== "auto_delivered") return false;
      } else if (orderFilter === "cancelled") {
        if (status !== "cancelled") return false;
      }
      if (!q) return true;
      return (
        ord.id.toLowerCase().includes(q) ||
        ord.itemTitle.toLowerCase().includes(q) ||
        ord.username.toLowerCase().includes(q) ||
        (ord.customerEmail || "").toLowerCase().includes(q) ||
        (ord.trxId || "").toLowerCase().includes(q) ||
        (ord.sellerUsername || "").toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearchQuery]);

  const isOwnSubmission = useCallback(
    (item: ShopItem) => {
      if (item.submittedByUserId && item.submittedByUserId === currentUser.id) return true;
      if (currentUser.agentId && item.agentId === currentUser.agentId && item.submittedByRole !== "admin") {
        return true;
      }
      return isMasterAgent && item.submittedByRole === "sub_agent" && item.submittedByUserId !== null;
    },
    [currentUser.agentId, currentUser.id, isMasterAgent]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const approval = item.approvalStatus || "approved";
      const cat = resolveShopCategory(item);
      if (statusFilter === "mine" && !isOwnSubmission(item)) return false;
      if (statusFilter === "pending_approval" && approval !== "pending_approval") return false;
      if (statusFilter === "approved" && approval !== "approved") return false;
      if (statusFilter === "rejected" && approval !== "rejected") return false;
      if (categoryFilter !== "all" && cat !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.submittedByUsername || "").toLowerCase().includes(q) ||
        (item.badgeText || "").toLowerCase().includes(q) ||
        (item.digitalFileName || "").toLowerCase().includes(q)
      );
    });
  }, [products, statusFilter, categoryFilter, searchQuery, isOwnSubmission]);

  return (
    <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#050821] via-[#070B2A] to-[#04071D] p-2.5 sm:p-5 lg:p-6 border border-indigo-500/25 shadow-[0_24px_64px_rgba(3,5,24,0.65)] space-y-4 sm:space-y-5">
      {/* Cosmic Shop Panel & Product Studio Hero */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0A0F3D] via-[#131352] to-[#1E1159] text-white border border-cyan-400/40 shadow-[0_0_36px_rgba(56,189,248,0.18)] p-3.5 sm:p-6 lg:p-7">
        {/* Ambient cosmic glow accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-violet-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-cyan-400/15 blur-3xl"
        />

        <div className="relative z-10 space-y-3.5 sm:space-y-4">
          {/* Top badge bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 border border-violet-300/40 px-3 py-1 sm:px-3.5 sm:py-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-white shadow-[0_4px_16px_rgba(124,58,237,0.45)] whitespace-nowrap">
              <Store className="w-3.5 h-3.5 text-amber-200 shrink-0" />
              {isMasterAgent ? "Agent Shop Panel" : "Sub-Agent Shop Panel"}
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/75 border border-emerald-400/45 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-emerald-200 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Full Product Customization
            </span>
          </div>

          {/* Hero Split Content: Headline + Copy left, 3D Shopping Bag right on both mobile & desktop */}
          <div className="flex items-start justify-between gap-3 sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2.5">
              <h2 className="text-[22px] sm:text-3xl lg:text-[34px] font-black tracking-tight leading-[1.12] text-white">
                Shop Panel &amp;{" "}
                <span className="text-[#FACC15] drop-shadow-[0_2px_12px_rgba(250,204,21,0.3)] block sm:inline">
                  Product Studio
                </span>
              </h2>
              <p className="text-[11.5px] sm:text-sm text-indigo-100/85 max-w-2xl leading-relaxed">
                Add new products or customize any existing catalog item with your own pricing,
                cover image, digital files &amp; notes. Every submission goes to{" "}
                <strong className="text-[#FACC15] font-bold">
                  Admin Panel → Product Manager
                </strong>{" "}
                for full-detail review before publishing live.
              </p>
            </div>

            {/* Hero 3D Shopping Bag Visual */}
            <div className="shrink-0">
              <div className="relative w-24 h-24 sm:w-40 sm:h-40 lg:w-44 lg:h-44 rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-300/35 bg-[#090D2E] shadow-[0_0_36px_rgba(124,58,237,0.45)]">
                <img
                  src={heroBagImg}
                  alt="Agent Shop Studio showcase"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#090D2E]/45 via-transparent to-amber-400/10"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons Row */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveView("add");
              }}
              className={`col-span-2 sm:col-span-1 min-h-[44px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                activeView === "add"
                  ? "bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] text-slate-950 shadow-[0_8px_24px_rgba(250,204,21,0.42)] ring-2 ring-amber-200/80"
                  : "bg-gradient-to-r from-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 shadow-[0_6px_18px_rgba(250,204,21,0.28)]"
              }`}
            >
              <PackagePlus className="w-4 h-4 shrink-0" />
              <span>{editingProduct ? "Customize Product" : "Add Product"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveView("manage")}
              className={`min-h-[44px] px-3 sm:px-5 rounded-full text-[11.5px] sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                activeView === "manage"
                  ? "bg-gradient-to-r from-indigo-500 to-blue-600 text-white border border-cyan-300/75 shadow-[0_8px_22px_rgba(59,130,246,0.38)]"
                  : "bg-gradient-to-r from-[#1A256E] to-[#263696] hover:from-[#21308A] hover:to-[#3045B8] text-white border border-indigo-400/45"
              }`}
            >
              <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-200 shrink-0" />
              <span>Manage Products ({products.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView("orders")}
              className={`min-h-[44px] px-3 sm:px-5 rounded-full text-[11.5px] sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                activeView === "orders"
                  ? "bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border border-fuchsia-300/75 shadow-[0_8px_22px_rgba(168,85,247,0.4)]"
                  : "bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] hover:brightness-110 text-white border border-purple-300/40"
              }`}
            >
              <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-100 shrink-0" />
              <span>
                Orders ({orderCounts.pending > 0 ? `${orderCounts.pending}/` : ""}
                {orders.length})
              </span>
            </button>

            <div className="col-span-2 sm:col-span-1 flex items-center gap-2">
              {onOpenShop && (
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-full bg-gradient-to-r from-[#059669] to-[#10B981] hover:brightness-110 border border-emerald-300/45 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_6px_18px_rgba(16,185,129,0.28)]"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Live Shop</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void loadShopData(false)}
                aria-label="Refresh Shop Studio"
                className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-[#0D1E63] hover:bg-[#162C85] border border-blue-400/45 text-sky-200 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Vibrant Cosmic 5-Card KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        {/* Card 1: Live Shop Catalog */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            setActiveView("manage");
          }}
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#231068] via-[#15124F] to-[#0D103D] border border-violet-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(76,29,149,0.28)] hover:border-violet-300/75 transition-all cursor-pointer"
        >
          <div className="relative z-10 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-500/30 border border-blue-300/40 flex items-center justify-center shrink-0">
                <Play className="w-3.5 h-3.5 text-sky-200 fill-sky-200" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-white leading-tight">
                Live Shop Catalog
              </span>
            </div>
            <div className="pr-11 sm:pr-14 space-y-1.5">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums leading-none">
                {summary?.totalCatalog ?? 0}
              </div>
              <span className="inline-flex w-fit items-center rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-semibold text-emerald-200 leading-tight">
                Customize any item
              </span>
            </div>
          </div>
          <img
            src={kpiCatalogImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute -right-1 -bottom-1 w-14 h-14 sm:w-20 sm:h-20 object-cover rounded-2xl opacity-80 mix-blend-lighten group-hover:scale-105 transition-transform"
          />
        </button>

        {/* Card 2: Desk Submissions */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("mine");
            setActiveView("manage");
          }}
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B2373] via-[#091952] to-[#07113A] border border-sky-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(14,116,144,0.24)] hover:border-cyan-300/75 transition-all cursor-pointer"
        >
          <div className="relative z-10 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-cyan-500/25 border border-cyan-300/40 flex items-center justify-center shrink-0">
                <FileText className="w-3.5 h-3.5 text-cyan-200" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-white leading-tight">
                Desk Submissions
              </span>
            </div>
            <div className="pr-11 sm:pr-14 space-y-1.5">
              <div className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums leading-none">
                {summary?.myTotal ?? 0}
              </div>
              <span className="inline-flex w-fit items-center rounded-full bg-teal-500/20 border border-teal-400/40 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-semibold text-teal-200 leading-tight">
                Added or customized
              </span>
            </div>
          </div>
          <img
            src={kpiSubmissionsImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute -right-1 -bottom-1 w-14 h-14 sm:w-20 sm:h-20 object-cover rounded-2xl opacity-85 mix-blend-lighten group-hover:scale-105 transition-transform"
          />
        </button>

        {/* Card 3: Pending Admin Approval */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("pending_approval");
            setActiveView("manage");
          }}
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#400B68] via-[#270A4D] to-[#130936] border border-fuchsia-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(162,28,175,0.24)] hover:border-fuchsia-300/75 transition-all cursor-pointer"
        >
          <div className="relative z-10 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-500/25 border border-amber-300/45 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-white leading-tight">
                Pending Approval
              </span>
            </div>
            <div className="pr-11 sm:pr-14 space-y-1.5">
              <div className="text-2xl sm:text-3xl font-black text-[#FACC15] font-mono tabular-nums leading-none">
                {summary?.pendingApproval ?? 0}
              </div>
              <span className="inline-flex w-fit items-center rounded-full bg-amber-500/20 border border-amber-300/40 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-semibold text-amber-200 leading-tight">
                In Admin queue
              </span>
            </div>
          </div>
          <img
            src={kpiPendingImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute -right-1 -bottom-1 w-14 h-14 sm:w-20 sm:h-20 object-cover rounded-2xl opacity-80 mix-blend-lighten group-hover:scale-105 transition-transform"
          />
        </button>

        {/* Card 4: Approved & Live */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("approved");
            setActiveView("manage");
          }}
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#054450] via-[#042B3A] to-[#06182D] border border-emerald-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(16,185,129,0.22)] hover:border-emerald-300/75 transition-all cursor-pointer"
        >
          <div className="relative z-10 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-500/30 border border-emerald-300/45 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-white leading-tight">
                Approved &amp; Live
              </span>
            </div>
            <div className="pr-11 sm:pr-14 space-y-1.5">
              <div className="text-2xl sm:text-3xl font-black text-emerald-300 font-mono tabular-nums leading-none">
                {summary?.approved ?? 0}
              </div>
              <span className="inline-flex w-fit items-center rounded-full bg-emerald-500/25 border border-emerald-300/40 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-semibold text-emerald-100 leading-tight">
                Visible on Shop
              </span>
            </div>
          </div>
          <img
            src={kpiLiveImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute -right-1 -bottom-1 w-14 h-14 sm:w-20 sm:h-20 object-cover rounded-2xl opacity-85 mix-blend-lighten group-hover:scale-105 transition-transform"
          />
        </button>

        {/* Card 5: Rejected / Needs Edit */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("rejected");
            setActiveView("manage");
          }}
          className="group col-span-2 lg:col-span-1 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#470E39] via-[#270C3A] to-[#11092B] border border-rose-400/40 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(244,63,94,0.2)] hover:border-rose-300/75 transition-all cursor-pointer"
        >
          <div className="relative z-10 flex lg:flex-col items-center lg:items-start justify-between h-full gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-rose-500/25 border border-rose-300/45 flex items-center justify-center shrink-0">
                <XCircle className="w-3.5 h-3.5 text-rose-300" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] sm:text-xs font-bold text-white leading-tight block">
                  Rejected / Needs Edit
                </span>
                <span className="lg:hidden text-[10px] text-rose-200/80">
                  Can be edited &amp; resent
                </span>
              </div>
            </div>
            <div className="flex lg:flex-col items-center lg:items-start gap-2.5 lg:gap-1.5 shrink-0 lg:pr-12">
              <div className="text-2xl sm:text-3xl font-black text-rose-300 font-mono tabular-nums leading-none">
                {summary?.rejected ?? 0}
              </div>
              <span className="hidden lg:inline-flex w-fit items-center rounded-full bg-rose-500/20 border border-rose-300/35 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                Edit &amp; resend
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="hidden lg:flex pointer-events-none absolute -right-2 -bottom-2 w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-400/25 items-center justify-center rotate-12 opacity-75 group-hover:scale-105 transition-transform"
          >
            <Pencil className="w-7 h-7 text-rose-300" />
          </div>
        </button>
      </section>

      {/* ==================== ADD / CUSTOMIZE PRODUCT TAB ==================== */}
      {activeView === "add" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
          <form
            onSubmit={handleSubmit}
            className="xl:col-span-8 rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-gradient-to-b from-[#0D1342] to-[#080C2D] p-3.5 sm:p-6 shadow-[0_18px_44px_rgba(4,7,32,0.55)] text-slate-100 space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-400/20 pb-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FACC15] to-[#F59E0B] text-slate-950 flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(250,204,21,0.3)]">
                  <PackagePlus className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    {editingProduct
                      ? `Customize Product: ${editingProduct.title}`
                      : "Add New Shop Product"}
                  </h3>
                  <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                    {editingProduct
                      ? editingProduct.submittedByUserId === currentUser.id
                        ? "Editing your desk submission. Saving sends updated full details to Admin Product Manager for approval."
                        : "Customizing an existing catalog item creates your own customized product submission for Admin approval."
                      : "Configure full product specs below. Direct storefront publishing is locked — Admin Product Manager must approve first."}
                  </p>
                </div>
              </div>
              {editingProduct && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[38px] px-3.5 rounded-xl border border-indigo-400/35 bg-indigo-950/70 hover:bg-indigo-900/70 text-xs font-bold text-indigo-100 shrink-0 cursor-pointer transition-colors"
                >
                  Cancel Customization
                </button>
              )}
            </div>

            {/* Step 1: Category Selector */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#FACC15] flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                1. Choose Category
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {CATEGORY_CARDS.map((card) => {
                  const active = category === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleSelectCategory(card.id)}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? "bg-gradient-to-br from-[#FDE047] via-[#FACC15] to-[#F59E0B] border-amber-200 text-slate-950 shadow-[0_6px_20px_rgba(250,204,21,0.35)]"
                          : "bg-[#10184D]/85 border-indigo-400/25 text-indigo-100 hover:border-cyan-400/55 hover:bg-[#162163]"
                      }`}
                    >
                      <p className="text-xs font-extrabold leading-tight">{card.label}</p>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-sky-100/90 bg-indigo-950/80 border border-indigo-400/30 rounded-2xl px-4 py-2.5 leading-relaxed">
                <strong className="text-[#FACC15]">{activeCatMeta.label} Workflow:</strong>{" "}
                {activeCatMeta.workflow}
              </p>
            </div>

            {/* Step 2: Product Details */}
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-indigo-100">2. Product Title</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={activeCatMeta.titlePlaceholder}
                  className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-indigo-100">Price ({sym})</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="490"
                    className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm font-mono tabular-nums text-[#FACC15] placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-indigo-100">Stock (Optional)</label>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm font-mono tabular-nums text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-indigo-100">Badge / Sub-label</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder={activeCatMeta.badgePlaceholder}
                    className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-indigo-100">
                  Full Product Description
                </label>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe deliverables, features, delivery speed, or buyer instructions in full detail..."
                  className="w-full rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
                />
              </div>
            </div>

            {/* Step 3: Digital File & Auto-Delivery Config */}
            {category === "digital" && (
              <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/55 to-teal-950/40 p-4 space-y-3.5">
                <div>
                  <h4 className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Digital File &amp; Auto-Delivery Customization
                  </h4>
                  <p className="text-[11px] text-emerald-100/80 mt-0.5">
                    Attach a downloadable file (PDF, ZIP, TXT, Asset — max 5 MB) or cloud link.
                    Admin will inspect this attachment during product approval.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleDigitalFileSelect}
                    className="hidden"
                  />
                  {digitalFile ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-[#041D1D] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {digitalFile.fileName}
                        </p>
                        <p className="text-[11px] text-emerald-300 font-mono tabular-nums">
                          {formatFileSize(digitalFile.size)} · Ready for upload
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDigitalFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        aria-label="Remove digital file"
                        className="min-h-[34px] min-w-[34px] rounded-lg border border-emerald-400/30 bg-white/5 hover:bg-rose-500/20 hover:text-rose-200 text-slate-200 inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {editingProduct?.digitalFileName && (
                        <p className="text-[11px] font-medium text-emerald-200 bg-[#041D1D]/90 border border-emerald-400/35 rounded-xl px-3 py-2">
                          Current file attached: <strong>{editingProduct.digitalFileName}</strong>{" "}
                          {editingProduct.digitalFileSize
                            ? `(${formatFileSize(editingProduct.digitalFileSize)})`
                            : ""}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full min-h-[44px] rounded-xl border border-dashed border-emerald-400/60 bg-[#051F24]/75 hover:bg-emerald-900/45 text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <FileUp className="w-4 h-4 text-emerald-300" />
                        {editingProduct?.digitalFileName
                          ? "Replace Digital File (Max 5 MB)"
                          : "Upload Digital File (PDF / ZIP / TXT / Asset)"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-emerald-100">
                      Auto-Email Key Template (Optional)
                    </label>
                    <input
                      type="text"
                      value={autoDeliveryTemplate}
                      onChange={(e) => setAutoDeliveryTemplate(e.target.value)}
                      placeholder="LICENSE-{{CODE}} · Lifetime Access"
                      className="w-full min-h-[40px] rounded-xl border border-emerald-400/30 bg-[#050922] px-3 text-xs font-mono text-white placeholder:text-slate-400 focus:border-emerald-300 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-emerald-100">
                      External Cloud Download URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={digitalDownloadUrl}
                      onChange={(e) => setDigitalDownloadUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full min-h-[40px] rounded-xl border border-emerald-400/30 bg-[#050922] px-3 text-xs text-white placeholder:text-slate-400 focus:border-emerald-300 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Cover Image Customization */}
            <div className="space-y-2.5 pt-2 border-t border-indigo-400/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-indigo-100">
                  3. Product Cover Image &amp; Studio Preset
                </label>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverImageSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="min-h-[34px] px-3 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-xs font-bold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload Cover Image (Max 10 MB)
                </button>
              </div>

              {customImageUrl ? (
                <div className="flex items-center gap-3 rounded-2xl border border-indigo-400/35 bg-[#050922] p-3">
                  <img
                    src={customImageUrl}
                    alt="Product cover preview"
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-xl object-cover border border-indigo-400/35 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white">Custom cover photo ready</p>
                    <p className="text-[11px] text-indigo-200/75">
                      Sent with full details to Admin Product Manager
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomImageUrl(null);
                      setCustomImageCleared(true);
                      if (coverInputRef.current) coverInputRef.current.value = "";
                    }}
                    className="min-h-[34px] px-3 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-200 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {STUDIO_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setImageKey(preset.key)}
                      className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                        imageKey === preset.key
                          ? "bg-gradient-to-r from-violet-600 to-indigo-600 border-cyan-300/65 text-white shadow-[0_4px_14px_rgba(99,102,241,0.4)]"
                          : "bg-[#10184D]/80 border-indigo-400/25 text-indigo-200 hover:border-cyan-400/45 hover:text-white"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Seller Notes for Admin Reviewer */}
            <div className="space-y-1.5 pt-2 border-t border-indigo-400/20">
              <label className="text-xs font-bold text-indigo-100">
                4. Seller / Customization Notes for Admin (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={sellerNotes}
                onChange={(e) => setSellerNotes(e.target.value)}
                placeholder="Add notes for Admin Product Manager (e.g. supplier source, special bundle terms, custom price breakdown)..."
                className="w-full rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
              />
            </div>

            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
              <AlertCircle className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#FACC15]">Admin Approval Required Before Publishing</p>
                <p className="text-[11px] text-amber-100/85 mt-0.5 leading-relaxed">
                  Submitting from {isMasterAgent ? "Agent" : "Sub-Agent"} Shop Panel does not
                  publish directly to the public Shop. Your complete product details are routed to{" "}
                  <strong className="text-white">Admin Panel → Product Manager</strong> for review
                  &amp; approval.
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_10px_28px_rgba(250,204,21,0.34)] disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {submitting
                ? "Sending to Admin Product Manager..."
                : editingProduct
                ? "Submit Customized Product for Admin Approval"
                : `Submit ${activeCatMeta.label} for Admin Approval`}
            </button>
          </form>

          {/* Live Cosmic Storefront Card Preview */}
          <aside className="xl:col-span-4 rounded-2xl sm:rounded-3xl border border-cyan-400/35 bg-gradient-to-b from-[#0D1342] to-[#080C2D] p-3.5 sm:p-5 space-y-4 shadow-[0_18px_44px_rgba(4,7,32,0.55)] text-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">Storefront Card Preview</h3>
              <span className="text-[11px] font-bold text-amber-200 bg-amber-500/20 border border-amber-300/40 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                Pending Admin Approval
              </span>
            </div>

            <div className="rounded-2xl border border-indigo-400/35 overflow-hidden bg-[#060926] shadow-lg">
              <div className="aspect-[16/10] bg-[#0B113B] relative overflow-hidden">
                <img
                  src={getShopProductImage({
                    id: editingProduct?.id || "preview",
                    kind: "product",
                    category,
                    imageKey,
                    customImageUrl,
                    spinsGranted: 0,
                  })}
                  alt={title || "Product preview"}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-emerald-300">
                    {badgeText.trim() || activeCatMeta.badgePlaceholder}
                  </span>
                  <span className="font-mono text-indigo-200/80">
                    {stock.trim() ? `Stock: ${stock}` : "Unlimited"}
                  </span>
                </div>
                <p className="text-sm font-extrabold text-white leading-snug">
                  {title.trim() || "Your Product Title"}
                </p>
                <p className="text-xs text-indigo-100/75 line-clamp-3 leading-relaxed">
                  {description.trim() ||
                    "Product description and buyer deliverables will appear here."}
                </p>
                <div className="pt-2.5 border-t border-indigo-400/20 flex items-center justify-between">
                  <span className="font-mono text-lg font-black text-[#FACC15] tabular-nums">
                    {price && Number(price) > 0 ? formatTaka(Number(price), sym) : `${sym}0`}
                  </span>
                  <span className="text-[11px] font-mono text-indigo-300/80">
                    by @{currentUser.username}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#050922] border border-indigo-400/25 p-4 space-y-2 text-xs text-indigo-100/85">
              <p className="font-extrabold text-[#FACC15]">What Admin Sees in Product Manager:</p>
              <ul className="space-y-1.5 text-[11px] list-disc pl-4 text-indigo-100/80">
                <li>Submitter identity (@{currentUser.username}) &amp; role tier</li>
                <li>Full description, price, stock, badge &amp; cover image</li>
                <li>Digital file attachment, key template &amp; download URL</li>
                <li>Your seller / customization notes</li>
              </ul>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== MANAGE PRODUCTS TAB ==================== */}
      {activeView === "manage" && (
        <section className="rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-[#060926] overflow-hidden shadow-[0_18px_44px_rgba(4,7,32,0.45)]">
          <div className="p-3.5 sm:p-5 border-b border-indigo-400/20 bg-gradient-to-r from-[#0C1240] via-[#131756] to-[#1A1250] text-white space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#FACC15] shrink-0" />
                  <span>All Shop Products &amp; Desk Submissions ({filteredProducts.length})</span>
                </h3>
                <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                  Browse every Shop product, customize any item with your own details, or edit your
                  pending/rejected submissions for Admin approval.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, seller, file..."
                    className="w-full min-h-[40px] rounded-xl border border-indigo-400/35 bg-[#050922] pl-8 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveView("add");
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(250,204,21,0.3)]"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Add New Product
                </button>
              </div>
            </div>

            {/* Status Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  { id: "all", label: `All (${products.length})` },
                  { id: "mine", label: `My Desk (${summary?.myTotal ?? 0})` },
                  {
                    id: "pending_approval",
                    label: `Pending (${summary?.pendingApproval ?? 0})`,
                  },
                  { id: "approved", label: "Approved & Live" },
                  { id: "rejected", label: `Rejected (${summary?.rejected ?? 0})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    statusFilter === tab.id
                      ? "bg-[#FACC15] text-slate-950"
                      : "bg-white/10 border border-indigo-300/25 text-indigo-100 hover:bg-white/15"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  { id: "all", label: "All Categories" },
                  { id: "digital", label: "Digital" },
                  { id: "physical", label: "Physical" },
                  { id: "smm", label: "SMM" },
                  { id: "cyber_pack", label: "Cyber Pack" },
                  { id: "on_demand", label: "On-Demand" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === tab.id
                      ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/60"
                      : "bg-[#050922] border border-indigo-400/25 text-indigo-200 hover:border-cyan-400/45 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#060926]">
            {loading && !data ? (
              <div className="p-10 text-center text-sm text-indigo-200">
                Loading Shop catalog...
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <ShoppingBag className="w-9 h-9 text-indigo-400/60 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">No products matched this filter.</p>
                  <p className="text-xs text-indigo-200/75">
                    Try switching filters or add a new product for Admin approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveView("add");
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  Add New Product
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 p-3 sm:p-5">
                {filteredProducts.map((item) => {
                  const cat = resolveShopCategory(item);
                  const mode = resolveDeliveryMode(item);
                  const imgSrc = getShopProductImage(item);
                  const approval = item.approvalStatus || "approved";
                  const own = isOwnSubmission(item);
                  const canDelete =
                    item.submittedByUserId === currentUser.id ||
                    (isMasterAgent && item.submittedByRole === "sub_agent");

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-indigo-400/30 bg-gradient-to-b from-[#0E1547] to-[#080C2D] p-4 flex flex-col justify-between gap-3.5 hover:border-cyan-400/55 transition-all shadow-[0_10px_28px_rgba(3,5,24,0.45)]"
                    >
                      <div className="space-y-3">
                        {/* Top Card Row: Thumbnail + Title & Badges */}
                        <div className="flex items-start gap-3">
                          <img
                            src={imgSrc}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-20 h-16 sm:w-24 sm:h-[72px] rounded-xl object-cover border border-indigo-400/35 bg-[#050922] shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {approval === "pending_approval" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 border border-amber-300/45 text-amber-200">
                                  <Clock className="w-3 h-3" />
                                  Pending Approval
                                </span>
                              ) : approval === "rejected" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 border border-rose-300/45 text-rose-200">
                                  <XCircle className="w-3 h-3" />
                                  Rejected
                                </span>
                              ) : item.isActive === false ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/25 border border-slate-400/40 text-slate-200">
                                  Paused
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 border border-emerald-400/45 text-emerald-200">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Approved · Live
                                </span>
                              )}
                              {own && (
                                <span className="text-[10px] font-bold text-cyan-200 bg-cyan-500/15 border border-cyan-400/40 px-2 py-0.5 rounded-full">
                                  Your Desk
                                </span>
                              )}
                            </div>

                            <p className="text-sm sm:text-[15px] font-extrabold text-white leading-snug line-clamp-2">
                              {item.title}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-indigo-200/80">
                              <span className="font-bold text-cyan-300">
                                {getShopCategoryLabel(cat)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{getDeliveryModeLabel(mode)}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {item.stock !== undefined && item.stock !== null
                                  ? `Stock: ${item.stock}`
                                  : "Unlimited"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-indigo-100/75 line-clamp-2 leading-relaxed">
                          {item.description || "No product description provided."}
                        </p>

                        {item.digitalFileName && (
                          <div className="text-[11px] font-semibold text-emerald-200 bg-emerald-950/50 border border-emerald-400/30 rounded-xl px-3 py-1.5 truncate">
                            Digital File: {item.digitalFileName}
                            {item.digitalFileSize
                              ? ` (${formatFileSize(item.digitalFileSize)})`
                              : ""}
                          </div>
                        )}

                        {approval === "rejected" && item.rejectionReason && (
                          <div className="text-[11px] text-rose-200 bg-rose-950/50 border border-rose-400/35 rounded-xl px-3 py-2">
                            <strong className="text-rose-100">Admin Note:</strong>{" "}
                            {item.rejectionReason}
                          </div>
                        )}
                      </div>

                      {/* Price & Action Footer */}
                      <div className="space-y-3 pt-2.5 border-t border-indigo-400/20">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-lg font-black text-[#FACC15] tabular-nums">
                            {formatTaka(item.price, sym)}
                          </span>
                          <span className="text-[11px] font-mono text-indigo-300/85 truncate">
                            {item.submittedByUsername
                              ? `@${item.submittedByUsername} (${
                                  item.submittedByRole === "sub_agent"
                                    ? "Sub-Agent"
                                    : item.submittedByRole === "agent"
                                    ? "Agent"
                                    : "Official"
                                })`
                              : "Official Store"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectProduct(item)}
                            className="flex-1 sm:flex-none min-h-[38px] px-3 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Details
                          </button>

                          <button
                            type="button"
                            onClick={() => startCustomizeProduct(item)}
                            className="flex-1 sm:flex-none min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_4px_12px_rgba(250,204,21,0.28)] transition-all"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Customize
                          </button>

                          {approval === "approved" &&
                            item.isActive !== false &&
                            onOpenShopProduct && (
                              <button
                                type="button"
                                onClick={() => onOpenShopProduct(item.id)}
                                className="min-h-[38px] px-3 rounded-xl border border-emerald-400/40 bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-bold text-emerald-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                View
                              </button>
                            )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() => void handleDeleteSubmission(item)}
                              aria-label={`Delete ${item.title}`}
                              className="min-h-[38px] min-w-[38px] rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 inline-flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== DESK ORDERS TAB ==================== */}
      {activeView === "orders" && (
        <section className="rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-[#060926] overflow-hidden shadow-[0_18px_44px_rgba(4,7,32,0.45)]">
          <div className="p-3.5 sm:p-5 border-b border-indigo-400/20 bg-gradient-to-r from-[#0C1240] via-[#131756] to-[#1A1250] text-white space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#FACC15] shrink-0" />
                  <span>Customer Orders for Your Approved Shop Products ({filteredOrders.length})</span>
                </h3>
                <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                  Customer orders for your Admin-approved products route directly here. Inspect
                  payment &amp; buyer details, approve payments, and deliver — while Admin retains
                  full oversight in Admin Panel.
                </p>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-3.5 h-3.5 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="Search order #, buyer, TrxID, email..."
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/35 bg-[#050922] pl-8 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  { id: "all", label: `All Orders (${orderCounts.all})` },
                  { id: "pending", label: `Pending (${orderCounts.pending})` },
                  { id: "completed", label: `Delivered (${orderCounts.completed})` },
                  { id: "cancelled", label: `Cancelled (${orderCounts.cancelled})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    orderFilter === tab.id
                      ? "bg-[#FACC15] text-slate-950"
                      : "bg-white/10 border border-indigo-300/25 text-indigo-100 hover:bg-white/15"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading && !data ? (
            <div className="p-10 text-center text-sm text-indigo-200">Loading desk orders...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Package className="w-9 h-9 text-indigo-400/60 mx-auto" />
              <p className="text-sm font-bold text-white">
                No customer orders matched this filter.
              </p>
              <p className="text-xs text-indigo-200/75">
                When customers buy your Admin-approved Shop products, orders appear here immediately
                for your review &amp; approval.
              </p>
            </div>
          ) : (
            <div className="p-3 sm:p-5 space-y-3.5 bg-[#060926]">
              {filteredOrders.map((ord) => {
                const isPendingPayment = ord.paymentStatus === "pending_verification";
                const isCancelled = ord.fulfillmentStatus === "cancelled";
                const isDelivered =
                  ord.fulfillmentStatus === "delivered" ||
                  ord.fulfillmentStatus === "auto_delivered";
                const cat = (ord.category || "digital") as ShopCategory;
                const statusOptions = getStatusOptionsForCategory(cat);
                const selectedStatus =
                  statusDrafts[ord.id] || ord.fulfillmentStatus || "pending_admin";
                const channels = getChannels(ord.id);

                return (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-indigo-400/30 bg-gradient-to-b from-[#0E1547] to-[#080C2D] p-3.5 sm:p-5 space-y-3.5 shadow-[0_10px_28px_rgba(3,5,24,0.45)]"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-indigo-200/80">
                          <span className="font-mono font-bold text-[#FACC15]">
                            #{ord.id.slice(-6).toUpperCase()}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-cyan-300">
                            {getShopCategoryLabel(cat)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Qty {ord.quantity ?? 1}</span>
                          {ord.sellerUsername && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-emerald-300 font-semibold">
                                Seller @{ord.sellerUsername} (
                                {ord.sellerRole === "sub_agent" ? "Sub-Agent" : "Agent"})
                              </span>
                            </>
                          )}
                          {ord.processedBy && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-indigo-200">
                                Processed by {ord.processedBy}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-indigo-300/80">
                            {formatDateTime(ord.createdAt)}
                          </span>
                        </div>

                        <h4 className="text-sm sm:text-base font-extrabold text-white">
                          {ord.itemTitle}
                        </h4>

                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-indigo-100/80">
                          <span>
                            Buyer: <strong className="text-white">@{ord.username}</strong>
                          </span>
                          {ord.customerEmail && (
                            <span className="break-all">
                              Email: <strong className="text-white">{ord.customerEmail}</strong>
                            </span>
                          )}
                          <span>
                            Payment:{" "}
                            <strong className="text-white">
                              {ord.paymentMethod === "wallet" || !ord.paymentMethod
                                ? "Store Wallet"
                                : ord.paymentMethod}
                            </strong>{" "}
                            (
                            {ord.paymentStatus === "paid"
                              ? "Paid"
                              : ord.paymentStatus === "rejected"
                              ? "Rejected"
                              : "Pending Verification"}
                            )
                          </span>
                          <span
                            className={`font-semibold ${
                              ord.paymentOwner === "agent_wallet"
                                ? "text-emerald-300"
                                : "text-cyan-300"
                            }`}
                          >
                            Wallet:{" "}
                            {ord.paymentTargetLabel ||
                              (ord.paymentOwner === "agent_wallet"
                                ? "Agent Wallet (Seller Direct)"
                                : "Owned Wallet (Website)")}
                          </span>
                        </div>

                        {/* Payment TrxID & Buyer Delivery Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                          {ord.trxId && (
                            <div className="rounded-xl bg-amber-500/15 border border-amber-300/35 px-3 py-2 text-amber-100">
                              <strong className="text-[#FACC15]">
                                {ord.paymentMethod} (
                                {ord.paymentOwner === "agent_wallet"
                                  ? "Agent Wallet"
                                  : "Owned Wallet"}
                                ):
                              </strong>{" "}
                              Sender <span className="font-mono">{ord.senderNumber}</span> · TrxID{" "}
                              <span className="font-mono font-bold text-white">{ord.trxId}</span>
                            </div>
                          )}
                          {ord.gameUid && (
                            <div className="rounded-xl bg-[#050922] border border-indigo-400/25 px-3 py-2 text-indigo-100">
                              <strong className="text-cyan-300">Game UID / ID:</strong>{" "}
                              <span className="font-mono text-white">{ord.gameUid}</span>
                            </div>
                          )}
                          {ord.shippingAddress && (
                            <div className="rounded-xl bg-[#050922] border border-indigo-400/25 px-3 py-2 text-indigo-100 sm:col-span-2">
                              <strong className="text-cyan-300">Shipping:</strong>{" "}
                              {ord.customerPhone} · {ord.shippingAddress}
                            </div>
                          )}
                          {ord.targetLink && (
                            <div className="rounded-xl bg-[#050922] border border-indigo-400/25 px-3 py-2 text-indigo-100 sm:col-span-2 break-all">
                              <strong className="text-cyan-300">SMM Link:</strong> {ord.targetLink}
                            </div>
                          )}
                          {ord.customNote && (
                            <div className="rounded-xl bg-[#050922] border border-indigo-400/25 px-3 py-2 text-indigo-100 sm:col-span-2">
                              <strong className="text-cyan-300">Buyer Brief:</strong>{" "}
                              {ord.customNote}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:block items-center justify-between lg:text-right shrink-0 gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-indigo-400/20">
                        <p className="text-lg font-mono font-black text-[#FACC15] tabular-nums">
                          {formatTaka(ord.amount, sym)}
                        </p>
                        <p
                          className={`text-xs font-bold ${
                            isDelivered
                              ? "text-emerald-300"
                              : isCancelled
                              ? "text-rose-300"
                              : "text-amber-300"
                          }`}
                        >
                          {getFulfillmentStatusLabel(ord.fulfillmentStatus)}
                        </p>
                        {ord.digitalFileName && ord.downloadUrl && (
                          <a
                            href={ord.downloadUrl}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:underline mt-0.5"
                          >
                            <Download className="w-3 h-3" />
                            {ord.digitalFileName}
                          </a>
                        )}
                      </div>
                    </div>

                    {ord.deliveredContent && (
                      <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/35 px-3.5 py-2.5 text-xs text-emerald-100 font-mono whitespace-pre-wrap">
                        <strong className="text-emerald-300">
                          Delivered to {ord.customerEmail || ord.username}:
                        </strong>{" "}
                        {ord.deliveredContent}
                      </div>
                    )}

                    {/* Agent Approval, Multi-Channel Delivery & Updates */}
                    {!isCancelled && (
                      <div className="pt-3 border-t border-indigo-400/20 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-3 text-xs text-indigo-100">
                            <span className="font-semibold text-indigo-300">Notify via:</span>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={cat === "physical" ? true : channels.email}
                                disabled={cat === "physical"}
                                onChange={() => toggleChannel(ord.id, "email")}
                                className="rounded border-indigo-400/40 bg-[#050922] text-[#FACC15]"
                              />
                              <Mail className="w-3.5 h-3.5 text-indigo-300" />
                              <span>Email{cat === "physical" ? " (Auto)" : ""}</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={channels.shopInbox}
                                onChange={() => toggleChannel(ord.id, "shopInbox")}
                                className="rounded border-indigo-400/40 bg-[#050922] text-[#FACC15]"
                              />
                              <Inbox className="w-3.5 h-3.5 text-indigo-300" />
                              <span>Shop Inbox</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={channels.notification}
                                onChange={() => toggleChannel(ord.id, "notification")}
                                className="rounded border-indigo-400/40 bg-[#050922] text-[#FACC15]"
                              />
                              <Bell className="w-3.5 h-3.5 text-indigo-300" />
                              <span>User Notification</span>
                            </label>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={selectedStatus}
                              onChange={(e) =>
                                setStatusDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value as ShopFulfillmentStatus,
                                }))
                              }
                              className="flex-1 sm:flex-none min-h-[38px] rounded-xl border border-indigo-400/35 bg-[#050922] px-3 text-xs font-semibold text-white focus:border-[#FACC15] focus:outline-none"
                            >
                              {statusOptions.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-[#080C2D]">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busyOrderId === ord.id}
                              onClick={() =>
                                void handleOrderAction(ord, "set_status", selectedStatus)
                              }
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#1A256E] hover:bg-[#24328F] border border-indigo-400/45 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              Update Status
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                          <input
                            type="text"
                            value={deliveryDrafts[ord.id] || ""}
                            onChange={(e) =>
                              setDeliveryDrafts((prev) => ({
                                ...prev,
                                [ord.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              cat === "physical"
                                ? "Type courier name, tracking ID, or shipping update..."
                                : cat === "smm"
                                ? "Type SMM progress or completion note..."
                                : cat === "cyber_pack"
                                ? "Type voucher code, diamond top-up receipt, or delivery note..."
                                : "Optional delivery note, license key, or buyer message..."
                            }
                            className="flex-1 min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#050922] px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                          />

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isPendingPayment && (
                              <button
                                type="button"
                                disabled={busyOrderId === ord.id}
                                onClick={() => void handleOrderAction(ord, "approve_payment")}
                                className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve Payment
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busyOrderId === ord.id}
                              onClick={() => void handleOrderAction(ord, "send_update")}
                              className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-indigo-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Send Update
                            </button>

                            {!isDelivered && (
                              <button
                                type="button"
                                disabled={busyOrderId === ord.id}
                                onClick={() => void handleOrderAction(ord, "deliver")}
                                className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Approve &amp; Deliver
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busyOrderId === ord.id}
                              onClick={() => void handleOrderAction(ord, "cancel")}
                              className="min-h-[40px] px-3 rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== PRODUCT DETAILS MODAL ==================== */}
      {inspectProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-indigo-400/35 bg-[#080C2D] text-slate-100 overflow-hidden shadow-[0_24px_64px_rgba(3,5,24,0.8)] max-h-[90vh] flex flex-col">
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0A0F3D] via-[#131352] to-[#1E1159] text-white flex items-center justify-between shrink-0 border-b border-indigo-400/25">
              <div className="min-w-0">
                <p className="text-[11px] text-[#FACC15] font-bold uppercase tracking-wider">
                  Full Product Specification
                </p>
                <h3 className="text-base font-extrabold truncate">{inspectProduct.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                aria-label="Close product details"
                className="w-9 h-9 rounded-xl border border-indigo-300/30 bg-white/5 text-indigo-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <img
                  src={getShopProductImage(inspectProduct)}
                  alt={inspectProduct.title}
                  referrerPolicy="no-referrer"
                  className="sm:col-span-5 w-full aspect-[4/3] rounded-2xl object-cover border border-indigo-400/35 bg-[#050922]"
                />
                <div className="sm:col-span-7 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xl font-black text-[#FACC15] tabular-nums">
                      {formatTaka(inspectProduct.price, sym)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 font-bold text-indigo-100">
                      {getShopCategoryLabel(resolveShopCategory(inspectProduct))}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                      {inspectProduct.badgeText}
                    </span>
                  </div>
                  <p className="text-indigo-100/85 leading-relaxed">{inspectProduct.description}</p>
                  <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-indigo-400/20 text-[11px]">
                    <div>
                      <span className="text-indigo-300/70 block">Approval Status</span>
                      <span className="font-bold text-white uppercase">
                        {(inspectProduct.approvalStatus || "approved").replace("_", " ")}
                      </span>
                    </div>
                    <div>
                      <span className="text-indigo-300/70 block">Stock</span>
                      <span className="font-mono font-bold text-white">
                        {inspectProduct.stock !== undefined && inspectProduct.stock !== null
                          ? inspectProduct.stock
                          : "Unlimited"}
                      </span>
                    </div>
                    <div>
                      <span className="text-indigo-300/70 block">Submitted By</span>
                      <span className="font-mono font-bold text-cyan-300">
                        {inspectProduct.submittedByUsername
                          ? `@${inspectProduct.submittedByUsername}`
                          : "Official Store"}
                      </span>
                    </div>
                    <div>
                      <span className="text-indigo-300/70 block">Updated</span>
                      <span className="font-mono text-indigo-100/85">
                        {formatDateTime(inspectProduct.updatedAt || inspectProduct.submittedAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {(inspectProduct.digitalFileName ||
                inspectProduct.digitalDownloadUrl ||
                inspectProduct.autoDeliveryTemplate) && (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/40 p-4 space-y-1.5 text-xs">
                  <p className="font-extrabold text-emerald-300">Digital Delivery Configuration</p>
                  {inspectProduct.digitalFileName && (
                    <p className="text-emerald-100">
                      File: <strong>{inspectProduct.digitalFileName}</strong>{" "}
                      {inspectProduct.digitalFileSize
                        ? `(${formatFileSize(inspectProduct.digitalFileSize)})`
                        : ""}
                    </p>
                  )}
                  {inspectProduct.autoDeliveryTemplate && (
                    <p className="font-mono text-[11px] text-emerald-200">
                      Template: {inspectProduct.autoDeliveryTemplate}
                    </p>
                  )}
                  {inspectProduct.digitalDownloadUrl && (
                    <p className="text-[11px] text-emerald-200 break-all">
                      Download URL: {inspectProduct.digitalDownloadUrl}
                    </p>
                  )}
                </div>
              )}

              {inspectProduct.sellerNotes && (
                <div className="rounded-2xl border border-indigo-400/25 bg-[#050922] p-3.5 text-xs text-indigo-100">
                  <p className="font-bold text-[#FACC15] mb-1">Seller / Customization Notes</p>
                  <p>{inspectProduct.sellerNotes}</p>
                </div>
              )}

              {inspectProduct.rejectionReason && (
                <div className="rounded-2xl border border-rose-400/35 bg-rose-950/40 p-3.5 text-xs text-rose-200">
                  <p className="font-bold text-rose-100 mb-1">Admin Rejection Reason</p>
                  <p>{inspectProduct.rejectionReason}</p>
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-indigo-400/20 bg-[#050922] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                className="min-h-[38px] px-4 rounded-xl border border-indigo-400/30 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectProduct;
                  setInspectProduct(null);
                  startCustomizeProduct(target);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#FDE047] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Customize &amp; Submit for Approval
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
