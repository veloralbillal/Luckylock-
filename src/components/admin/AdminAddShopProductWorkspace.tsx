import {
  AlertCircle,
  Archive,
  ArrowRight,
  Boxes,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Layers,
  Link as LinkIcon,
  MapPin,
  Package,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Settings2,
  Sliders,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  UploadCloud,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import {
  getDeliveryModeLabel,
  getShopCategoryLabel,
  getShopProductImage,
  resolveDeliveryMode,
  resolveShopCategory,
} from "../../lib/shopMedia";
import type {
  AdminShopOverviewResponse,
  ShopCategory,
  ShopItem,
} from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

interface AdminAddShopProductWorkspaceProps {
  currencySymbol: string;
  editProductId?: string | null;
  onEditProductHandled?: () => void;
  onProductChanged?: () => void;
  onGoToOrders?: () => void;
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
    workflow: "Attach digital file / license key — auto-emails on payment",
    defaultImageKey: "digital",
    titlePlaceholder: "e.g. Premium UI Design Kit + PDF Guide",
    badgePlaceholder: "Digital · Auto Email",
  },
  {
    id: "physical",
    label: "Physical Product",
    workflow: "Auto order confirmation email + admin update emails",
    defaultImageKey: "physical",
    titlePlaceholder: "e.g. Tournament Rosewood Carrom Board",
    badgePlaceholder: "Physical · Courier",
  },
  {
    id: "smm",
    label: "SMM Service",
    workflow: "Buyer sends social link — admin manually updates status",
    defaultImageKey: "smm",
    titlePlaceholder: "e.g. YouTube 4,000 Watch Hours Boost",
    badgePlaceholder: "SMM · Manual Status",
  },
  {
    id: "cyber_pack",
    label: "Cyber Pack",
    workflow: "Carrom / Free Fire / PUBG — delivered via Notification, Shop Inbox & Email",
    defaultImageKey: "cyber_freefire",
    titlePlaceholder: "e.g. Free Fire 2,180 Diamonds Cyber Pack",
    badgePlaceholder: "Cyber Pack · Free Fire",
  },
  {
    id: "on_demand",
    label: "On-Demand",
    workflow: "Custom brief — admin manually reviews & delivers",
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

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminAddShopProductWorkspace({
  currencySymbol,
  editProductId,
  onEditProductHandled,
  onProductChanged,
  onGoToOrders,
}: AdminAddShopProductWorkspaceProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminShopOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeSubView, setActiveSubView] = useState<"add" | "catalog">("add");

  // Core Form state
  const [category, setCategory] = useState<ShopCategory>("digital");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [badgeText, setBadgeText] = useState("");
  const [imageKey, setImageKey] = useState("digital");
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customImageRemoved, setCustomImageRemoved] = useState(false);
  const [sellerNotes, setSellerNotes] = useState("");

  // WooCommerce Product Data state
  const [wcProductType, setWcProductType] = useState<"simple" | "variable" | "grouped" | "external">("simple");
  const [wcIsVirtual, setWcIsVirtual] = useState(true);
  const [wcIsDownloadable, setWcIsDownloadable] = useState(true);
  const [wcActiveTab, setWcActiveTab] = useState<
    "general" | "inventory" | "shipping" | "linked" | "attributes" | "advanced" | "downloadable"
  >("general");
  const [wcSku, setWcSku] = useState("");
  const [wcRegularPrice, setWcRegularPrice] = useState("");
  const [wcSalePrice, setWcSalePrice] = useState("");
  const [wcShowSchedule, setWcShowSchedule] = useState(false);
  const [wcSaleStart, setWcSaleStart] = useState("");
  const [wcSaleEnd, setWcSaleEnd] = useState("");
  const [wcTaxStatus, setWcTaxStatus] = useState<"taxable" | "shipping" | "none">("taxable");
  const [wcTaxClass, setWcTaxClass] = useState<"standard" | "reduced" | "zero">("standard");
  const [wcManageStock, setWcManageStock] = useState(false);
  const [wcStockStatus, setWcStockStatus] = useState<"instock" | "outofstock" | "onbackorder">("instock");
  const [wcBackorders, setWcBackorders] = useState<"no" | "notify" | "yes">("no");
  const [wcLowStockThreshold, setWcLowStockThreshold] = useState("2");
  const [wcSoldIndividually, setWcSoldIndividually] = useState(false);
  const [wcWeight, setWcWeight] = useState("");
  const [wcDimensions, setWcDimensions] = useState({ length: "", width: "", height: "" });
  const [wcShippingClass, setWcShippingClass] = useState("standard");
  const [wcPurchaseNote, setWcPurchaseNote] = useState("");
  const [wcMenuOrder, setWcMenuOrder] = useState("0");
  const [wcEnableReviews, setWcEnableReviews] = useState(true);
  const [wcShortDescription, setWcShortDescription] = useState("");
  const [wcTags, setWcTags] = useState("");
  const [wcTagInput, setWcTagInput] = useState("");
  const [wcAttributes, setWcAttributes] = useState<Array<{ id: string; name: string; values: string }>>([
    { id: "attr_1", name: "Delivery Guarantee", values: "Instant Automation | 100% Genuine" }
  ]);
  const [wcDownloadLimit, setWcDownloadLimit] = useState("");
  const [wcDownloadExpiry, setWcDownloadExpiry] = useState("");
  const [wcVisibility, setWcVisibility] = useState<"visible" | "catalog" | "search" | "hidden">("visible");
  const [wcPostStatus, setWcPostStatus] = useState<"publish" | "draft" | "pending">("publish");
  const [wcCustomSlug, setWcCustomSlug] = useState("");
  const [wcEditingSlug, setWcEditingSlug] = useState(false);
  const [wcActiveEditorMode, setWcActiveEditorMode] = useState<"visual" | "text">("visual");

  // Digital file & auto-email delivery fields
  const [autoDeliveryTemplate, setAutoDeliveryTemplate] = useState("");
  const [digitalDownloadUrl, setDigitalDownloadUrl] = useState("");
  const [removeDigitalFile, setRemoveDigitalFile] = useState(false);
  const [digitalFile, setDigitalFile] = useState<{
    fileName: string;
    mimeType: string;
    size: number;
    base64Data: string;
  } | null>(null);

  // Catalog filter & approval inspection
  const [approvalFilter, setApprovalFilter] = useState<
    "all" | "pending_approval" | "approved" | "rejected"
  >("all");
  const [catalogCategory, setCatalogCategory] = useState<"all" | ShopCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<ShopItem | null>(null);
  const [inspectItem, setInspectItem] = useState<ShopItem | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const sym = data?.currencySymbol || currencySymbol || "৳";
  const activeCatMeta =
    CATEGORY_CARDS.find((c) => c.id === category) || CATEGORY_CARDS[0];

  const loadProducts = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<AdminShopOverviewResponse>("/api/admin/shop/overview");
        setData(res);
      } catch (err: unknown) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : "Could not load catalog.", "error");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadProducts(false);
  }, [loadProducts]);

  useRealtimeEvents(["shop:catalog_updated", "ws:reconnected"], () => {
    void loadProducts(true);
  });

  const handleSelectCategory = (nextCat: ShopCategory) => {
    setCategory(nextCat);
    const meta = CATEGORY_CARDS.find((c) => c.id === nextCat);
    if (meta && !editingItem) {
      setImageKey(meta.defaultImageKey);
    }
    if (nextCat === "digital") {
      setWcIsVirtual(true);
      setWcIsDownloadable(true);
    } else if (nextCat === "physical") {
      setWcIsVirtual(false);
      setWcIsDownloadable(false);
    } else {
      setWcIsVirtual(true);
      setWcIsDownloadable(false);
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
      setRemoveDigitalFile(false);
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
        setCustomImageRemoved(false);
        setCustomImageUrl(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetBuilder = () => {
    setEditingItem(null);
    setTitle("");
    setDescription("");
    setPrice("");
    setStock("");
    setBadgeText("");
    setAutoDeliveryTemplate("");
    setDigitalDownloadUrl("");
    setSellerNotes("");
    setDigitalFile(null);
    setRemoveDigitalFile(false);
    setCustomImageUrl(null);
    setCustomImageRemoved(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (coverInputRef.current) coverInputRef.current.value = "";

    // Reset WooCommerce state
    setWcProductType("simple");
    setWcIsVirtual(true);
    setWcIsDownloadable(true);
    setWcActiveTab("general");
    setWcSku("");
    setWcRegularPrice("");
    setWcSalePrice("");
    setWcShowSchedule(false);
    setWcSaleStart("");
    setWcSaleEnd("");
    setWcTaxStatus("taxable");
    setWcTaxClass("standard");
    setWcManageStock(false);
    setWcStockStatus("instock");
    setWcBackorders("no");
    setWcLowStockThreshold("2");
    setWcSoldIndividually(false);
    setWcWeight("");
    setWcDimensions({ length: "", width: "", height: "" });
    setWcShippingClass("standard");
    setWcPurchaseNote("");
    setWcMenuOrder("0");
    setWcEnableReviews(true);
    setWcShortDescription("");
    setWcTags("");
    setWcTagInput("");
    setWcAttributes([
      { id: "attr_1", name: "Delivery Guarantee", values: "Instant Automation | 100% Genuine" }
    ]);
    setWcDownloadLimit("");
    setWcDownloadExpiry("");
    setWcVisibility("visible");
    setWcPostStatus("publish");
    setWcCustomSlug("");
    setWcEditingSlug(false);
  };

  const startEditProduct = useCallback((item: ShopItem) => {
    const resolvedCat = resolveShopCategory(item);
    setEditingItem(item);
    setCategory(resolvedCat);
    setTitle(item.title || "");
    setDescription(item.description || "");
    const itemPrice = item.price !== undefined && item.price !== null ? String(item.price) : "";
    setPrice(itemPrice);
    setWcRegularPrice(itemPrice);
    setStock(item.stock !== undefined && item.stock !== null ? String(item.stock) : "");
    setBadgeText(item.badgeText || "");
    setImageKey(item.imageKey || resolvedCat);
    setCustomImageUrl(item.customImageUrl || null);
    setCustomImageRemoved(false);
    setAutoDeliveryTemplate(item.autoDeliveryTemplate || "");
    setDigitalDownloadUrl(item.digitalDownloadUrl || "");
    setSellerNotes(item.sellerNotes || "");
    setDigitalFile(null);
    setRemoveDigitalFile(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (coverInputRef.current) coverInputRef.current.value = "";

    // WooCommerce specifics
    const isDigital = resolvedCat === "digital";
    const isPhysical = resolvedCat === "physical";
    setWcIsVirtual(isDigital || resolvedCat === "smm" || resolvedCat === "cyber_pack");
    setWcIsDownloadable(isDigital || Boolean(item.digitalFileName));
    setWcSku(item.id ? `SKU-${item.id.slice(-6).toUpperCase()}` : "");
    setWcManageStock(item.stock !== null && item.stock !== undefined);
    setWcStockStatus(item.stock === 0 ? "outofstock" : "instock");
    setWcPurchaseNote(item.sellerNotes || "");
    setWcShortDescription(item.description ? item.description.slice(0, 160) : "");
    setWcTags(item.badgeText ? item.badgeText.toLowerCase() : "");
    setWcActiveTab("general");
    setWcCustomSlug(slugify(item.title || item.id || "product"));
    setActiveSubView("add");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!editProductId || !data?.products) return;
    const match = data.products.find((p) => p.id === editProductId);
    if (match) {
      startEditProduct(match);
      onEditProductHandled?.();
    }
  }, [editProductId, data?.products, startEditProduct, onEditProductHandled]);

  const submitProductForm = async (approveAfterSave = false) => {
    const cleanTitle = title.trim();
    const effectivePriceNum = Number(
      wcSalePrice.trim()
        ? wcSalePrice.trim()
        : wcRegularPrice.trim()
        ? wcRegularPrice.trim()
        : price.trim()
    );

    if (cleanTitle.length < 3) {
      showToast("Product name must be at least 3 characters.", "error");
      return;
    }
    if (!Number.isFinite(effectivePriceNum) || effectivePriceNum <= 0) {
      setWcActiveTab("general");
      showToast("Valid product regular or sale price (> 0) is required in General settings.", "error");
      return;
    }

    const effectiveStock = wcManageStock
      ? (stock.trim() ? Number(stock) : 0)
      : (stock.trim() ? Number(stock) : null);

    const effectiveBadge =
      badgeText.trim() ||
      (wcSalePrice.trim() && Number(wcSalePrice) < Number(wcRegularPrice)
        ? "SALE!"
        : activeCatMeta.badgePlaceholder);

    const effectiveDesc =
      description.trim() ||
      (wcShortDescription.trim()
        ? wcShortDescription.trim()
        : `${cleanTitle} — official storefront item.`);

    const effectiveSellerNotes = [
      sellerNotes.trim(),
      wcPurchaseNote.trim() ? `Purchase Note: ${wcPurchaseNote.trim()}` : "",
      wcSku.trim() ? `SKU: ${wcSku.trim()}` : "",
    ].filter(Boolean).join(" · ");

    setSubmitting(true);
    try {
      if (editingItem) {
        const res = await apiRequest<{ message: string; product: ShopItem }>(
          `/api/admin/shop/products/${encodeURIComponent(editingItem.id)}`,
          {
            method: "PUT",
            body: {
              category,
              title: cleanTitle,
              description: effectiveDesc,
              price: effectivePriceNum,
              stock: effectiveStock,
              badgeText: effectiveBadge,
              imageKey,
              sellerNotes: effectiveSellerNotes,
              autoDeliveryTemplate: category === "digital" ? autoDeliveryTemplate.trim() : "",
              digitalDownloadUrl: category === "digital" ? digitalDownloadUrl.trim() : "",
              ...(customImageRemoved
                ? { customImageUrl: null }
                : customImageUrl && customImageUrl.startsWith("data:image/")
                ? { customImageUrl }
                : {}),
              ...(category === "digital" && digitalFile
                ? {
                    digitalFile: {
                      fileName: digitalFile.fileName,
                      mimeType: digitalFile.mimeType,
                      base64Data: digitalFile.base64Data,
                    },
                  }
                : removeDigitalFile
                ? { removeDigitalFile: true }
                : {}),
              ...(approveAfterSave ? { action: "approve" } : {}),
            },
          }
        );
        showToast(res.message || "WooCommerce product updated successfully.", "success");
      } else {
        const res = await apiRequest<{ message: string; product: ShopItem }>(
          "/api/admin/shop/products",
          {
            method: "POST",
            body: {
              category,
              title: cleanTitle,
              description: effectiveDesc,
              price: effectivePriceNum,
              stock: effectiveStock,
              badgeText: effectiveBadge,
              imageKey,
              customImageUrl,
              autoDeliveryTemplate: category === "digital" ? autoDeliveryTemplate.trim() : "",
              digitalDownloadUrl: category === "digital" ? digitalDownloadUrl.trim() : "",
              digitalFile:
                category === "digital" && digitalFile
                  ? {
                      fileName: digitalFile.fileName,
                      mimeType: digitalFile.mimeType,
                      base64Data: digitalFile.base64Data,
                    }
                  : null,
            },
          }
        );
        showToast(res.message || "WooCommerce product published successfully.", "success");
      }

      resetBuilder();
      setActiveSubView("catalog");
      await loadProducts();
      onProductChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save product.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitProductForm(false);
  };

  const handleReviewProduct = async (
    item: ShopItem,
    action: "approve" | "reject",
    reason?: string
  ) => {
    setBusyProductId(item.id);
    try {
      const res = await apiRequest<{ message: string; product: ShopItem }>(
        `/api/admin/shop/products/${encodeURIComponent(item.id)}`,
        {
          method: "PUT",
          body: {
            action,
            rejectionReason:
              action === "reject"
                ? (reason ?? rejectDrafts[item.id] ?? "").trim() ||
                  "Needs adjustments before publishing."
                : undefined,
          },
        }
      );
      showToast(res.message, action === "approve" ? "success" : "info");
      setRejectTargetId(null);
      setRejectDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      if (inspectItem?.id === item.id) {
        setInspectItem(res.product);
      }
      await loadProducts();
      onProductChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not review product.", "error");
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleActive = async (item: ShopItem) => {
    setBusyProductId(item.id);
    try {
      await apiRequest(`/api/admin/shop/products/${encodeURIComponent(item.id)}`, {
        method: "PUT",
        body: { isActive: item.isActive === false },
      });
      showToast(
        item.isActive === false ? `"${item.title}" published to Shop.` : `"${item.title}" paused.`,
        "success"
      );
      await loadProducts();
      onProductChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update product.", "error");
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (item: ShopItem) => {
    setBusyProductId(item.id);
    try {
      await apiRequest(`/api/admin/shop/products/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      showToast(`"${item.title}" removed from Shop.`, "info");
      if (inspectItem?.id === item.id) setInspectItem(null);
      if (editingItem?.id === item.id) resetBuilder();
      await loadProducts();
      onProductChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not delete product.", "error");
    } finally {
      setBusyProductId(null);
    }
  };

  const handleCopyLink = async (productId: string) => {
    const url = `${window.location.origin}/shop/product/${encodeURIComponent(productId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Direct shareable product link copied!", "success");
    } catch {
      showToast("Could not copy link.", "error");
    }
  };

  const products = data?.products || [];
  const pendingProducts = useMemo(
    () => products.filter((p) => p.approvalStatus === "pending_approval"),
    [products]
  );
  const pendingApprovalCount = useMemo(
    () => data?.summary?.pendingApprovalCount ?? pendingProducts.length,
    [data?.summary?.pendingApprovalCount, pendingProducts.length]
  );

  const categoryCounts = useMemo(() => {
    return {
      digital: products.filter((p) => resolveShopCategory(p) === "digital").length,
      physical: products.filter((p) => resolveShopCategory(p) === "physical").length,
      smm: products.filter((p) => resolveShopCategory(p) === "smm").length,
      cyber_pack: products.filter((p) => resolveShopCategory(p) === "cyber_pack").length,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const cat = resolveShopCategory(item);
      const approval = item.approvalStatus || "approved";
      const matchApproval = approvalFilter === "all" || approval === approvalFilter;
      const matchCat = catalogCategory === "all" || cat === catalogCategory;
      const matchQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.submittedByUsername || "").toLowerCase().includes(q) ||
        (item.submittedByFullName || "").toLowerCase().includes(q) ||
        (item.agentDistrict || "").toLowerCase().includes(q) ||
        (item.digitalFileName || "").toLowerCase().includes(q);
      return matchApproval && matchCat && matchQ;
    });
  }, [products, approvalFilter, catalogCategory, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Executive Dark Navy Header */}
      <section className="rounded-2xl bg-[#0B1221] text-white border border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-wider text-amber-400">
                Shop Product Manager
              </span>
              <span aria-hidden="true">·</span>
              <span>Full Catalog Control · Agent &amp; Sub-Agent Approval Queue</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Product Manager &amp; Approval Desk
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Publish official storefront products and inspect full product details submitted by
              Agents and Sub-Agents before approving them to go live on the Shop.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pendingApprovalCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveSubView("catalog");
                  setApprovalFilter("pending_approval");
                }}
                className="min-h-[42px] px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-4 h-4" />
                Review Pending ({pendingApprovalCount})
              </button>
            )}
            {onGoToOrders && (
              <button
                type="button"
                onClick={onGoToOrders}
                className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Package className="w-4 h-4" />
                Manage Shop Orders
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadProducts()}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => {
            resetBuilder();
            setActiveSubView("add");
          }}
          className={`min-h-[42px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            activeSubView === "add"
              ? "bg-[#0B1221] text-amber-400 shadow-md"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Plus className="w-4 h-4 text-emerald-400" />
          {editingItem ? `Editing: ${editingItem.title}` : "➕ Add New Product (Separate Full Form)"}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubView("catalog")}
          className={`min-h-[42px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            activeSubView === "catalog"
              ? "bg-[#0B1221] text-amber-400 shadow-md"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Layers className="w-4 h-4" />
          📦 Product Catalog &amp; Inventory ({products.length})
          {pendingApprovalCount > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono">
              {pendingApprovalCount} pending
            </span>
          )}
        </button>
      </div>

      {activeSubView === "add" ? (
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
          {/* WooCommerce Top Header Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600/10 border border-purple-500/20 text-purple-700 flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md">
                    WooCommerce
                  </span>
                  <span className="text-xs text-slate-500">Products &gt; {editingItem ? "Edit product" : "Add new"}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
                  {editingItem ? `Edit Product: ${editingItem.title}` : "Add new product"}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  showToast("Product preview updated.", "info");
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Eye className="w-3.5 h-3.5 text-slate-500" />
                Preview
              </button>
              {editingItem && (
                <button
                  type="button"
                  onClick={resetBuilder}
                  className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveSubView("catalog")}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                All Products ({products.length})
              </button>
            </div>
          </div>

          {editingItem && (editingItem.submittedByRole === "agent" || editingItem.submittedByRole === "sub_agent") && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between gap-2 text-xs text-amber-950">
              <span>
                Editing{" "}
                <strong>
                  {editingItem.submittedByRole === "sub_agent" ? "Sub-Agent" : "Agent"} @
                  {editingItem.submittedByUsername || "agent"}
                </strong>
                {editingItem.agentDistrict ? ` (${editingItem.agentDistrict})` : ""} product submission
              </span>
              <span className="font-mono font-bold uppercase text-[10px] bg-amber-200 px-2 py-0.5 rounded-md">
                {(editingItem.approvalStatus || "approved").replace("_", " ")}
              </span>
            </div>
          )}

          {/* 2-Column Responsive WooCommerce Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT / MAIN COLUMN (8 Columns on XL) */}
            <div className="xl:col-span-8 space-y-6">
              {/* Product Title & Permalink Box */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3 shadow-xs">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Product name
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (!wcEditingSlug) setWcCustomSlug(slugify(e.target.value));
                    }}
                    placeholder="Enter product title here..."
                    className="w-full min-h-[48px] text-lg sm:text-xl font-semibold px-4 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20 focus:outline-none transition-all mt-1.5 shadow-inner"
                  />
                </div>

                {/* WooCommerce Permalink Bar */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
                  <span className="font-semibold text-slate-700">Permalink:</span>
                  <span className="font-mono text-slate-500 truncate max-w-xs sm:max-w-md">
                    https://lotterywinner.com/shop/
                    {wcEditingSlug ? (
                      <input
                        type="text"
                        value={wcCustomSlug}
                        onChange={(e) => setWcCustomSlug(slugify(e.target.value))}
                        className="font-mono text-xs px-2 py-0.5 border border-purple-400 rounded bg-purple-50 text-purple-900 inline-block w-40"
                      />
                    ) : (
                      <strong className="text-slate-800">{wcCustomSlug || slugify(title) || "sample-product"}</strong>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setWcEditingSlug(!wcEditingSlug)}
                      className="px-2 py-0.5 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      {wcEditingSlug ? "OK" : "Edit"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`https://lotterywinner.com/shop/${wcCustomSlug || slugify(title)}`);
                        showToast("Permalink copied to clipboard.", "success");
                      }}
                      className="px-2 py-0.5 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              {/* Product Long Description (WordPress Classic / WYSIWYG Editor Style) */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-purple-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Product Description
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                      Add Media
                    </button>
                    <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setWcActiveEditorMode("visual")}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          wcActiveEditorMode === "visual" ? "bg-purple-600 text-white" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Visual
                      </button>
                      <button
                        type="button"
                        onClick={() => setWcActiveEditorMode("text")}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          wcActiveEditorMode === "text" ? "bg-purple-600 text-white" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Text / HTML
                      </button>
                    </div>
                  </div>
                </div>

                {/* Formatting Toolbar */}
                <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1 text-slate-700">
                  <button
                    type="button"
                    title="Bold"
                    onClick={() => setDescription((prev) => `${prev} **Bold Text**`)}
                    className="w-7 h-7 rounded hover:bg-slate-100 font-bold text-xs flex items-center justify-center cursor-pointer"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    title="Italic"
                    onClick={() => setDescription((prev) => `${prev} *Italic Text*`)}
                    className="w-7 h-7 rounded hover:bg-slate-100 italic text-xs flex items-center justify-center cursor-pointer"
                  >
                    I
                  </button>
                  <button
                    type="button"
                    title="Bullet list"
                    onClick={() => setDescription((prev) => `${prev}\n• Feature item 1\n• Feature item 2`)}
                    className="w-7 h-7 rounded hover:bg-slate-100 text-xs flex items-center justify-center cursor-pointer"
                  >
                    ≡
                  </button>
                  <button
                    type="button"
                    title="Numbered list"
                    onClick={() => setDescription((prev) => `${prev}\n1. First step\n2. Second step`)}
                    className="w-7 h-7 rounded hover:bg-slate-100 text-xs flex items-center justify-center cursor-pointer"
                  >
                    1.
                  </button>
                  <button
                    type="button"
                    title="Blockquote"
                    onClick={() => setDescription((prev) => `${prev}\n> Guaranteed genuine product`)}
                    className="w-7 h-7 rounded hover:bg-slate-100 text-xs flex items-center justify-center cursor-pointer"
                  >
                    ❝
                  </button>
                  <span className="w-[1px] h-4 bg-slate-200 mx-1" />
                  <button
                    type="button"
                    title="Insert Link"
                    onClick={() => setDescription((prev) => `${prev} [Link title](https://example.com)`)}
                    className="px-2 h-7 rounded hover:bg-slate-100 text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LinkIcon className="w-3 h-3 text-slate-500" />
                    Link
                  </button>
                  <button
                    type="button"
                    title="Insert Code"
                    onClick={() => setDescription((prev) => `${prev} \`CODE-KEY\``)}
                    className="px-2 h-7 rounded hover:bg-slate-100 text-xs inline-flex items-center gap-1 cursor-pointer font-mono"
                  >
                    &lt;/&gt;
                  </button>
                </div>

                <div className="p-4">
                  <textarea
                    rows={8}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe product deliverables, specifications, packaging, instructions, or features in detail..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-none transition-all resize-y"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 mt-2">
                    <span>
                      Words: {description.trim() ? description.trim().split(/\s+/).length : 0} · Characters: {description.length}
                    </span>
                    <span className="text-emerald-700 font-medium">Auto-synced with Storefront</span>
                  </div>
                </div>
              </div>

              {/* WooCommerce Product Data Metabox (The Core Component) */}
              <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
                {/* Metabox Top Bar */}
                <div className="px-5 py-3.5 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-slate-800 whitespace-nowrap">
                      Product data:
                    </label>
                    <div className="relative">
                      <select
                        value={wcProductType}
                        onChange={(e) => setWcProductType(e.target.value as typeof wcProductType)}
                        className="min-h-[36px] pl-3 pr-8 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer appearance-none"
                      >
                        <option value="simple">📦 Simple product</option>
                        <option value="variable">🔀 Variable product</option>
                        <option value="grouped">📑 Grouped product</option>
                        <option value="external">🔗 External / Affiliate product</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-semibold text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wcIsVirtual}
                        onChange={(e) => setWcIsVirtual(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      />
                      <span>Virtual</span>
                      <span title="Virtual products are intangible and are not shipped">
                        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={wcIsDownloadable}
                        onChange={(e) => setWcIsDownloadable(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      />
                      <span>Downloadable</span>
                      <span title="Downloadable products give access to a file upon purchase">
                        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </label>
                  </div>
                </div>

                {/* Metabox Body: Left Vertical Tabs + Right Tab Panels */}
                <div className="flex flex-col md:flex-row min-h-[360px]">
                  {/* Left Vertical Tabs (WooCommerce style) */}
                  <div className="w-full md:w-52 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 p-2 space-y-1 shrink-0">
                    {[
                      { id: "general", label: "General", icon: Settings },
                      { id: "inventory", label: "Inventory", icon: Boxes },
                      ...(!wcIsVirtual ? [{ id: "shipping", label: "Shipping", icon: Truck }] : []),
                      { id: "linked", label: "Linked Products", icon: LinkIcon },
                      { id: "attributes", label: "Attributes", icon: Sliders },
                      { id: "advanced", label: "Advanced", icon: Wrench },
                      ...(wcIsDownloadable || category === "digital"
                        ? [{ id: "downloadable", label: "Downloadable Files", icon: Download }]
                        : []),
                    ].map((tabItem) => {
                      const Icon = tabItem.icon;
                      const active = wcActiveTab === tabItem.id;
                      return (
                        <button
                          key={tabItem.id}
                          type="button"
                          onClick={() => setWcActiveTab(tabItem.id as typeof wcActiveTab)}
                          className={`w-full min-h-[38px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                            active
                              ? "bg-white text-purple-700 shadow-xs border border-slate-200 font-bold"
                              : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${active ? "text-purple-600" : "text-slate-500"}`} />
                          <span className="truncate">{tabItem.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Tab Content Panel */}
                  <div className="flex-1 p-5 sm:p-6 bg-white overflow-y-auto">
                    {/* 1. GENERAL TAB */}
                    {wcActiveTab === "general" && (
                      <div className="space-y-4 max-w-xl">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <label className="text-xs font-bold text-slate-700">Regular price ({sym})</label>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={wcRegularPrice || price}
                              onChange={(e) => {
                                setWcRegularPrice(e.target.value);
                                if (!wcSalePrice) setPrice(e.target.value);
                              }}
                              placeholder="e.g. 500"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <div className="flex items-center gap-1.5">
                            <label className="text-xs font-bold text-slate-700">Sale price ({sym})</label>
                            <button
                              type="button"
                              onClick={() => setWcShowSchedule(!wcShowSchedule)}
                              className="text-[11px] text-purple-600 hover:underline cursor-pointer font-medium"
                            >
                              {wcShowSchedule ? "Cancel" : "Schedule"}
                            </button>
                          </div>
                          <div className="sm:col-span-2 space-y-2">
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={wcSalePrice}
                              onChange={(e) => {
                                setWcSalePrice(e.target.value);
                                if (e.target.value) setPrice(e.target.value);
                              }}
                              placeholder="e.g. 450 (Discounted)"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:border-purple-600 focus:outline-none"
                            />
                            {wcShowSchedule && (
                              <div className="grid grid-cols-2 gap-2 pt-1">
                                <div>
                                  <label className="text-[10px] uppercase font-bold text-slate-500">From Date</label>
                                  <input
                                    type="date"
                                    value={wcSaleStart}
                                    onChange={(e) => setWcSaleStart(e.target.value)}
                                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-200 text-xs text-slate-800"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] uppercase font-bold text-slate-500">To Date</label>
                                  <input
                                    type="date"
                                    value={wcSaleEnd}
                                    onChange={(e) => setWcSaleEnd(e.target.value)}
                                    className="w-full min-h-[34px] px-2 rounded-lg border border-slate-200 text-xs text-slate-800"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Tax status</label>
                          <div className="sm:col-span-2">
                            <select
                              value={wcTaxStatus}
                              onChange={(e) => setWcTaxStatus(e.target.value as typeof wcTaxStatus)}
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                            >
                              <option value="taxable">Taxable</option>
                              <option value="shipping">Shipping only</option>
                              <option value="none">None</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <label className="text-xs font-bold text-slate-700">Tax class</label>
                          <div className="sm:col-span-2">
                            <select
                              value={wcTaxClass}
                              onChange={(e) => setWcTaxClass(e.target.value as typeof wcTaxClass)}
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                            >
                              <option value="standard">Standard</option>
                              <option value="reduced">Reduced rate</option>
                              <option value="zero">Zero rate</option>
                            </select>
                          </div>
                        </div>

                        {category === "digital" && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start pt-2 border-t border-slate-100">
                            <div>
                              <label className="text-xs font-bold text-slate-700">License Key Pattern</label>
                              <p className="text-[11px] text-slate-500">Use {"{{CODE}}"} placeholder</p>
                            </div>
                            <div className="sm:col-span-2">
                              <input
                                type="text"
                                value={autoDeliveryTemplate}
                                onChange={(e) => setAutoDeliveryTemplate(e.target.value)}
                                placeholder="LICENSE-{{CODE}} · Lifetime VIP"
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2. INVENTORY TAB */}
                    {wcActiveTab === "inventory" && (
                      <div className="space-y-4 max-w-xl">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <label className="text-xs font-bold text-slate-700">SKU</label>
                          <div className="sm:col-span-2 flex items-center gap-2">
                            <input
                              type="text"
                              value={wcSku}
                              onChange={(e) => setWcSku(e.target.value)}
                              placeholder="e.g. PRD-10082"
                              className="flex-1 min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setWcSku(`SKU-${Math.floor(100000 + Math.random() * 900000)}`)}
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              Generate
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Stock management</label>
                          <div className="sm:col-span-2">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={wcManageStock}
                                onChange={(e) => setWcManageStock(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              <span className="font-medium">Track stock quantity for this product</span>
                            </label>
                          </div>
                        </div>

                        {wcManageStock && (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                              <label className="text-xs font-bold text-slate-700">Quantity</label>
                              <div className="sm:col-span-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={stock}
                                  onChange={(e) => setStock(e.target.value)}
                                  placeholder="e.g. 50"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                              <label className="text-xs font-bold text-slate-700">Allow backorders?</label>
                              <div className="sm:col-span-2">
                                <select
                                  value={wcBackorders}
                                  onChange={(e) => setWcBackorders(e.target.value as typeof wcBackorders)}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                                >
                                  <option value="no">Do not allow</option>
                                  <option value="notify">Allow, but notify customer</option>
                                  <option value="yes">Allow</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                              <label className="text-xs font-bold text-slate-700">Low stock threshold</label>
                              <div className="sm:col-span-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={wcLowStockThreshold}
                                  onChange={(e) => setWcLowStockThreshold(e.target.value)}
                                  placeholder="2"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                                />
                              </div>
                            </div>
                          </>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Stock status</label>
                          <div className="sm:col-span-2">
                            <select
                              value={wcStockStatus}
                              onChange={(e) => setWcStockStatus(e.target.value as typeof wcStockStatus)}
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                            >
                              <option value="instock">In stock</option>
                              <option value="outofstock">Out of stock</option>
                              <option value="onbackorder">On backorder</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Sold individually</label>
                          <div className="sm:col-span-2">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={wcSoldIndividually}
                                onChange={(e) => setWcSoldIndividually(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              <span>Limit purchases to 1 item per order</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. SHIPPING TAB */}
                    {wcActiveTab === "shipping" && !wcIsVirtual && (
                      <div className="space-y-4 max-w-xl">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <label className="text-xs font-bold text-slate-700">Weight (kg)</label>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              step="any"
                              value={wcWeight}
                              onChange={(e) => setWcWeight(e.target.value)}
                              placeholder="e.g. 1.5"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <label className="text-xs font-bold text-slate-700">Dimensions (cm)</label>
                          <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                            <input
                              type="number"
                              value={wcDimensions.length}
                              onChange={(e) => setWcDimensions((p) => ({ ...p, length: e.target.value }))}
                              placeholder="Length"
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                            <input
                              type="number"
                              value={wcDimensions.width}
                              onChange={(e) => setWcDimensions((p) => ({ ...p, width: e.target.value }))}
                              placeholder="Width"
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                            <input
                              type="number"
                              value={wcDimensions.height}
                              onChange={(e) => setWcDimensions((p) => ({ ...p, height: e.target.value }))}
                              placeholder="Height"
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Shipping class</label>
                          <div className="sm:col-span-2">
                            <select
                              value={wcShippingClass}
                              onChange={(e) => setWcShippingClass(e.target.value)}
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                            >
                              <option value="none">No shipping class</option>
                              <option value="standard">Standard Courier (৳60)</option>
                              <option value="express">Express Next-Day (৳120)</option>
                              <option value="free">Free Delivery</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 4. LINKED PRODUCTS TAB */}
                    {wcActiveTab === "linked" && (
                      <div className="space-y-4 max-w-xl">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Upsells</label>
                            <p className="text-[11px] text-slate-500">Products recommended instead of this item</p>
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              placeholder="Search for a product..."
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start pt-2 border-t border-slate-100">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Cross-sells</label>
                            <p className="text-[11px] text-slate-500">Products promoted in customer cart</p>
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              placeholder="Search for a product..."
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 5. ATTRIBUTES TAB */}
                    {wcActiveTab === "attributes" && (
                      <div className="space-y-4 max-w-xl">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                          <p className="text-xs text-slate-600">
                            Add custom attributes (e.g. Color, Size, Warranty, Region, Server)
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setWcAttributes((prev) => [
                                ...prev,
                                { id: `attr_${Date.now()}`, name: "New Attribute", values: "Option 1 | Option 2" }
                              ]);
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add attribute
                          </button>
                        </div>

                        <div className="space-y-3">
                          {wcAttributes.map((attr, index) => (
                            <div key={attr.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <input
                                  type="text"
                                  value={attr.name}
                                  onChange={(e) => {
                                    const nextName = e.target.value;
                                    setWcAttributes((prev) =>
                                      prev.map((a, i) => (i === index ? { ...a, name: nextName } : a))
                                    );
                                  }}
                                  placeholder="Attribute Name (e.g. Warranty)"
                                  className="font-bold text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white w-48 text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWcAttributes((prev) => prev.filter((_, i) => i !== index));
                                  }}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={attr.values}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setWcAttributes((prev) =>
                                    prev.map((a, i) => (i === index ? { ...a, values: nextVal } : a))
                                  );
                                }}
                                placeholder="Values (separated by | e.g. 6 Months | 1 Year)"
                                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 6. ADVANCED TAB */}
                    {wcActiveTab === "advanced" && (
                      <div className="space-y-4 max-w-xl">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Purchase note</label>
                            <p className="text-[11px] text-slate-500">Sent to customer in receipt email</p>
                          </div>
                          <div className="sm:col-span-2">
                            <textarea
                              rows={3}
                              value={wcPurchaseNote}
                              onChange={(e) => setWcPurchaseNote(e.target.value)}
                              placeholder="Thank you for your order! Your digital license key / download has been auto-delivered..."
                              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Menu order</label>
                          <div className="sm:col-span-2">
                            <input
                              type="number"
                              value={wcMenuOrder}
                              onChange={(e) => setWcMenuOrder(e.target.value)}
                              placeholder="0"
                              className="w-24 min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">Reviews</label>
                          <div className="sm:col-span-2">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={wcEnableReviews}
                                onChange={(e) => setWcEnableReviews(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              <span>Enable customer reviews</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 7. DOWNLOADABLE FILES TAB */}
                    {wcActiveTab === "downloadable" && (
                      <div className="space-y-4 max-w-xl">
                        <div>
                          <label className="text-xs font-bold text-slate-800">Downloadable File Deliverable</label>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Attach a downloadable file (PDF, ZIP, TXT, APK — max 5 MB).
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
                            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/50 p-3.5">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-emerald-950 truncate">{digitalFile.fileName}</p>
                                <p className="text-[11px] text-emerald-700 font-mono">
                                  {formatFileSize(digitalFile.size)} · Ready to upload
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDigitalFile(null);
                                  if (fileInputRef.current) fileInputRef.current.value = "";
                                }}
                                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : editingItem?.digitalFileName && !removeDigitalFile ? (
                            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/50 p-3.5">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-emerald-950 truncate">
                                  Current: {editingItem.digitalFileName}
                                </p>
                                <p className="text-[11px] text-emerald-700 font-mono">
                                  {editingItem.digitalFileSize ? `${formatFileSize(editingItem.digitalFileSize)} · ` : ""}
                                  Active File
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => fileInputRef.current?.click()}
                                  className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-white text-emerald-900 text-xs font-semibold cursor-pointer"
                                >
                                  Replace
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRemoveDigitalFile(true)}
                                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="w-full min-h-[46px] rounded-xl border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/30 hover:bg-purple-50/60 text-purple-900 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                            >
                              <FileUp className="w-4 h-4 text-purple-600" />
                              Upload Digital File (PDF, ZIP, DOCX, APK)
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                          <div>
                            <label className="text-xs font-bold text-slate-700">Download limit</label>
                            <input
                              type="number"
                              min={0}
                              value={wcDownloadLimit}
                              onChange={(e) => setWcDownloadLimit(e.target.value)}
                              placeholder="Unlimited"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-bold text-slate-700">Download expiry (days)</label>
                            <input
                              type="number"
                              min={0}
                              value={wcDownloadExpiry}
                              onChange={(e) => setWcDownloadExpiry(e.target.value)}
                              placeholder="Never"
                              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs mt-1"
                            />
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100">
                          <label className="text-xs font-bold text-slate-700">External Mirror URL (Optional)</label>
                          <input
                            type="url"
                            value={digitalDownloadUrl}
                            onChange={(e) => setDigitalDownloadUrl(e.target.value)}
                            placeholder="https://drive.google.com/... or https://mega.nz/..."
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs mt-1"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Product Short Description Metabox */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-2 shadow-xs">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-purple-700" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Product Short Description
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Summarize key highlights for quick glance on the product page right beside the add-to-cart button.
                </p>
                <textarea
                  rows={3}
                  value={wcShortDescription}
                  onChange={(e) => setWcShortDescription(e.target.value)}
                  placeholder="e.g. Instant email delivery · 100% verified genuine code · 24/7 priority customer support..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-900 focus:border-purple-600 focus:outline-none"
                />
              </div>
            </div>

            {/* RIGHT SIDEBAR COLUMN (4 Columns on XL) */}
            <div className="xl:col-span-4 space-y-6">
              {/* 1. PUBLISH METABOX (Classic WooCommerce) */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Publish
                  </h3>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                </div>

                <div className="p-4 space-y-3.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Status:</span>
                    <select
                      value={wcPostStatus}
                      onChange={(e) => setWcPostStatus(e.target.value as typeof wcPostStatus)}
                      className="font-bold text-slate-800 bg-transparent border-0 focus:outline-none cursor-pointer"
                    >
                      <option value="publish">Published</option>
                      <option value="draft">Draft</option>
                      <option value="pending">Pending Review</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500">Visibility:</span>
                    <select
                      value={wcVisibility}
                      onChange={(e) => setWcVisibility(e.target.value as typeof wcVisibility)}
                      className="font-bold text-slate-800 bg-transparent border-0 focus:outline-none cursor-pointer"
                    >
                      <option value="visible">Public</option>
                      <option value="catalog">Catalog only</option>
                      <option value="search">Search only</option>
                      <option value="hidden">Hidden</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-slate-500">Catalog visibility:</span>
                    <strong className="text-slate-800">Shop and search</strong>
                  </div>

                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          showToast("Draft saved locally.", "info");
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer text-center"
                      >
                        Save Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          showToast("Preview storefront generated.", "info");
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer text-center"
                      >
                        Preview
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-md transition-colors disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Saving to Store...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{editingItem ? "Update Product" : "Publish Product"}</span>
                        </>
                      )}
                    </button>

                    {editingItem && editingItem.approvalStatus !== "approved" && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void submitProductForm(true)}
                        className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve &amp; Publish Live
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. PRODUCT CATEGORIES METABOX */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Product Categories
                  </h3>
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                </div>

                <div className="p-4 space-y-3">
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {CATEGORY_CARDS.map((card) => {
                      const selected = category === card.id;
                      return (
                        <label
                          key={card.id}
                          className={`flex items-start gap-2.5 p-2 rounded-lg cursor-pointer transition-colors ${
                            selected ? "bg-purple-50 text-purple-950 font-semibold" : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <input
                            type="radio"
                            name="wc_product_cat"
                            checked={selected}
                            onChange={() => handleSelectCategory(card.id)}
                            className="w-4 h-4 mt-0.5 rounded-full border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <p className="text-xs">{card.label}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-200/60 text-[11px] text-purple-900">
                    <strong>Rule:</strong> {activeCatMeta.workflow}
                  </div>
                </div>
              </div>

              {/* 3. PRODUCT IMAGE (FEATURED IMAGE) METABOX */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Product Image
                  </h3>
                  <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                </div>

                <div className="p-4 space-y-3">
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCoverImageSelect}
                    className="hidden"
                  />

                  {customImageUrl ? (
                    <div className="relative group rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100">
                      <img
                        src={customImageUrl}
                        alt="Featured Product Cover"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => coverInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomImageUrl(null);
                            setCustomImageRemoved(true);
                            if (coverInputRef.current) coverInputRef.current.value = "";
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => coverInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-300 hover:border-purple-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 hover:bg-purple-50/30"
                    >
                      <ImageIcon className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs font-bold text-purple-700">Set product image</p>
                      <p className="text-[11px] text-slate-500 mt-1">Upload JPG, PNG, WebP (Max 10 MB)</p>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 uppercase">Or select Studio Preset:</label>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {STUDIO_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => {
                            setImageKey(preset.key);
                            setCustomImageUrl(null);
                          }}
                          className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            imageKey === preset.key && !customImageUrl
                              ? "bg-purple-700 border-purple-700 text-white"
                              : "bg-white border-slate-200 text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. PRODUCT TAGS METABOX */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Product Tags
                  </h3>
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={wcTagInput}
                      onChange={(e) => setWcTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (wcTagInput.trim()) {
                            setWcTags((prev) => (prev ? `${prev}, ${wcTagInput.trim()}` : wcTagInput.trim()));
                            setWcTagInput("");
                          }
                        }
                      }}
                      placeholder="Add new tag..."
                      className="flex-1 min-h-[34px] px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (wcTagInput.trim()) {
                          setWcTags((prev) => (prev ? `${prev}, ${wcTagInput.trim()}` : wcTagInput.trim()));
                          setWcTagInput("");
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>

                  {wcTags && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {wcTags.split(",").map((t, idx) => {
                        const trimmed = t.trim();
                        if (!trimmed) return null;
                        return (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-50 text-purple-900 text-xs font-medium border border-purple-200"
                          >
                            #{trimmed}
                            <button
                              type="button"
                              onClick={() => {
                                const newTags = wcTags
                                  .split(",")
                                  .map((x) => x.trim())
                                  .filter((x) => x !== trimmed)
                                  .join(", ");
                                setWcTags(newTags);
                              }}
                              className="text-purple-400 hover:text-purple-700 cursor-pointer ml-0.5"
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div>
                    <p className="text-[11px] text-slate-500 font-medium">Quick suggestions:</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {["Bestseller", "New", "Gaming", "Verified", "Hot Offer"].map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => {
                            if (!wcTags.toLowerCase().includes(sug.toLowerCase())) {
                              setWcTags((prev) => (prev ? `${prev}, ${sug}` : sug));
                            }
                          }}
                          className="text-[11px] text-purple-600 hover:underline cursor-pointer mr-2"
                        >
                          + {sug}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. PROMOTIONAL BADGE METABOX */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Badge &amp; Sale Ribbon
                  </h3>
                  <Percent className="w-3.5 h-3.5 text-slate-400" />
                </div>

                <div className="p-4 space-y-2">
                  <label className="text-xs text-slate-600">Ribbon Badge Text (Shown on catalog card)</label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder={activeCatMeta.badgePlaceholder}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {["HOT 🔥", "SALE", "BEST VALUE", "POPULAR", "VERIFIED"].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBadgeText(b)}
                        className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <>
          {pendingProducts.length > 0 && (
            <section className="rounded-2xl border border-amber-300 bg-amber-50/80 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-amber-200 bg-amber-100/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-950">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
                  <div>
                    <strong>
                      {pendingProducts.length} Agent / Sub-Agent product submission
                      {pendingProducts.length > 1 ? "s" : ""} waiting for Admin approval
                    </strong>{" "}
                    — inspect details and approve to publish live to the Shop &amp; User Panel.
                  </div>
                </div>
                {approvalFilter !== "pending_approval" && (
                  <button
                    type="button"
                    onClick={() => setApprovalFilter("pending_approval")}
                    className="min-h-[34px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Filter Catalog to Pending
                  </button>
                )}
              </div>
              <div className="divide-y divide-amber-200/80 bg-white">
                {pendingProducts.map((item) => (
                  <div
                    key={`pending_${item.id}`}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <img
                        src={getShopProductImage(item)}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-12 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-950">{item.title}</p>
                          <span className="font-mono text-xs font-bold text-emerald-700">
                            {formatTaka(item.price, sym)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-1">{item.description}</p>
                        <p className="text-[11px] text-slate-500">
                          {getShopCategoryLabel(resolveShopCategory(item))} ·{" "}
                          {item.submittedByRole === "sub_agent" ? "Sub-Agent" : "Agent"} @
                          {item.submittedByUsername || "agent"}
                          {item.agentDistrict ? ` (${item.agentDistrict})` : ""}
                          {item.digitalFileName ? ` · File: ${item.digitalFileName}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectItem(item)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditProduct(item)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyProductId === item.id}
                        onClick={() => void handleReviewProduct(item, "approve")}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve &amp; Publish
                      </button>
                      <button
                        type="button"
                        disabled={busyProductId === item.id}
                        onClick={() => void handleReviewProduct(item, "reject")}
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4-Column Category Count Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 bg-white rounded-2xl border border-slate-200 divide-y lg:divide-y-0 divide-x divide-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">Digital (Auto-Email + File)</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-950 font-mono tabular-nums">
                {categoryCounts.digital}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">Auto-delivered on payment</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">Physical Products</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-950 font-mono tabular-nums">
                {categoryCounts.physical}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">Auto confirm &amp; update emails</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">SMM Services</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-950 font-mono tabular-nums">
                {categoryCounts.smm}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">Admin manual status control</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">Cyber Packs</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-950 font-mono tabular-nums">
                {categoryCounts.cyber_pack}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">Notification / Shop Inbox / Email</div>
            </div>
          </section>

          <section
            className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xl"
          >
          <div className="p-4 sm:px-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-950">
                  Product Manager Catalog ({filteredProducts.length})
                </h2>
              </div>

              <div className="relative sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, @agent, file..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Approval Queue Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${products.length})` },
                  {
                    id: "pending_approval",
                    label: `Pending Approval (${pendingApprovalCount})`,
                  },
                  { id: "approved", label: "Approved & Live" },
                  { id: "rejected", label: "Rejected" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setApprovalFilter(tab.id)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    approvalFilter === tab.id
                      ? tab.id === "pending_approval"
                        ? "bg-amber-600 text-white"
                        : "bg-[#0B1221] text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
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
                  onClick={() => setCatalogCategory(tab.id)}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    catalogCategory === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading && !data ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading products...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No products matched this filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredProducts.map((item) => {
                const cat = resolveShopCategory(item);
                const mode = resolveDeliveryMode(item);
                const imgSrc = getShopProductImage(item);
                const isActive = item.isActive !== false;
                const approval = item.approvalStatus || "approved";
                const isAgentSubmission =
                  item.submittedByRole === "agent" || item.submittedByRole === "sub_agent";

                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:px-5 space-y-3 ${
                      approval === "pending_approval" ? "bg-amber-50/40" : "hover:bg-slate-50/80"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <img
                          src={imgSrc}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-14 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-950">{item.title}</p>
                            {approval === "pending_approval" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 border border-amber-300 text-amber-900">
                                <Clock className="w-3 h-3" />
                                Pending Approval
                              </span>
                            ) : approval === "rejected" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 border border-rose-200 text-rose-800">
                                <XCircle className="w-3 h-3" />
                                Rejected
                              </span>
                            ) : !isActive ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 border border-slate-200 text-slate-700">
                                Paused
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" />
                                Approved · Live
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {getShopCategoryLabel(cat)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getDeliveryModeLabel(mode)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-bold text-slate-950 tabular-nums">
                              {formatTaka(item.price, sym)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.stock !== undefined && item.stock !== null
                                ? `Stock: ${item.stock}`
                                : "Unlimited"}
                            </span>
                          </div>

                          {/* Submitter & Agent/Sub-Agent Metadata */}
                          {(isAgentSubmission || item.submittedByUsername) && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 pt-0.5">
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-white border border-slate-200 rounded-md px-2 py-0.5">
                                <UserCheck className="w-3 h-3 text-emerald-700" />
                                {item.submittedByRole === "sub_agent"
                                  ? "Sub-Agent"
                                  : item.submittedByRole === "agent"
                                  ? "Agent"
                                  : "Admin"}{" "}
                                · {item.submittedByFullName || ""} (@{item.submittedByUsername})
                              </span>
                              {item.agentDistrict && (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <MapPin className="w-3 h-3" />
                                  {item.agentDistrict}
                                </span>
                              )}
                              {item.badgeText && (
                                <span className="text-slate-500">Tag: {item.badgeText}</span>
                              )}
                            </div>
                          )}

                          <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>

                          {item.digitalFileName && (
                            <p className="text-[11px] font-medium text-emerald-700 truncate">
                              Digital File: {item.digitalFileName}
                              {item.digitalFileSize
                                ? ` (${formatFileSize(item.digitalFileSize)})`
                                : ""}
                            </p>
                          )}

                          {item.sellerNotes && (
                            <p className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                              <strong>Seller Note:</strong> {item.sellerNotes}
                            </p>
                          )}

                          {approval === "rejected" && item.rejectionReason && (
                            <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                              <strong>Rejection Reason:</strong> {item.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectItem(item)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Full Details
                        </button>

                        {approval === "pending_approval" && (
                          <>
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() => void handleReviewProduct(item, "approve")}
                              className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve &amp; Publish
                            </button>
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() =>
                                setRejectTargetId((prev) => (prev === item.id ? null : item.id))
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}

                        {approval === "rejected" && (
                          <button
                            type="button"
                            disabled={busyProductId === item.id}
                            onClick={() => void handleReviewProduct(item, "approve")}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}

                        {approval === "approved" && (
                          <button
                            type="button"
                            disabled={busyProductId === item.id}
                            onClick={() => void handleToggleActive(item)}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                              isActive
                                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            }`}
                          >
                            {isActive ? "Pause" : "Publish"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => startEditProduct(item)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyLink(item.id)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Link
                        </button>

                        <button
                          type="button"
                          disabled={busyProductId === item.id}
                          onClick={() => void handleDeleteProduct(item)}
                          aria-label={`Delete ${item.title}`}
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Reject Reason Drawer */}
                    {rejectTargetId === item.id && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          value={rejectDrafts[item.id] || ""}
                          onChange={(e) =>
                            setRejectDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Reason for rejection (shown to Agent / Sub-Agent)..."
                          className="flex-1 min-h-[36px] rounded-lg border border-rose-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyProductId === item.id}
                            onClick={() => void handleReviewProduct(item, "reject")}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectTargetId(null)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Approved Agent &amp; Sub-Agent products publish instantly to the live Shop storefront
              with full attribution and shareable URLs.
            </span>
          </div>
        </section>
      </>
    )}

      {/* FULL DETAILS INSPECTOR MODAL */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0B1221] text-white flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] text-amber-400 font-semibold uppercase tracking-wider">
                  Product Manager · Full Submission Details
                </p>
                <h3 className="text-base font-bold truncate">{inspectItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                aria-label="Close inspector"
                className="w-9 h-9 rounded-lg border border-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <img
                  src={getShopProductImage(inspectItem)}
                  alt={inspectItem.title}
                  referrerPolicy="no-referrer"
                  className="sm:col-span-5 w-full aspect-[4/3] rounded-xl object-cover border border-slate-200 bg-slate-100"
                />
                <div className="sm:col-span-7 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xl font-bold text-slate-950">
                      {formatTaka(inspectItem.price, sym)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                      {getShopCategoryLabel(resolveShopCategory(inspectItem))}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600">
                      {inspectItem.badgeText}
                    </span>
                  </div>

                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                    {inspectItem.description}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Submitter</span>
                      <span className="font-bold text-slate-900">
                        {inspectItem.submittedByFullName || "Official"}{" "}
                        {inspectItem.submittedByUsername
                          ? `(@${inspectItem.submittedByUsername})`
                          : ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Role Tier &amp; District</span>
                      <span className="font-semibold text-slate-900">
                        {inspectItem.submittedByRole === "sub_agent"
                          ? "Sub-Agent"
                          : inspectItem.submittedByRole === "agent"
                          ? "Master Agent"
                          : "Admin"}
                        {inspectItem.agentDistrict ? ` · ${inspectItem.agentDistrict}` : ""}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Stock</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {inspectItem.stock !== undefined && inspectItem.stock !== null
                          ? inspectItem.stock
                          : "Unlimited"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Delivery Mode</span>
                      <span className="font-semibold text-slate-900">
                        {getDeliveryModeLabel(resolveDeliveryMode(inspectItem))}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Approval Status</span>
                      <span className="font-bold text-slate-900">
                        {(inspectItem.approvalStatus || "approved").replace("_", " ")}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Submitted / Updated</span>
                      <span className="font-mono text-slate-700">
                        {inspectItem.submittedAt
                          ? new Date(inspectItem.submittedAt).toLocaleString()
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {(inspectItem.digitalFileName ||
                inspectItem.digitalDownloadUrl ||
                inspectItem.autoDeliveryTemplate) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5 text-xs">
                  <p className="font-bold text-emerald-950">Digital Delivery Payload</p>
                  {inspectItem.digitalFileName && (
                    <p className="text-emerald-900">
                      Attached File: <strong>{inspectItem.digitalFileName}</strong>{" "}
                      {inspectItem.digitalFileSize
                        ? `(${formatFileSize(inspectItem.digitalFileSize)})`
                        : ""}
                    </p>
                  )}
                  {inspectItem.autoDeliveryTemplate && (
                    <p className="font-mono text-[11px] text-emerald-900">
                      Auto-Key Template: {inspectItem.autoDeliveryTemplate}
                    </p>
                  )}
                  {inspectItem.digitalDownloadUrl && (
                    <p className="text-[11px] text-emerald-800 break-all">
                      Cloud URL: {inspectItem.digitalDownloadUrl}
                    </p>
                  )}
                </div>
              )}

              {inspectItem.sellerNotes && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800">
                  <p className="font-bold text-slate-950 mb-1">Agent / Sub-Agent Notes</p>
                  <p>{inspectItem.sellerNotes}</p>
                </div>
              )}

              {inspectItem.rejectionReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                  <p className="font-bold mb-1">Rejection Reason</p>
                  <p>{inspectItem.rejectionReason}</p>
                </div>
              )}

              {inspectItem.approvalStatus === "pending_approval" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
                  <label className="block text-xs font-bold text-slate-900">
                    Optional Rejection Reason (if rejecting)
                  </label>
                  <input
                    type="text"
                    value={rejectDrafts[inspectItem.id] || ""}
                    onChange={(e) =>
                      setRejectDrafts((prev) => ({
                        ...prev,
                        [inspectItem.id]: e.target.value,
                      }))
                    }
                    placeholder="Explain what the Agent/Sub-Agent should update before approval..."
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = inspectItem;
                  setInspectItem(null);
                  startEditProduct(target);
                }}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Product Fields
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {inspectItem.approvalStatus !== "approved" && (
                  <>
                    <button
                      type="button"
                      disabled={busyProductId === inspectItem.id}
                      onClick={() => void handleReviewProduct(inspectItem, "reject")}
                      className="min-h-[38px] px-4 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyProductId === inspectItem.id}
                      onClick={() => void handleReviewProduct(inspectItem, "approve")}
                      className="min-h-[38px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve &amp; Publish
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setInspectItem(null)}
                  className="min-h-[38px] px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
